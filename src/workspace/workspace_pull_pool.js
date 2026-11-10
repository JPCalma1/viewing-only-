/**
 * Workspace pull pool — the in-highway (JB-4, ARTIFACT_JAILBREAKS.md).
 *
 * Field report: pulls felt "one file at a time". Two real diseases behind it:
 * an unbounded Promise.all (a 40-file pull fires 40 simultaneous Graph
 * downloads — memory spikes and 429 throttles kill the batch), and the
 * gateway lane returning binaries as a `downloadUrl` only, which the staging
 * loop silently dropped (DWG/STEP/PDF "vanished"). This module is the fix:
 * a bounded worker pool that fetches item content, hydrates missing bytes
 * from the pre-authenticated downloadUrl, reports progress, and marks
 * failures per item instead of throwing the whole pull away.
 */

import { PULL_NO_BID, PULL_SWITCHED } from "../sharepoint_bind_client.js";
import { pullRowAccount } from "../sharepoint_pull_operation_client.js";

/** How many item fetches run at once — browser-friendly, Graph-throttle-safe. */
export const PULL_CONCURRENCY = 4;

/** True when the item already carries usable content for staging. */
export function hasContent(item) {
  return Boolean(item && (item.contentBytes || item.contentText));
}

/**
 * Hydrate an item's bytes from its pre-authenticated `downloadUrl` when the
 * provider returned metadata only (the gateway proxy does this for binaries).
 * Never throws — a failed hydration returns the item with `pullError` set.
 *
 * @param {object} item provider item
 * @param {typeof fetch} [fetchImpl] injected for tests
 * @returns {Promise<object>}
 */
export async function hydrateItemBytes(item, fetchImpl) {
  if (!item || typeof item !== "object") return item;
  if (hasContent(item) || !item.downloadUrl) return item;
  const doFetch = fetchImpl || (typeof fetch === "function" ? fetch : null);
  if (!doFetch) return item;
  try {
    const r = await doFetch(item.downloadUrl, { cache: "no-store" });
    if (!r.ok) {
      return { ...item, pullError: `download HTTP ${r.status}` };
    }
    const buf = await r.arrayBuffer();
    return { ...item, contentBytes: new Uint8Array(buf) };
  } catch (e) {
    return { ...item, pullError: String((e && e.message) || e) };
  }
}

/**
 * Fetch full content for a selection through a bounded worker pool.
 * Order is preserved; a failed item rides along with `pullError` instead of
 * sinking the batch (the caller says what was skipped — never silent).
 *
 * @param {object[]} selected picker selections ({ id, ... })
 * @param {(id: string) => Promise<object|null>} getItem provider fetch
 * @param {{ concurrency?: number, onProgress?: (done: number, total: number) => void, fetchImpl?: typeof fetch }} [opts]
 * @returns {Promise<object[]>}
 */
export async function pullItemsWithPool(selected, getItem, opts = {}) {
  const list = Array.isArray(selected) ? selected.filter(Boolean) : [];
  const concurrency = Math.max(1, Number(opts.concurrency) || PULL_CONCURRENCY);
  const out = new Array(list.length);
  let cursor = 0;
  let done = 0;
  const report = () => {
    try {
      opts.onProgress?.(done, list.length);
    } catch {
      /* progress is advisory */
    }
  };
  const workers = Array.from({ length: Math.min(concurrency, list.length) }, async () => {
    while (true) {
      const i = cursor++;
      if (i >= list.length) return;
      const it = list[i];
      let full = it;
      try {
        full = (await getItem(it.id)) || it;
      } catch (e) {
        full = { ...it, pullError: String((e && e.message) || e) };
      }
      // Folder-expanded files keep their subpath as the staged name
      // (document lineage keeps the folder structure).
      if (it.pullRelName) full = { ...full, name: it.pullRelName };
      out[i] = await hydrateItemBytes(full, opts.fetchImpl);
      done += 1;
      report();
    }
  });
  await Promise.all(workers);
  return out;
}

/**
 * The honesty summary for a finished pull: what is stageable, what failed.
 * @param {object[]} items
 * @returns {{ ready: number, missing: number, failedNames: string[] }}
 */
export function summarizePull(items) {
  const list = Array.isArray(items) ? items : [];
  let ready = 0;
  const failedNames = [];
  for (const it of list) {
    if (hasContent(it)) ready += 1;
    else failedNames.push(String((it && it.name) || "file"));
  }
  return { ready, missing: failedNames.length, failedNames };
}

