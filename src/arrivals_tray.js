/**
 * Arrivals tray — per-file destination proposals (ARRIVALS_TRAY.md).
 *
 * Every queued file carries a PROPOSED storage family (the same five sealed
 * `_uploads/{family}/` lanes the publish pipeline routes by) that the
 * operator can override per row; the existing whole-queue dropdown stays as
 * the sweep. Files are evidence, never a document taxonomy — the proposal
 * routes storage lanes, it never renames files or invents folder trees.
 * Split from bid_upload.js (frozen god-file).
 */

import { noteFriction } from "./friction_evidence.js";
import {
  headersLookVendorCatalog,
  peekCsvHeadersFromFile,
} from "./ingest_file_sort.js";

/** The five sealed storage families (mirrors GET /v1/api-faces source_types). */
export const FAMILY_OPTIONS = Object.freeze([
  Object.freeze({ id: "intent", label: "Project intent" }),
  Object.freeze({ id: "commercial", label: "Commercial" }),
  Object.freeze({ id: "vendor", label: "Vendor" }),
  Object.freeze({ id: "cad", label: "CAD / 3D" }),
  Object.freeze({ id: "system", label: "System" }),
]);

const _LABELS = Object.freeze(
  Object.fromEntries(FAMILY_OPTIONS.map((f) => [f.id, f.label])),
);

/** Plain label for a family id (falls back to the id — never invented). */
export function familyLabel(id) {
  return _LABELS[String(id || "").trim()] || String(id || "").trim();
}

/**
 * Attach the per-row family proposal select to a queued bid file row.
 * The select's value IS the proposal (auto-inferred by the caller); changing
 * it re-routes only this file. Idempotent per row.
 *
 * @param {object} bf bid-file entry ({ sourceType, sourceTypeLabel, rowEl })
 * @param {{ onChange?: (bf: object) => void, document?: Document }} [opts]
 * @returns {HTMLSelectElement|null}
 */
export function attachFamilyProposal(bf, opts = {}) {
  const row = bf && bf.rowEl;
  if (!row || row.querySelector("[data-family-proposal]")) return null;
  const doc = opts.document || row.ownerDocument || document;
  const select = doc.createElement("select");
  select.dataset.familyProposal = "1";
  select.className = "bid-family-proposal";
  select.title =
    "Proposed storage lane for this file — evidence routing, never a folder taxonomy. Override per file, or use the dropdown above to sweep the whole queue.";
  for (const fam of FAMILY_OPTIONS) {
    const opt = doc.createElement("option");
    opt.value = fam.id;
    opt.textContent = fam.label;
    if (fam.id === String(bf.sourceType || "")) opt.selected = true;
    select.appendChild(opt);
  }
  select.addEventListener("change", () => {
    bf.sourceType = select.value;
    bf.sourceTypeLabel = familyLabel(select.value);
    try {
      opts.onChange?.(bf);
    } catch {
      /* meta refresh is advisory */
    }
  });
  const meta = row.children && row.children[1];
  (meta || row).appendChild(select);
  void retagVendorCsvFromPeek(bf, opts);
  return select;
}

/**
 * Generic-named vendor price lists infer as commercial (filename-only).
 * Peek the first CSV row; sku+price and no qty retags Vendor — never
 * invents SKUs, never yanks an operator cad/intent/system override.
 * @returns {Promise<boolean>}
 */
export async function retagVendorCsvFromPeek(bf, opts = {}) {
  const file = bf && bf.file;
  if (!file) return false;
  const headers = await peekCsvHeadersFromFile(file);
  bf.csvHeaders = headers;
  const family = String(bf.sourceType || "");
  const zip = String(file.name || "").toLowerCase().endsWith(".zip");
  if (family !== "commercial" && family !== "intent" && !(family === "system" && zip)) return false;
  if (!headersLookVendorCatalog(headers)) return false;
  bf.sourceType = "vendor";
  bf.sourceTypeLabel = familyLabel("vendor");
  refreshFamilyProposal(bf);
  try {
    noteFriction("integration_fail:vendor_csv_as_boq", "bid_upload");
  } catch {
    /* best-effort */
  }
  try {
    opts.onChange?.(bf);
  } catch {
    /* meta refresh is advisory */
  }
  return true;
}

/** Keep a row's select in sync after a whole-queue sweep. */
export function refreshFamilyProposal(bf) {
  const select = bf && bf.rowEl && bf.rowEl.querySelector("[data-family-proposal]");
  if (select && select.value !== String(bf.sourceType || "")) {
    select.value = String(bf.sourceType || "");
  }
}

/**
 * Repaint a row's meta text node (the family select stays appended after it).
 * @param {object} bf
 * @param {(n: number) => string} formatBytes
 */
export function refreshRowMeta(bf, formatBytes) {
  const metaEl = bf?.rowEl?.children?.[1];
  if (!metaEl || !metaEl.firstChild) return;
  metaEl.firstChild.textContent = `${formatBytes(bf.file.size)} · ${bf.contentType} · ${bf.sourceTypeLabel}`;
}

/**
 * The whole-queue sweep: retag every file (auto = re-infer per file), then
 * repaint the meta text and re-sync each row's proposal select.
 * @param {Array<object>} queue
 * @param {string} selected "auto" or a family id
 * @param {{ inferSourceType: (name: string) => string, labelFor: (id: string) => string, formatBytes: (n: number) => string }} deps
 */
export function sweepQueueFamilies(queue, selected, deps) {
  for (const bf of Array.isArray(queue) ? queue : []) {
    bf.sourceType =
      selected === "auto"
        ? deps.inferSourceType(bf.file.name, bf.csvHeaders)
        : selected;
    bf.sourceTypeLabel = deps.labelFor(bf.sourceType);
    refreshRowMeta(bf, deps.formatBytes);
    refreshFamilyProposal(bf);
  }
}

export default {
  FAMILY_OPTIONS,
  familyLabel,
  attachFamilyProposal,
  retagVendorCsvFromPeek,
  refreshFamilyProposal,
  refreshRowMeta,
  sweepQueueFamilies,
};
