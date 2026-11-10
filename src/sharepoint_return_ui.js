/**
 * SharePoint return button — copy an APPROVED deliverable back to the tenant.
 *
 * Closes the user-facing loop: Feed pulls files from SharePoint; Return
 * copies the approved outputs back there. Spaces stays the source of truth.
 * Honest states: lane-off recites the server reason (ENABLED · SITE_IDS ·
 * credentials); missing dest asks this project's operator to choose the
 * library (not a founder dest).
 * per-file results shown; Return again retries failed files (idempotent).
 * Never auto-pushes on Approve — the human clicks Return.
 */

import { tr } from "./i18n.js";
import { mintIdempotencyKey, withIdempotencyKey } from "./idempotency_header.js";
import { returnFileKind } from "./return_file_kind.js";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { pathwayButton } from "./pathway_button.js";
import { mountReturnDiff } from "./return_diff_face.js";
import { noteTurnFailure } from "./turn_failed_face.js";
import {
  openReturnDestChooser,
  returnFolderLine,
  returnLoopLine,
  suggestFeedReturnDest,
} from "./sharepoint_return_dest_ui.js";
import { returnLaneOffNote } from "./sharepoint_return_lane_face.js";
import {
  RETURN_WRITE_PERMISSION,
  classifyReturnWriteFailure,
  hasGraphAssertion,
  returnWriteConsentNodes,
} from "./sharepoint_return_write.js";

/** @type {Map<string, { enabled: boolean, reason: string, dest: object|null, dest_required: boolean, folder: string, last_returns: object[], fetchedAt: number }>} */
const _statusCache = new Map();
const STATUS_TTL_MS = 60_000;

/**
 * @param {(path: string, init?: object) => Promise<any>} gatewayFetchJson
 * @param {{ force?: boolean, prefix?: string }} [opts]
 * @returns {Promise<{ enabled: boolean, reason: string, dest: object|null, dest_required: boolean, folder: string, last_returns: object[] }>}
 */
export async function fetchReturnLaneStatus(gatewayFetchJson, opts = {}) {
  const prefix = String(opts.prefix || "");
  const now = Date.now();
  const hit = _statusCache.get(prefix);
  if (!opts.force && hit && now - hit.fetchedAt < STATUS_TTL_MS) {
    return {
      enabled: hit.enabled,
      reason: hit.reason,
      dest: hit.dest,
      dest_required: hit.dest_required,
      folder: hit.folder,
      last_returns: Array.isArray(hit.last_returns) ? hit.last_returns : [],
      referenced: hit.referenced || null,
    };
  }
  try {
    const q = prefix
      ? `/v1/deliverables/sharepoint-return/status?prefix=${encodeURIComponent(prefix)}`
      : "/v1/deliverables/sharepoint-return/status";
    const data = await gatewayFetchJson(q);
    const enabled = Boolean(data?.enabled);
    const reason = String(data?.reason || "");
    const dest = data?.dest && typeof data.dest === "object" ? data.dest : null;
    const dest_required = dest == null;
    const folder = String(data?.folder || "").trim();
    const last_returns = Array.isArray(data?.last_returns) ? data.last_returns : [];
    // In-door (MVP_LIFT ship 7) — which SharePoint fed this bid; null when the
    // gateway predates the field (never invented).
    const referenced = data?.referenced && typeof data.referenced === "object" ? data.referenced : null;
    _statusCache.set(prefix, {
      enabled,
      reason,
      dest,
      dest_required,
      folder,
      last_returns,
      referenced,
      fetchedAt: now,
    });
    return { enabled, reason, dest, dest_required, folder, last_returns, referenced };
  } catch {
    const row = {
      enabled: false,
      reason: "status unavailable",
      dest: null,
      dest_required: true,
      folder: "",
      last_returns: [],
      referenced: null,
      fetchedAt: now,
    };
    _statusCache.set(prefix, row);
    return {
      enabled: false,
      reason: "status unavailable",
      dest: null,
      dest_required: true,
      folder: "",
      last_returns: [],
      referenced: null,
    };
  }
}

/** Same sentence the gateway returns when an approved pack has no Spaces keys. */
export const RETURN_EMPTY_PACK =
  "This pack has no files to return. Create a new draft from a Scope that shows files on this bid, Approve that pack, then Return. Retrying this pack stays 0 of 0.";