/** Per-file pull outcomes — CAD unread is Process, not a SharePoint outage. */
export function pullMixLine(items) {
  const list = Array.isArray(items) ? items : [];
  const extOf = (n) => String(n || "").split(".").pop()?.toLowerCase() || "";
  const bucket = (name) => {
    const e = extOf(name);
    if (e === "pdf") return "PDF";
    if (e === "stp" || e === "step") return "STP";
    if (e === "dwg" || e === "dxf" || e === "ifc") return "CAD";
    return "other";
  };
  const landed = (it) => hasContent(it) || Boolean(it?.serverTransferred);
  const heldAccount = (it) => {
    const account = pullRowAccount(it);
    return account === "unread" || account === "unsupported";
  };
  const ready = list.filter((it) => landed(it));
  const held = list.filter((it) => it && !landed(it) && heldAccount(it));
  const failed = list.filter((it) => it && !landed(it) && !heldAccount(it));
  const tally = (rows) => {
    const c = { PDF: 0, STP: 0, CAD: 0, other: 0 };
    for (const it of rows) c[bucket(it.name)] += 1;
    return Object.entries(c)
      .filter(([, n]) => n)
      .map(([k, n]) => `${n} ${k}`)
      .join(", ");
  };
  const okBit = ready.length ? tally(ready) : "none";
  const failBit = failed.length ? tally(failed) : "none";
  const unreadBit = held.filter((it) => pullRowAccount(it) === "unread").length;
  const outsideBit = held.filter((it) => pullRowAccount(it) === "unsupported").length;
  const heldClause = [
    unreadBit ? `${unreadBit} left unread` : "",
    outsideBit ? `${outsideBit} outside the bound folder` : "",
  ].filter(Boolean).join(" · ");
  const base = `${ready.length} transferred (${okBit}) · ${failed.length} failed (${failBit}). A missing CAD reader is Process, not a SharePoint connection failure.`;
  return heldClause ? `${base} ${heldClause}.` : base;
}

/** Browser-lane folder expansion caps (the server lane has its own, larger). */
export const FOLDER_EXPAND_MAX_FILES = 2000;
export const FOLDER_EXPAND_MAX_DEPTH = 10;

/** Short reason from a Graph error message ("HTTP 403: accessDenied…" → "HTTP 403"). */
function _shortReason(error) {
  const m = /HTTP\s+(\d{3})/.exec(String(error || ""));
  return m ? `Microsoft Graph HTTP ${m[1]}` : String(error || "could not open").slice(0, 80);
}

/**
 * One line naming the subfolders a folder pull could not open (never silent).
 * @param {Array<{ name: string, error: string }>} failed
 * @param {number} pulledCount files that still expanded
 */
export function folderExpandFailureLine(failed, pulledCount = 0) {
  const list = Array.isArray(failed) ? failed : [];
  if (!list.length) return "";
  const names = list.slice(0, 3).map((f) => f.name).join(", ") + (list.length > 3 ? "…" : "");
  const reason = _shortReason(list[0]?.error);
  const rest = pulledCount > 0
    ? `${pulledCount} file${pulledCount === 1 ? "" : "s"} elsewhere in the folder still pulled.`
    : "No files could be read.";
  return `Could not open ${list.length} subfolder${list.length === 1 ? "" : "s"} (${names}) — ${reason}. ${rest} Open those folders directly, or retry.`;
}

/**
 * The picker line when a folder pull expanded to zero files.
 * @param {string[]} folderNames
 * @param {Array<{ name: string, error: string }>} failed
 */
export function folderEmptyLine(folderNames, failed = []) {
  const who = (folderNames || []).slice(0, 2).join(", ") || "That folder";
  const why = failed?.length ? ` ${_shortReason(failed[0].error)} on ${failed[0].name}.` : " It has no files we can read.";
  return `${who} pulled no files — nothing staged.${why} Open the folder and tick files, or retry.`;
}

/**
 * Expand folder selections into their files client-side (the browser-lane
 * half of folder-entire pull). Subpaths ride on `pullRelName` so staging
 * keeps the folder structure for document lineage. Caps are reported,
 * never silent.
 * @param {object[]} selected picker selections (files and/or folders)
 * @param {(folderId: string) => Promise<object[]>} listFolder provider walk
 * @param {{ maxFiles?: number, maxDepth?: number }} [opts]
 * @returns {Promise<{ files: object[], truncated: boolean, depthCapped: boolean, folders: number }>}
 */
