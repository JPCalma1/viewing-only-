/**
 * Server-side direct transfer (JB-5, ARRIVALS_TRAY.md) — the big highway.
 *
 * Signed-in Graph lanes (`delegated` and `graph`) post pull-to-bid so the
 * gateway streams the selection into the bid's `_uploads/{family}/` lanes.
 * Practice `mock` never POSTs. The `source === "graph"` gate is gone.
 * This module attempts that and returns marked descriptors for the staging
 * face. Practice / unsigned returns null so the browser pull path carries on.
 * A signed-in response that never comes back throws `pull_unknown` — it does
 * not say the files were not transferred. `state: running` throws
 * `pull_running` and keeps the Idempotency-Key. C-2 Pull class 413 throws
 * (`pull_class`) — never a silent null.
 */

import { gatewayUrl, resolveGatewayAuth } from "../gateway_settings.js";
import {
  keyForRetryableWrite,
  settleRetryableWrite,
  withIdempotencyKey,
} from "../idempotency_header.js";
import {
  attachAfterPull,
  readAfterPull,
  transferToastLine,
} from "../sharepoint_after_pull_receipt.js";
import { pullCompletenessLine } from "../sharepoint_pull_completeness_line.js";
import { PULL_NO_BID, PULL_NO_BIND, supportIdBit } from "../sharepoint_bind_client.js";
import {
  operationFromResults,
  paintPullFiles,
  pullOperationLine,
  pullOutcomeLists,
  pullRowAccount,
  rememberPullOperation,
  zeroLandedIsFailure,
} from "../sharepoint_pull_operation_client.js";

/** The POST prefix is frozen. Paint only while that bid is still the one on screen. */
function viewingStartBid(hooks, prefix) {
  const start = String(prefix || "").trim();
  const live = String(hooks.livePrefix?.() || "").trim();
  if (!live || !start) return true;
  return live === start;
}

function transportError(prefix, items, supportId, state, operation) {
  const op = operation || {
    state,
    destination: prefix,
    source: (items || []).map((it) => ({
      id: String(it?.id || ""),
      name: String(it?.name || ""),
      kind: String(it?.kind || ""),
    })),
    support_id: String(supportId || ""),
    accepted: state === "running",
  };
  const err = new Error(pullOperationLine(op, { prefix, items }));
  err.code = state === "running" ? "pull_running" : "pull_unknown";
  err.destination = prefix;
  err.items = items;
  err.operation = op;
  return err;
}

/** Must match ``openclaw.sharepoint_workspace.PULL_MAX_ITEMS``. */
export const DIRECT_TRANSFER_MAX_ITEMS = 400;

/**
 * Folder-walk honesty for the toast. ``list_truncated`` is Graph sibling
 * paging — silent here used to look like a complete pull.
 * @param {object} [caps]
 * @returns {string}
 */
export function folderCapsWarning(caps) {
  if (!caps || typeof caps !== "object") return "";
  const bits = [];
  if (caps.truncated || caps.depth_capped) {
    bits.push(
      `Folder transfer capped at ${caps.max_files} files / ${caps.max_depth} levels`,
    );
  }
  if (caps.list_truncated) {
    const pages = caps.list_pages || caps.list_max_pages;
    bits.push(
      pages
        ? `Graph folder list stopped after ${pages} pages — remaining siblings were not pulled`
        : "Graph folder list stopped — remaining siblings were not pulled",
    );
  }
  if (!bits.length) return "";
  return `${bits.join(". ")} — pull the remaining subfolders in another pass.`;
}

/** Signed-in Graph lanes — gateway `graph` and employee `delegated`. Practice `mock` does not. */
export function isSignedInGraphLane(provider) {
  const source = String(provider?.source || "").trim().toLowerCase();
  return source === "graph" || source === "delegated";
}

/**
 * Stable retry fingerprint — same selection on the same bid reuses the key.
 * @param {string} prefix
 * @param {Array<{id?: string, kind?: string, name?: string}>} items
 */
export function pullRetryFingerprint(prefix, items) {
  const bits = (Array.isArray(items) ? items : [])
    .map((it) => `${String(it?.id || "")}|${String(it?.kind || "")}|${String(it?.name || "")}`)
    .sort()
    .join(";");
  return `pull:${prefix}:${bits}`;
}