/** Files Return can copy. Null when this row did not say what it holds. A blank spaces key is not a file. */
export function returnableFileCount(deliverable) {
  const contents = deliverable?.contents;
  if (!Array.isArray(contents)) return null;
  return contents.filter((c) => String(c?.spaces_key || "").trim()).length;
}

/** Latest receipt for one deliverable from the status payload. */
export function lastReturnFor(deliverableId, lastReturns) {
  const id = String(deliverableId || "").trim();
  if (!id || !Array.isArray(lastReturns)) return null;
  return lastReturns.find((r) => String(r?.deliverable_id || "") === id) || null;
}

/** Test helper. */
export function resetReturnLaneStatusCache() {
  _statusCache.clear();
}

try {
  eventBus.subscribe(TOPICS.BID_CONTEXT_CHANGED, () => {
    resetReturnLaneStatusCache();
  });
} catch {
  /* isolated tests still call resetReturnLaneStatusCache */
}

/** Look-only cache peek for Chat — null when Withdraw has not fetched yet. */
export function peekReturnLaneStatus(prefix = "") {
  const hit = _statusCache.get(String(prefix || ""));
  if (!hit) return null;
  return { enabled: hit.enabled, reason: hit.reason };
}

/**
 * @param {{ results?: Array<{ spaces_key?: string, ok?: boolean, webUrl?: string, skipped?: string, error?: string }>, files_ok?: number, files_total?: number }} data
 * @returns {{ summary: string, rows: Array<{ name: string, ok: boolean, note: string, webUrl: string }> }}
 */
/** When it went and which bytes it was — so two bids' rows are not interchangeable. Unread parts are omitted. */
function alreadyReturnedNote(r) {
  const when = String(r.returned_at || "").match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  const sha = /^[0-9a-f]{8}/i.test(String(r.sha256 || "")) ? String(r.sha256).slice(0, 8) : "";
  if (!when && !sha) return "already returned";
  const on = when ? ` on ${when[1]} ${when[2]} UTC` : "";
  const same = sha ? ` — same file (${sha}), nothing changed since` : "";
  return `already returned${on}${same}`;
}

export function summarizeReturnResults(data = {}) {
  const rows = (Array.isArray(data.results) ? data.results : []).map((r) => ({
    name: String(r.spaces_key || "").split("/").pop() || "(file)",
    ok: Boolean(r.ok),
    luxon: returnFileKind(r.spaces_key).luxon,
    note: (() => {
      const { kind } = returnFileKind(r.spaces_key);
      const base = r.skipped
        ? alreadyReturnedNote(r)
        : r.ok
          ? r.landed_as
            ? `returned as ${r.landed_as} — a same-named file was already there and was kept`
            : "returned"
          : String(r.error || "failed").slice(0, 120);
      return kind ? `${kind} — ${base}` : base;
    })(),
    webUrl: String(r.webUrl || ""),
  }));
  const ok = Number(data.files_ok) || 0;
  const total = Number(data.files_total) || rows.length;
  const records = rows.filter((r) => r.luxon).length;
  const yours = rows.length - records;
  const split = records && yours
    ? ` ${tr("{yours} are your own files and {records} are AEP AI's records of this run.")
      .replace("{yours}", String(yours)).replace("{records}", String(records))}`
    : "";
  return {
    summary: `Returned ${ok} of ${total} file(s).${split} The files stay in this bid.`,
    rows,
  };
}

/**
 * Mount the Return button into a deliverable row's actions cell.
 * @param {HTMLElement} actionsEl
 * @param {{
 *   deliverable: { deliverable_id: string, approval?: { status?: string } },
 *   prefix: string,
 *   gatewayFetchJson: (path: string, init?: object) => Promise<any>,
 *   openModal: (title: string, nodes: Node[]) => void,
 *   el: (tag: string, opts?: object) => HTMLElement,
 *   document?: Document,
 *   suggestFeedDestFn?: (prefix: string) => Promise<object|null>|object|null,
 *   writeHeadersFn?: (opts?: { write?: boolean }) => Promise<Record<string, string>>,
 * }} opts
 */