export async function expandFolderSelections(selected, listFolder, opts = {}) {
  const maxFiles = Number(opts.maxFiles ?? FOLDER_EXPAND_MAX_FILES);
  const maxDepth = Number(opts.maxDepth ?? FOLDER_EXPAND_MAX_DEPTH);
  const files = [];
  /** @type {{ truncated: boolean, depthCapped: boolean, listTruncated: boolean, folders: number, failed: Array<{ name: string, error: string }> }} */
  const state = { truncated: false, depthCapped: false, listTruncated: false, folders: 0, failed: [] };
  const walk = async (folderId, base, depth) => {
    if (depth > maxDepth) {
      state.depthCapped = true;
      return;
    }
    // Field 2026-09-07 (a client folder): one restricted subfolder (Graph 403)
    // or one throttle (429) used to throw the whole library pull away — and
    // the host swallowed it, so the picker closed on nothing. One folder's
    // failure is now one named line; the rest of the library still lands.
    let children;
    try {
      children = (await listFolder(folderId)) || [];
    } catch (e) {
      state.failed.push({ name: base || "folder", error: String((e && e.message) || e) });
      return;
    }
    if (children.list_truncated) state.listTruncated = true;
    for (const child of children) {
      if (files.length >= maxFiles) {
        state.truncated = true;
        return;
      }
      const rel = base ? `${base}/${String(child?.name || "file")}` : String(child?.name || "file");
      if (child?.kind === "folder") {
        await walk(String(child.id || ""), rel, depth + 1);
      } else if (child?.kind === "file") {
        files.push({ ...child, pullRelName: rel });
      }
    }
  };
  for (const it of Array.isArray(selected) ? selected : []) {
    if (!it) continue;
    if (it.kind === "folder" && typeof listFolder === "function") {
      state.folders += 1;
      await walk(String(it.id || ""), String(it.name || "folder"), 1);
    } else {
      files.push(it);
    }
  }
  return { files, ...state };
}

/**
 * The whole pull-with-honesty flow in one call (what the host wires to the
 * picker): server direct transfer first. Signed-in Graph does not fall
 * through to a browser byte relay. Practice mock still hydrates here.
 * @param {object[]} selected picker selections
 * @param {(id: string) => Promise<object|null>} getItem provider fetch
 * @param {{ notify?: (kind: string, msg: string, extra?: object) => void, noteFriction?: (signal: string, panel: string) => void, direct?: { provider: object, getPrefix?: () => string } }} [hooks]
 * @returns {Promise<object[]>}
 */
