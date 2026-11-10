/**
 * STEP library vacuum — parts exist; none are STEP-backed atoms.
 *
 * Production 2026-09-08 bid luxos:
 * - `components.csv` 496 rows, all `step_artifact_status=not_required`,
 *   empty `step_artifact_rel_path`.
 * - `part_index.csv` 12 StepOwnerLeaf, empty STEP paths.
 * - Kit `_uploads/cad/sample.stp`.
 * Treating "N components loaded" as a filled STEP library is SILENT.
 * Count from the CSVs on screen; never invent rows, scores, or percentages.
 * BOQ-only bids with no part_index and no kit .stp stay quiet.
 */

import { parseDelimited } from "./lib/csv.js";

export const STEP_ATOMS_NONE_LINE =
  "{parts} part_index row(s) have no STEP path. {n} rows on this bid are a quantity list, not STEP files. The kit has {stp} .stp file(s) that did not become part files. Next: Re-Process in Versions.";

export const STEP_ATOMS_NONE_LINE_NO_STP =
  "{parts} part_index row(s) have no STEP path. {n} rows on this bid are a quantity list, not STEP files. Next: Re-Process in Versions.";

export const STEP_ATOMS_NEXT_LABEL = "Open Versions →";

const _KIT_STEP_EXT = /\.(stp|step)$/i;

/**
 * @param {string} [anchorUrl]
 * @param {string} fileName
 */
export function siblingCsvUrl(anchorUrl, fileName) {
  const s = String(anchorUrl || "").trim();
  const i = s.lastIndexOf("/");
  return i > 0 ? `${s.slice(0, i + 1)}${fileName}` : "";
}

/**
 * Fail-open CSV fetch — 404 / network never throws.
 * @param {string} url
 * @param {(input: string, init?: object) => Promise<{ok?: boolean, status?: number, text: () => Promise<string>}>} [fetchImpl]
 */
export async function fetchCsvRows(url, fetchImpl) {
  const href = String(url || "").trim();
  if (!href) return [];
  const doFetch = fetchImpl || (typeof fetch !== "undefined" ? fetch : null);
  if (!doFetch) return [];
  try {
    const r = await doFetch(href, { mode: "cors", cache: "no-store" });
    if (!r || !r.ok) return [];
    const text = await r.text();
    return parseDelimited(text, { maxRows: 5000 }).rows || [];
  } catch {
    return [];
  }
}

/**
 * @param {Array<{step_artifact_rel_path?: string}>|null|undefined} rows
 */
export function countStepBacked(rows) {
  const list = Array.isArray(rows) ? rows : [];
  return list.filter((r) => String(r.step_artifact_rel_path || "").trim()).length;
}

/**
 * @param {Array<{file_name?: string, rel_path?: string}>|null|undefined} planRows
 */
export function countKitStepFiles(planRows) {
  const list = Array.isArray(planRows) ? planRows : [];
  return list.filter((r) =>
    _KIT_STEP_EXT.test(String(r.file_name || r.rel_path || "")),
  ).length;
}

/**
 * @param {{
 *   componentRows?: Array<object>,
 *   partRows?: Array<object>,
 *   planRows?: Array<object>,
 *   ownerFileCount?: number,
 * }} [input]
 * @returns {{ kind: "none"|"ok", componentCount: number, partCount: number, stepBacked: number, kitStp: number }}
 */
export function stepAtomsFrom(input = {}) {
  const componentRows = Array.isArray(input.componentRows) ? input.componentRows : [];
  const partRows = Array.isArray(input.partRows) ? input.partRows : [];
  const planRows = Array.isArray(input.planRows) ? input.planRows : [];
  const ownerFiles = Math.max(0, Number(input.ownerFileCount) || 0);
  const componentCount = componentRows.length;
  const partCount = partRows.length;
  const stepBacked = countStepBacked(partRows) + countStepBacked(componentRows);
  const kitStp = countKitStepFiles(planRows) || ownerFiles;
  const kind =
    componentCount > 0 && partCount > 0 && stepBacked === 0 ? "none" : "ok";
  return { kind, componentCount, partCount, stepBacked, kitStp };
}

/**
 * @param {ReturnType<typeof stepAtomsFrom>} view
 * @param {(s: string) => string} [tr]
 */
export function stepAtomsText(view, tr) {
  const t = typeof tr === "function" ? tr : (s) => s;
  if (!view || view.kind !== "none") return "";
  const tmpl = view.kitStp > 0 ? STEP_ATOMS_NONE_LINE : STEP_ATOMS_NONE_LINE_NO_STP;
  return t(tmpl)
    .replace("{parts}", String(view.partCount))
    .replace("{n}", String(view.componentCount))
    .replace("{stp}", String(view.kitStp));
}

/**
 * @param {HTMLElement|null|undefined} host
 * @param {ReturnType<typeof stepAtomsFrom>} view
 * @param {{ document?: Document, tr?: (s: string) => string, pathwayButton?: Function }} [opts]
 * @returns {HTMLElement|null}
 */
export function paintStepAtomsHonestyLine(host, view, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument;
  if (!doc?.createElement) return null;
  const t = typeof opts.tr === "function" ? opts.tr : (s) => s;
  const prev = host.querySelector?.("[data-step-atoms]");
  if (!view || view.kind !== "none") {
    if (prev) prev.remove();
    return null;
  }
  const wrap = prev || doc.createElement("div");
  wrap.dataset.stepAtoms = "none";
  wrap.className = "vcat-hint";
  wrap.style.cssText =
    "margin:6px 0 8px;font-size:var(--lux-fs-xs, 0.8rem);color:#f5c97c;font-weight:600;line-height:1.35";
  wrap.replaceChildren();
  wrap.appendChild(doc.createTextNode(stepAtomsText(view, t)));
  if (typeof opts.pathwayButton === "function") {
    wrap.appendChild(doc.createTextNode(" "));
    wrap.appendChild(
      opts.pathwayButton(t(STEP_ATOMS_NEXT_LABEL), { id: "versions" }, { document: doc }),
    );
  }
  if (!prev) host.appendChild(wrap);
  return wrap;
}

export default {
  STEP_ATOMS_NONE_LINE,
  STEP_ATOMS_NONE_LINE_NO_STP,
  STEP_ATOMS_NEXT_LABEL,
  siblingCsvUrl,
  fetchCsvRows,
  countStepBacked,
  countKitStepFiles,
  stepAtomsFrom,
  stepAtomsText,
  paintStepAtomsHonestyLine,
};