function _stripReturnChrome(actionsEl) {
  if (!actionsEl) return;
  for (const n of [
    ...actionsEl.querySelectorAll(
      "[data-sharepoint-return], [data-return-lane-off], [data-return-change-dest], [data-return-dest-current], [data-return-receipt]",
    ),
  ]) {
    n.remove();
  }
}

function _destLabel(dest) {
  if (!dest || typeof dest !== "object") return "";
  return String(dest.label || dest.drive_id || "").trim();
}

function _appendDestNote(actionsEl, doc, loopText, folder) {
  const now = doc.createElement("div");
  now.dataset.returnDestCurrent = "1";
  now.style.cssText = "font-size:var(--lux-fs-sm, 0.875rem);color:var(--lux-text-muted, #9aa1ad);margin-top:4px";
  now.appendChild(doc.createTextNode(loopText));
  const lands = returnFolderLine(folder);
  if (lands) {
    now.appendChild(doc.createElement("br"));
    const path = doc.createElement("span");
    path.dataset.returnFolder = "1";
    path.textContent = lands;
    now.appendChild(path);
  }
  actionsEl.appendChild(now);
}

function _receiptLinks(receipt, names, fallbackUrl) {
  const raw = Array.isArray(receipt?.links) ? receipt.links : [];
  const out = [];
  for (const row of raw) {
    const name = String(row?.name || "").trim();
    const href = String(row?.web_url || row?.webUrl || "").trim();
    if (!name || !href || href === "0") continue;
    out.push({ name, href });
  }
  if (out.length) return out;
  if (fallbackUrl && names.length) return [{ name: names[names.length - 1], href: fallbackUrl }];
  if (fallbackUrl) return [{ name: tr("Open"), href: fallbackUrl }];
  return [];
}

function _appendReturnReceipt(actionsEl, doc, receipt) {
  if (!receipt || actionsEl.querySelector("[data-return-receipt]")) return;
  const note = doc.createElement("div");
  note.dataset.returnReceipt = "1";
  note.style.cssText = "font-size:var(--lux-fs-sm, 0.875rem);color:var(--lux-text-muted, #9aa1ad);margin-top:4px";
  const n = Number(receipt.files_ok) || 0;
  const when = String(receipt.ts || "").trim();
  const names = Array.isArray(receipt.names)
    ? receipt.names.map((name) => String(name || "").trim()).filter(Boolean)
    : [];
  const line = tr("Already returned. The files stay in this bid.");
  note.textContent = names.length ? `${line} ${names.join(", ")}` : line;
  if (n || when) note.title = [n ? `${n}` : "", when].filter(Boolean).join(" · ");
  const url = String(receipt.web_url || "").trim();
  for (const row of _receiptLinks(receipt, names, url && url !== "0" ? url : "")) {
    const a = doc.createElement("a");
    a.href = row.href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = row.name;
    a.style.cssText = "color:#7cb8ff;margin-left:6px";
    note.appendChild(a);
  }
  actionsEl.appendChild(note);
}

function _uniqueMissingNames(values) {
  if (!Array.isArray(values)) return [];
  const names = [];
  for (const value of values) {
    if (typeof value !== "string" || !value.trim() || names.includes(value)) continue;
    names.push(value);
  }
  return names;
}

function _missingPartsForDeliverable(deliverable) {
  const gaps = Array.isArray(deliverable?.not_attached) ? deliverable.not_attached : [];
  return _uniqueMissingNames(gaps.map((gap) => gap?.part));
}

function _missingPartsFromError(error) {
  const message = String(error?.message || error || "");
  const statusMatch = message.match(/\bHTTP\s+(\d{3})\b/);
  const status = Number(error?.status || error?.response?.status || statusMatch?.[1] || 0);
  if (status !== 409) return [];
  let body = error?.responseBody;
  if (!body) {
    const start = message.indexOf("{");
    if (start >= 0) {
      try {
        body = JSON.parse(message.slice(start));
      } catch {
        body = null;
      }
    }
  }
  const detail = body?.detail;
  return detail && typeof detail === "object"
    ? _uniqueMissingNames(detail.missing_parts)
    : [];
}