/**
 * @param {object} provider workspace provider (signed-in Graph lanes transfer)
 * @param {Array<object>} selected picker selections
 * @param {{ getPrefix?: () => string, notify?: (kind: string, msg: string, extra?: object) => void, fetchImpl?: typeof fetch, resolveAuth?: typeof resolveGatewayAuth }} [hooks]
 * @returns {Promise<Array<object>|null>} serverTransferred descriptors, or null to fall back
 */
export async function maybeDirectTransfer(provider, selected, hooks = {}) {
  try {
    if (!isSignedInGraphLane(provider)) return null;
    const prefix = String(hooks.getPrefix?.() || "").trim();
    const items = (Array.isArray(selected) ? selected : []).filter((it) => it && it.id);
    if (!items.length || items.length > DIRECT_TRANSFER_MAX_ITEMS) return null;
    if (!prefix) {
      try {
        hooks.notify?.("warning", PULL_NO_BID, { source: "workspace_pull" });
      } catch {
        /* toast is advisory */
      }
      const err = new Error(PULL_NO_BID);
      err.code = "pull_no_bid";
      throw err;
    }
    const auth = await (hooks.resolveAuth || resolveGatewayAuth)();
    if (!auth.configured) return null;
    const doFetch = hooks.fetchImpl || fetch;
    const graphHeaders =
      hooks.graphHeaders ||
      (await import("../sharepoint_graph_assertion.js")).graphAssertionHeaders;
    const assertion = await graphHeaders(hooks);
    const fp = pullRetryFingerprint(prefix, items);
    const key = keyForRetryableWrite(fp, `sharepoint-pull:${prefix}`);
    let r;
    try {
      r = await doFetch(gatewayUrl("/v1/workspace/sharepoint/pull-to-bid"), {
        method: "POST",
        mode: "cors",
        cache: "no-store",
        headers: withIdempotencyKey(
          {
            Authorization: auth.authorization,
            "Content-Type": "application/json",
            ...assertion,
          },
          key,
        ),
        body: JSON.stringify({
          key_prefix: prefix,
          items: items.map((it) => ({ id: String(it.id), name: String(it.name || ""), kind: String(it.kind || "") })),
        }),
      });
    } catch {
      // The handler may still be writing Spaces. Do not clear the key.
      throw transportError(prefix, items, "", "unknown");
    }
    const rid = r.headers?.get?.("X-Request-Id") || r.headers?.get?.("x-request-id") || "";
    if (r.status === 409) {
      let detail = "";
      let operation = null;
      try {
        const j = await r.json();
        const d = j && j.detail;
        detail = typeof d === "string" ? d : String((d && d.message) || "");
        operation = j && j.operation && typeof j.operation === "object" ? j.operation : null;
      } catch {
        /* body unread */
      }
      settleRetryableWrite(fp, 409);
      const err = new Error(detail || "Pull conflict — this request was not started.");
      err.code = "pull_conflict";
      err.destination = prefix;
      if (operation) err.operation = operation;
      throw err;
    }
    let earlyBody = null;
    if (r.ok) {
      try {
        earlyBody = await r.json();
      } catch {
        throw transportError(prefix, items, rid, "unknown");
      }
      const state = String(earlyBody?.state || "");
      if (state === "running" || state === "accepted") {
        throw transportError(prefix, items, earlyBody?.support_id || rid, "running", earlyBody?.operation);
      }
    }
    settleRetryableWrite(fp, r.status);
    if (r.status === 413) {
      let detail = "";
      try {
        const j = await r.json();
        detail = String((j && j.detail) || "");
      } catch {
        /* body unread */
      }
      if (detail.includes("Split the pull") || detail.includes("Pull class is")) {
        const err = new Error(detail);
        err.code = "pull_class";
        throw err;
      }
      return null; // other 413s — browser pull carries on
    }
    if (!r.ok) {
      let detail = "";
      try {
        const j = await r.json();
        const d = j && j.detail;
        detail = typeof d === "string" ? d : String((d && d.message) || "");
      } catch {
        /* body unread */
      }
      if (r.status === 503 && /Bind this bid|one grant|no SharePoint bind/i.test(detail)) {
        const err = new Error(`${PULL_NO_BIND}${supportIdBit(rid)}`);
        err.code = "pull_no_bind";
        throw err;
      }
      const err = new Error(
        (detail || `Pull did not land (HTTP ${r.status}).`) + supportIdBit(rid),
      );
      err.code = "pull_http";
      throw err;
    }
    const body = earlyBody || (await r.json());
    const results = Array.isArray(body?.results) ? body.results : [];
    const lists = pullOutcomeLists(body, results);
    const op = body?.operation || operationFromResults(prefix, items, results, rid);
    if (zeroLandedIsFailure(lists)) {
      const names = lists.failed
        .slice(0, 3)
        .map((f) => f.name || f.id)
        .filter(Boolean)
        .join(", ");
      const reasons = [...new Set(lists.failed.slice(0, 3)
        .map((f) => String(f.error || "").trim().slice(0, 500)).filter(Boolean))].join(" ");
      const err = new Error(
        (`Pull transferred 0 of ${results.length || items.length} files` +
          (names ? ` (${names})` : "") +
          (reasons ? `. ${reasons}` : ". Retry is safe — already ingested files are not duplicated.")) +
          supportIdBit(rid),
      );
      err.code = "pull_http";
      err.operation = op;
      rememberPullOperation(prefix, op);
      if (viewingStartBid(hooks, prefix)) {
        const doc = typeof document !== "undefined" ? document : null;
        if (doc) paintPullFiles(doc, op, { status: false });
      }
      throw err;
    }
    const okRows = lists.transferred;
    const failed = lists.failed;
    const receipt = String(body?.after_pull?.pulled || "").trim();
    if (receipt.startsWith("pulled:") && okRows.length) {
      const landed = okRows
        .slice(0, 3)
        .map((row) => row.name || row.id)
        .filter(Boolean)
        .join(", ");
      const err = new Error(
        `Pull failed — ${landed || `${okRows.length} files`} landed in the bid package, but the transfer receipt was not saved (${receipt}). Retry is safe — a saved receipt is not duplicated.${supportIdBit(rid)}`,
      );
      err.code = "pull_http";
      throw err;
    }
    const afterPull = readAfterPull(body?.after_pull, prefix);
    const held = lists.unread.length + lists.unsupported.length;
    const here = viewingStartBid(hooks, prefix);
    try {
      if (!here) {
        /* the bid on screen is not the one this Pull started */
      } else {
      const heldLine = !failed.length && held ? pullOperationLine(op, { prefix, items }) : "";
      hooks.notify?.(
        failed.length || held ? "warning" : "info",
        heldLine ||
          transferToastLine(
            okRows.length,
            failed.length,
            failed
              .slice(0, 3)
              .map((f) => f.name || f.id)
              .join(", "),
            afterPull,
          ),
        { source: "workspace_transfer" },
      );
      // Folder caps are said, never silent (walk + Graph sibling paging).
      const warn = folderCapsWarning(body?.folder_caps);
      if (warn) {
        hooks.notify?.("warning", warn, { source: "workspace_transfer" });
      }
      if (body?.completeness && typeof body.completeness === "object") {
        hooks.notify?.(
          failed.length || held ? "warning" : "info",
          pullCompletenessLine(body.completeness),
          { source: "workspace_transfer" },
        );
      }
      }
    } catch {
      /* toast is advisory */
    }
    const marked = attachAfterPull(
      results.filter(Boolean).map((x) => {
        const account = pullRowAccount(x);
        return {
          id: String(x.id || ""),
          name: String(x.name || ""),
          serverTransferred: account === "transferred",
          ...(account === "failed" ? { pullError: String(x.error || "Pull did not land") } : {}),
          ...(account === "unread" || account === "unsupported" ? { pullAccount: account } : {}),
          spacesKey: String(x.spacesKey || x.key || ""),
          eTag: String(x.eTag || ""),
          cTag: String(x.cTag || ""),
          sha256: String(x.sha256 || ""),
        };
      }),
      afterPull,
    );
    if (body?.completeness && typeof body.completeness === "object") {
      marked.completeness = body.completeness;
    }
    marked.pullOperation = op;
    rememberPullOperation(prefix, op);
    if (here) {
      const doc = typeof document !== "undefined" ? document : null;
      if (doc) paintPullFiles(doc, op);
    }
    return marked;
  } catch (e) {
    if (
      e &&
      (e.code === "pull_class" ||
        e.code === "pull_no_bid" ||
        e.code === "pull_no_bind" ||
        e.code === "pull_http" ||
        e.code === "pull_unknown" ||
        e.code === "pull_running" ||
        e.code === "pull_conflict")
    ) {
      throw e;
    }
    return null; // practice / unsigned — browser pull carries on
  }
}

