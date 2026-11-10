/**
 * Decision Space grain — zero-write is the product.
 *
 * Field: headboard detail open → ~1000 “need Approve”. Fetch stays
 * `?prefix=` of the Open snapshot (whole bid). Camera / scene / a
 * filename never inserts rows, never sets needApprove, never changes
 * that fetch. One-file-row (exact basename) is a tripwire test only.
 */

import { tr } from "./i18n.js";
import { paintVacant } from "./ui/vacant.js";
import {
  decisionSourceDocId,
  decisionSourceWorkbookName,
  sourcePullBasename,
} from "./decision_source_line.js";

export const DS_GRAIN_ATTR = "data-ds-grain";

export const DS_ZERO_WRITE_FACE =
  "{n} decisions on this Open snapshot — looking at a detail does not add Approves.";

/** Last path segment — a reading of the path, not a new name. */
export function grainBasename(raw) {
  const s = String(raw || "").trim();
  if (!s || /^https?:/i.test(s)) return "";
  const parts = s.replace(/\\/g, "/").split("/").filter(Boolean);
  const last = parts[parts.length - 1] || "";
  return /^https?:/i.test(last) ? "" : last;
}

function _names(entry) {
  return [sourcePullBasename(entry), decisionSourceDocId(entry), decisionSourceWorkbookName(entry)]
    .map((s) => grainBasename(s).toLowerCase())
    .filter(Boolean);
}

/** Exact basename match only — headboard.dwg ≠ headboard-detail.dwg. Tripwire. */
export function entryNamesOpenFile(entry, openFile) {
  const want = grainBasename(openFile).toLowerCase();
  if (!want) return false;
  return _names(entry).includes(want);
}

/**
 * Product reading — count on the Open snapshot, never a file chase.
 * @param {unknown[]} entries
 * @returns {{ n: number, k: null, file: string, line: string }}
 */
export function decisionGrainView(entries) {
  const list = Array.isArray(entries) ? entries : [];
  const n = list.length;
  const line = tr(DS_ZERO_WRITE_FACE).replace("{n}", String(n));
  return { n, k: null, file: "", line };
}

export function decisionGrainLine(entries) {
  return decisionGrainView(entries).line;
}

/**
 * Tripwire only — K name this basename, N stays the bid. Never paint this.
 * @param {unknown[]} entries
 * @param {string} openFile
 * @returns {{ n: number, k: number|null, file: string }}
 */
export function decisionGrainTripwire(entries, openFile) {
  const list = Array.isArray(entries) ? entries : [];
  const n = list.length;
  const file = grainBasename(openFile);
  if (!file) return { n, k: null, file: "" };
  const k = list.filter((e) => entryNamesOpenFile(e, file)).length;
  return { n, k, file };
}

/**
 * @param {HTMLElement|null} host
 * @param {unknown[]} entries
 * @param {{ document?: Document }} [opts]
 */
export function paintDecisionGrain(host, entries, opts = {}) {
  if (!host) return null;
  const options = opts && typeof opts === "object" && !Array.isArray(opts) ? opts : {};
  const doc = options.document || host.ownerDocument || document;
  const view = decisionGrainView(entries);
  let el = host.querySelector(`[${DS_GRAIN_ATTR}]`);
  if (!el) {
    el = paintVacant({
      does: view.line,
      basis: "honest vacant",
      document: doc,
    });
    if (!el) return null;
    el.setAttribute(DS_GRAIN_ATTR, "1");
    el.style.cssText = "margin:6px 0 8px;line-height:1.45";
    host.appendChild(el);
  } else {
    const does = el.querySelector("[data-vacant-does]");
    if (does) does.textContent = view.line;
    else el.textContent = view.line;
  }
  el.dataset.dsGrainN = String(view.n);
  el.dataset.dsGrainK = "";
  el.dataset.dsGrainFile = "";
  el.dataset.dsZeroWrite = "1";
  return el;
}

export default {
  DS_GRAIN_ATTR,
  DS_ZERO_WRITE_FACE,
  grainBasename,
  entryNamesOpenFile,
  decisionGrainView,
  decisionGrainLine,
  decisionGrainTripwire,
  paintDecisionGrain,
};