function _showMissingPartsAcceptance(doc, opts, deliverableId, names, onAccept) {
  const missing = _uniqueMissingNames(names);
  if (!missing.length) return;
  const note = doc.createElement("div");
  note.textContent = tr("These pack parts are not attached:");
  const list = doc.createElement("ul");
  for (const name of missing) {
    const row = doc.createElement("li");
    row.textContent = name;
    list.appendChild(row);
  }
  const label = doc.createElement("label");
  const checkbox = doc.createElement("input");
  checkbox.type = "checkbox";
  checkbox.dataset.returnMissingAcknowledgment = "1";
  label.appendChild(checkbox);
  label.appendChild(doc.createTextNode(` ${tr("I accept these missing parts")}`));
  const action = doc.createElement("button");
  action.type = "button";
  action.className = "panel-quick-btn";
  action.dataset.returnWithMissingParts = "1";
  action.textContent = tr("Return with missing parts");
  action.disabled = true;
  checkbox.addEventListener("change", () => {
    action.disabled = !checkbox.checked;
  });
  action.addEventListener("click", () => {
    if (!checkbox.checked) return;
    action.disabled = true;
    void onAccept(missing);
  });
  opts.openModal(`Return ${deliverableId}`, [note, list, label, action]);
}

export function mountSharePointReturnButton(actionsEl, opts) {
  const doc = opts.document || actionsEl?.ownerDocument || document;
  const d = opts.deliverable;
  if (!actionsEl || !d) return;
  const status = String(d.approval?.status || "");
  const prefix = String(opts.prefix || "");
  let postDest = null;
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "panel-quick-btn";
  btn.dataset.sharepointReturn = "1";
  btn.textContent = tr("Return to SharePoint");
  btn.disabled = true;
  btn.title =
    status === "approved"
      ? tr("Return copies approved files to SharePoint. The files stay in this bid.")
      : tr("Approve first, then Return copies files to the customer SharePoint.");
  actionsEl.appendChild(btn);

  function remount() {
    _stripReturnChrome(actionsEl);
    mountSharePointReturnButton(actionsEl, opts);
  }

  async function openChooser(currentDest) {
    await openReturnDestChooser({
      prefix,
      dest: currentDest,
      el: opts.el,
      document: doc,
      openModal: opts.openModal,
      gatewayFetchJson: opts.gatewayFetchJson,
      writeHeadersFn: opts.writeHeadersFn,
      onSaved: () => {
        resetReturnLaneStatusCache();
        remount();
      },
    });
  }

  void (async () => {
    const lane = await fetchReturnLaneStatus(opts.gatewayFetchJson, { prefix, force: true });
    if (!btn.isConnected) return;
    _appendReturnReceipt(actionsEl, doc, lastReturnFor(d.deliverable_id, lane.last_returns));
    if (!lane.enabled) {
      const off = returnLaneOffNote({
        reason: lane.reason,
        approved: status === "approved",
      });
      btn.dataset.laneOff = "1";
      btn.dataset.laneReason = String(lane.reason || "");
      btn.title = off;
      if (!actionsEl.querySelector("[data-return-lane-off]")) {
        const note = doc.createElement("div");
        note.dataset.returnLaneOff = "1";
        note.dataset.returnLaneReason = String(lane.reason || "");
        note.style.cssText =
          "font-size:var(--lux-fs-sm, 0.875rem);color:var(--lux-text-muted, #9aa1ad);margin-top:4px";
        note.appendChild(doc.createTextNode(off));
        note.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
        note.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
        actionsEl.appendChild(note);
      }
      return;
    }
    if (status !== "approved") return;
    if (returnableFileCount(d) === 0) {
      btn.disabled = false;
      btn.dataset.emptyPack = "1";
      btn.title = tr(RETURN_EMPTY_PACK);
      if (!actionsEl.querySelector("[data-return-empty-pack]")) {
        const note = doc.createElement("div");
        note.dataset.returnEmptyPack = "1";
        note.style.cssText =
          "font-size:var(--lux-fs-sm, 0.875rem);color:var(--lux-text-muted, #9aa1ad);margin-top:4px";
        note.appendChild(doc.createTextNode(tr(RETURN_EMPTY_PACK)));
        note.appendChild(pathwayButton(tr("Open Outputs →"), { id: "outputs" }));
        note.appendChild(pathwayButton(tr("Request reprocess in Versions →"), { id: "versions" }));
        actionsEl.appendChild(note);
      }
      return;
    }
    // C2: what this pack carries that the last Return did not — before the click.
    void mountReturnDiff({ actionsEl, document: doc, gatewayFetchJson: opts.gatewayFetchJson, prefix, deliverableId: d.deliverable_id });
    let feedDest = null;
    try {
      feedDest = opts.suggestFeedDestFn
        ? await Promise.resolve(opts.suggestFeedDestFn(prefix))
        : await suggestFeedReturnDest({ prefix });
    } catch {
      feedDest = null;
    }
    const saved = lane.dest;
    const bound = String(saved?.source || feedDest?.source || "").trim() === "bind";
    const needDest = !saved || lane.dest_required;
    const dest = needDest ? feedDest : saved;
    const sameAsFeed = Boolean((needDest && feedDest) || bound);
    if (needDest && !feedDest) {
      btn.textContent = tr("Choose Return library");
      btn.dataset.chooseDest = "1";
      btn.title = tr(
        "Choose this project's Return library. Approved packs copy here — the files stay in this bid.",
      );
      btn.disabled = false;
      _appendDestNote(
        actionsEl,
        doc,
        returnLoopLine({ feedLabel: "", destLabel: "" }),
        lane.folder,
      );
      return;
    }
    btn.disabled = false;
    if (needDest && feedDest) {
      btn.dataset.useFeedDest = "1";
      postDest = dest;
    }
    const label = _destLabel(dest);
    const source = String((saved && saved.source) || (sameAsFeed ? "feed" : "") || "");
    btn.title =
      source === "env"
        ? tr("IT fallback library — change it for this project.")
        : label
          ? `${tr("Returns to")} ${label}`
          : tr("Return copies approved files to SharePoint. The files stay in this bid.");
    _appendDestNote(
      actionsEl,
      doc,
      returnLoopLine({
        feedLabel: _destLabel(feedDest) || (sameAsFeed ? label : ""),
        destLabel: label,
        destSource: source,
        sameAsFeed,
      }),
      lane.folder,
    );
    if (!actionsEl.querySelector("[data-return-change-dest]")) {
      const change = doc.createElement("button");
      change.type = "button";
      change.className = "panel-quick-btn";
      change.dataset.returnChangeDest = "1";
      change.textContent = tr("Change Return library");
      change.title = tr("Choose this project's Return library. Approved packs copy here — the files stay in this bid.");
      change.addEventListener("click", () => {
        void openChooser(dest);
      });
      actionsEl.appendChild(change);
    }
  })();

  async function submitReturn(body, acknowledgedMissing = []) {
    btn.disabled = true;
    try {
      const writeHeaders =
        opts.writeHeadersFn ||
        (await import("./sharepoint_graph_assertion.js")).graphAssertionHeaders;
      const assertion = await writeHeaders({ write: true });
      if (!hasGraphAssertion(assertion)) {
        opts.openModal(`Return ${d.deliverable_id}`, returnWriteConsentNodes(opts.el, { document: doc }));
        return;
      }
      const payload = acknowledgedMissing.length
        ? { ...body, acknowledged_missing: acknowledgedMissing }
        : body;
      const headers = withIdempotencyKey(
        assertion,
        mintIdempotencyKey(`sharepoint-return:${d.deliverable_id}`),
      );
      const data = await opts.gatewayFetchJson(
        `/v1/deliverables/${encodeURIComponent(d.deliverable_id)}/sharepoint-return?prefix=${encodeURIComponent(prefix)}`,
        { method: "POST", body: JSON.stringify(payload), headers },
      );
      const view = summarizeReturnResults(data);
      const empty = (Number(data?.files_total) || view.rows.length) === 0;
      if (empty) {
        const note = opts.el("div", { text: tr(RETURN_EMPTY_PACK) });
        const paths = opts.el("div");
        paths.appendChild(pathwayButton(tr("Open Outputs →"), { id: "outputs" }));
        paths.appendChild(pathwayButton(tr("Request reprocess in Versions →"), { id: "versions" }));
        opts.openModal(`Return ${d.deliverable_id}`, [note, paths]);
        return;
      }
      const note = opts.el("div", { text: tr(view.summary) });
      const list = doc.createElement("ul");
      list.dataset.sharepointReturnResults = "1";
      list.style.cssText = "list-style:none;padding:0;margin:6px 0;max-height:50vh;overflow:auto";
      for (const row of view.rows) {
        const li = doc.createElement("li");
        li.style.cssText = "margin-bottom:4px;font-size:var(--lux-fs-md, 1rem)";
        li.textContent = `${row.ok ? "✓" : "✗"} ${row.name} — ${row.note}`;
        if (row.webUrl) {
          const a = doc.createElement("a");
          a.href = row.webUrl;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.textContent = tr("Open");
          a.style.cssText = "color:#7cb8ff;margin-left:6px";
          li.appendChild(a);
        }
        list.appendChild(li);
      }
      const retryNote = opts.el("div", {
        text: tr("Return again to retry failed files."),
      });
      retryNote.style.cssText =
        "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-sm, 0.875rem)";
      opts.openModal(`Return ${d.deliverable_id}`, [note, list, retryNote]);
      resetReturnLaneStatusCache();
      try {
        eventBus.publish("decision:row_added", {
          kind: "sharepoint_returned",
          deliverable_id: d.deliverable_id,
        });
      } catch {
        /* pulse is best-effort */
      }
      remount();
    } catch (e) {
      const missing = _missingPartsFromError(e);
      if (missing.length) {
        _showMissingPartsAcceptance(doc, opts, d.deliverable_id, missing, (names) =>
          submitReturn(body, names),
        );
        return;
      }
      const msg = String(e?.message || e);
      if (/Choose this project's Return library/i.test(msg)) {
        await openChooser(null);
        return;
      }
      const writeKind = classifyReturnWriteFailure(msg);
      if (writeKind) {
        opts.openModal(
          `Return ${d.deliverable_id}`,
          returnWriteConsentNodes(opts.el, {
            document: doc,
            message: writeKind === "permission" ? RETURN_WRITE_PERMISSION : undefined,
          }),
        );
        return;
      }
      // Turn-failed face (FABLE_3_0 B2): disease + fix, raw message as detail, counted.
      const failure = noteTurnFailure("return", msg, "withdraw");
      const fail = opts.el("div", { text: `${tr("SharePoint return failed")}: ${failure.text}` });
      fail.dataset.turnFailed = failure.disease;
      if (failure.detail && !failure.text.includes(failure.detail)) {
        const detail = opts.el("div", { text: failure.detail });
        detail.style.cssText = "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-sm, 0.875rem);margin-top:4px";
        fail.appendChild(detail);
      }
      const paths = opts.el("div");
      if (failure.disease === "open_decision") {
        paths.appendChild(pathwayButton(tr("Open Decision Space →"), { id: "decision_space" }));
      }
      paths.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
      paths.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
      opts.openModal(`Return ${d.deliverable_id}`, [fail, paths]);
    } finally {
      if (status === "approved" && !btn.dataset.laneOff && btn.dataset.chooseDest !== "1") {
        btn.disabled = false;
      }
    }
  }

  btn.addEventListener("click", () => {
    void (async () => {
      if (btn.disabled) return;
      if (btn.dataset.emptyPack === "1") {
        const note = opts.el("div", { text: tr(RETURN_EMPTY_PACK) });
        const paths = opts.el("div");
        paths.appendChild(pathwayButton(tr("Open Outputs →"), { id: "outputs" }));
        paths.appendChild(pathwayButton(tr("Request reprocess in Versions →"), { id: "versions" }));
        opts.openModal(`Return ${d.deliverable_id}`, [note, paths]);
        return;
      }
      if (btn.dataset.chooseDest === "1") {
        await openChooser(null);
        return;
      }
      const body =
        btn.dataset.useFeedDest === "1" && postDest
          ? {
              site_id: postDest.site_id,
              drive_id: postDest.drive_id,
              label: postDest.label || "",
              web_url: postDest.web_url || "",
            }
          : {};
      const missing = _missingPartsForDeliverable(d);
      if (missing.length) {
        _showMissingPartsAcceptance(doc, opts, d.deliverable_id, missing, (names) =>
          submitReturn(body, names),
        );
        return;
      }
      await submitReturn(body);
    })();
  });
}
