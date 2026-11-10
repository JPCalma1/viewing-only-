/**
 * BOQ strip readings as luxon-pill — TARGET_STATE P6 hop 86.
 * Same copy · same hexes as the retired BOQ sheet.
 * The pill primitive module stays off the entry chunk.
 */

import { tr } from "./i18n.js";
import { fetchArtifactText } from "./workspace/artifact_source.js";

const UNREAD_WORK_ITEM_CODE = "MF:unread";

/**
 * @param {Document} doc
 * @param {string} kind
 * @param {string} text
 * @returns {HTMLElement}
 */
function paintBoqPill(doc, kind, text) {
  const n = doc.createElement("span");
  n.setAttribute("class", "luxon-pill");
  n.setAttribute("data-boq", kind);
  n.textContent = text;
  return n;
}

/**
 * Provenance status cell: no-IFC · superseded · needs-review.
 * @param {HTMLElement|null} statusCell
 * @param {{ gid?: string, controlling?: { status?: string }|null, document?: Document }} [opts]
 */
export function paintBoqProvenanceStatus(statusCell, opts = {}) {
  if (!statusCell) return;
  const doc = opts.document || statusCell.ownerDocument || document;
  const gid = String(opts.gid || "").trim();
  const controlling = opts.controlling || null;
  const nodes = [];
  if (!gid) nodes.push(paintBoqPill(doc, "no-ifc", "no IFC match"));
  if (controlling && controlling.status === "superseded") {
    nodes.push(paintBoqPill(doc, "superseded", "controlling drawing superseded"));
  }
  if (controlling && controlling.status === "needs_review") {
    nodes.push(paintBoqPill(doc, "needs-review", "drawing needs review"));
  }
  if (!nodes.length) {
    statusCell.textContent = "—";
    return;
  }
  statusCell.replaceChildren();
  for (const n of nodes) statusCell.appendChild(n);
}

/**
 * Work-item count beside provenance. A missing column leaves the cell alone.
 * @param {HTMLElement|null} statusCell
 * @param {{ present?: boolean, code?: string, unreadCount?: number, document?: Document }} [opts]
 */
export function paintBoqWorkItemStatus(statusCell, opts = {}) {
  if (!statusCell || !opts.present) return;
  if (String(opts.code || "").trim() !== UNREAD_WORK_ITEM_CODE) return;
  const doc = opts.document || statusCell.ownerDocument || document;
  const n = Number(opts.unreadCount);
  const count = Number.isFinite(n) ? n : 1;
  statusCell.appendChild(paintBoqPill(doc, "work-item-unread", `${count} ${tr("not classified")}`));
}

/** Sibling of the BOQ csv. Empty when that csv URL is not the one we know. */
export function workItemStatusUrl(boqCsvUrl) {
  const text = String(boqCsvUrl || "").trim();
  if (!text.includes("boq_lines.csv")) return "";
  return text.replace(/boq_lines\.csv(\?.*)?$/, "boq_work_item_status.json$1");
}

/** Loaded rows only. Null when the column is not on the rows. */
export function countLoadedUnread(rows) {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.some((row) => row && Object.prototype.hasOwnProperty.call(row, "work_item_code"))) return null;
  let n = 0;
  for (const row of list) {
    const code = String(row?.work_item_code || "").trim();
    if (!code || code === UNREAD_WORK_ITEM_CODE) n += 1;
  }
  return n;
}

/** Status JSON from the artifact host. No gateway bearer. */
async function fetchStatusJson(url) {
  const res = await fetchArtifactText(url);
  if (!res.ok) throw new Error("status file absent");
  return JSON.parse(res.text);
}

/**
 * One read of the status file. The loaded rows are the count when it is absent.
 * @param {string} url
 * @param {Array<Record<string, unknown>>} rows
 * @param {(path: string) => Promise<unknown>} [fetchJson]
 */
export async function readWorkItemUnreadCount(url, rows, fetchJson = fetchStatusJson) {
  const href = String(url || "").trim();
  if (href) {
    try {
      const body = await fetchJson(href);
      const n = Number(body && body.unread_count);
      if (Number.isFinite(n)) return n;
    } catch {
      /* the loaded rows are the count when the file is absent */
    }
  }
  const counted = countLoadedUnread(rows);
  return counted == null ? 0 : counted;
}

/**
 * Costing-reference match cell.
 * @param {HTMLElement|null} matchCell
 * @param {{ method?: string, sampleCount?: string|number, document?: Document }} [opts]
 */
export function paintBoqCostMatch(matchCell, opts = {}) {
  if (!matchCell) return;
  const doc = opts.document || matchCell.ownerDocument || document;
  const method = opts.method || "none";
  const sampleCount = String(opts.sampleCount ?? "0");
  let kind = "cost-none";
  let text = "no historical match";
  if (method === "exact_item_code") {
    kind = "cost-exact";
    text = `exact (n=${sampleCount})`;
  } else if (method === "material_index") {
    kind = "cost-material";
    text = `material (n=${sampleCount})`;
  } else if (method === "description_similarity") {
    kind = "cost-similar";
    text = `similar (n=${sampleCount})`;
  }
  matchCell.replaceChildren();
  matchCell.appendChild(paintBoqPill(doc, kind, text));
}