export async function pullSelectionWithHonesty(selected, getItem, hooks = {}) {
  const prefixAtStart = String(hooks.direct?.getPrefix?.() || "").trim();
  if (hooks.direct && hooks.direct.provider) {
    try {
      const { maybeDirectTransfer } = await import("./direct_transfer.js");
      const transferred = await maybeDirectTransfer(hooks.direct.provider, selected, {
        getPrefix: () => prefixAtStart,
        livePrefix: () => String(hooks.direct.getPrefix?.() || "").trim(),
        notify: hooks.notify,
        fetchImpl: hooks.direct.fetchImpl,
        resolveAuth: hooks.direct.resolveAuth,
        graphHeaders: hooks.direct.graphHeaders,
      });
      if (transferred) {
        const still = String(hooks.direct.getPrefix?.() || "").trim();
        if (prefixAtStart && still !== prefixAtStart) {
          try {
            hooks.notify?.("warning", PULL_SWITCHED, { source: "workspace_pull" });
          } catch {
            /* toast is advisory */
          }
          throw new Error(PULL_SWITCHED);
        }
        try {
          hooks.notify?.(
            transferred.some((it) => it.pullError || it.pullAccount) ? "warning" : "info",
            pullMixLine(transferred),
            { source: "workspace_pull" },
          );
        } catch {
          /* toast is advisory */
        }
        return transferred;
      }
      const src = String(hooks.direct.provider.source || "").toLowerCase();
      if (src === "graph" || src === "delegated") {
        const prefix = String(hooks.direct.getPrefix?.() || "").trim();
        const line = prefix
          ? "Server pull did not land — Bind the folder URL on this bid, then Pull. Files were not downloaded in the browser."
          : PULL_NO_BID;
        try {
          hooks.notify?.("warning", line, { source: "workspace_pull" });
        } catch {
          /* toast is advisory */
        }
        throw new Error(line);
      }
    } catch (err) {
      const still = String(hooks.direct?.getPrefix?.() || "").trim();
      if (err?.code === "pull_http" && prefixAtStart && still && still !== prefixAtStart) {
        try {
          hooks.notify?.("warning", PULL_SWITCHED, { source: "workspace_pull" });
        } catch {
          /* toast is advisory */
        }
        throw new Error(PULL_SWITCHED);
      }
      if (err?.code === "pull_class") throw err;
      if (
        err?.code === "pull_no_bid" ||
        err?.code === "pull_no_bind" ||
        err?.code === "pull_http" ||
        err?.code === "pull_unknown" ||
        err?.code === "pull_running" ||
        err?.code === "pull_conflict"
      ) {
        throw err;
      }
      if (String(err?.message || "").includes("not downloaded in the browser")) throw err;
      if (String(err?.message || "").includes("no bid is open")) throw err;
      if (String(err?.message || "").includes("stay ticked")) throw err;
      if (String(err?.message || "").includes("when Pull started")) throw err;
      /* practice / unsigned — the browser pull below carries on */
    }
  }
  // Folder-entire pull, browser lane: expand selected folders into files.
  let toPull = Array.isArray(selected) ? selected : [];
  const listFolder = hooks.direct?.provider?.listFolder
    ? (id) => hooks.direct.provider.listFolder(id)
    : null;
  if (listFolder && toPull.some((it) => it && it.kind === "folder")) {
    const folderNames = toPull
      .filter((it) => it && it.kind === "folder")
      .map((it) => String(it.name || "folder"));
    const expanded = await expandFolderSelections(toPull, listFolder);
    toPull = expanded.files;
    if (expanded.failed.length) {
      try {
        hooks.notify?.("warning", folderExpandFailureLine(expanded.failed, toPull.length), {
          source: "workspace_pull",
        });
      } catch {
        /* toast is advisory */
      }
      try {
        hooks.noteFriction?.("integration_fail:folder_expand", "workspace_pull");
        // Turn-failed face (FABLE_3_0 B2): the disease behind the folder miss, counted by kind.
        const { noteTurnFailure } = await import("../turn_failed_face.js");
        noteTurnFailure("pull", expanded.failed[0]?.error || "", "workspace_pull");
      } catch {
        /* best-effort side hook */
      }
    }
    if (!toPull.length) {
      // Nothing to stage: say it on the picker (thrown ⇒ runWorkspacePull
      // keeps the picker open with the reason) instead of closing on silence.
      throw new Error(folderEmptyLine(folderNames, expanded.failed));
    }
    if (expanded.truncated || expanded.depthCapped) {
      try {
        hooks.notify?.(
          "warning",
          `Folder pull capped at ${FOLDER_EXPAND_MAX_FILES} files / ${FOLDER_EXPAND_MAX_DEPTH} levels here — pull the remaining subfolders directly, or use the bid name so the server lane (bigger caps) can transfer.`,
          { source: "workspace_pull" },
        );
      } catch {
        /* toast is advisory */
      }
    }
    if (expanded.listTruncated) {
      try {
        const { folderCapsWarning } = await import("./direct_transfer.js");
        const warn = folderCapsWarning({ list_truncated: true });
        if (warn) hooks.notify?.("warning", warn, { source: "workspace_pull" });
      } catch {
        /* toast is advisory */
      }
    }
  }
  selected = toPull;
  const total = (selected || []).length;
  const say = (kind, msg) => {
    try {
      hooks.notify?.(kind, msg, { source: "workspace_pull" });
    } catch {
      /* toast is advisory */
    }
  };
  if (total > 8) say("info", `Pulling ${total} files from SharePoint…`);
  const out = await pullItemsWithPool(selected || [], getItem);
  const s = summarizePull(out);
  if (s.missing > 0) {
    say(
      "warning",
      `${s.ready} of ${total} files pulled — ${s.missing} had no content (${s.failedNames.slice(0, 3).join(", ")}${s.missing > 3 ? "…" : ""}). Retry the pull, or add them From my computer.`,
    );
    try {
      hooks.noteFriction?.("integration_fail:pull_content_missing", "workspace_pull");
    } catch {
      /* best-effort side hook */
    }
  }
  // Feed gate echo (FEED_GATE.md §5 ship 3): the same contract Process runs,
  // on the bytes just pulled — the row and one notification say what will be
  // refused before anyone clicks Upload & Process. Best-effort, never blocks.
  try {
    const { gatePulledItems } = await import("../feed_gate_echo.js");
    gatePulledItems(out, { notify: hooks.notify });
  } catch {
    /* the echo is advisory — Process still gates */
  }
  return out;
}

