/**
 * Runtime-derived STEP / assembly color — Form · Formless · Fix after Pattern green.
 *
 * Before Pattern green: return null (keep maturity / SOS status colors only).
 * Never invent a fourth modality color for OSM.
 */

export const MODALITY_COLORS = Object.freeze({
  form: "#4a90e2",
  formless: "#c9a227",
  fix: "#8fd9a6",
});

export const MODALITY_LABELS = Object.freeze({
  form: "Form",
  formless: "Formless",
  fix: "Fix",
});

/**
 * @param {unknown} raw
 * @returns {"form"|"formless"|"fix"|""}
 */
export function normalizeModality(raw) {
  const s = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
  if (s === "form" || s === "formed") return "form";
  if (s === "formless") return "formless";
  if (s === "fix" || s === "fitting" || s === "fittings") return "fix";
  return "";
}

/**
 * Soft keyword scan when CSVs embed the DFMA lane in section/description.
 * @param {object} row
 * @returns {"form"|"formless"|"fix"|""}
 */
function modalityFromTextBlob(row) {
  const blob = [
    row.section_path,
    row.description,
    row.category,
    row.part_family,
    row.family,
  ]
    .map((x) => String(x || "").toLowerCase())
    .join(" ");
  if (!blob.trim()) return "";
  if (/\bformless\b/.test(blob)) return "formless";
  if (/\bfittings?\b|\bfix(ing|ture)?\b/.test(blob)) return "fix";
  // "form" alone is noisy — require formed/form-object style cues.
  if (/\bformed\b|\bform[\s_-]?object\b|\bform[\s_-]?assembly\b/.test(blob)) {
    return "form";
  }
  return "";
}

/**
 * @param {object|null|undefined} row
 * @returns {"form"|"formless"|"fix"|""}
 */
export function modalityFromRuntimeRow(row) {
  if (!row || typeof row !== "object") return "";
  return (
    normalizeModality(row.modality) ||
    normalizeModality(row.fff) ||
    normalizeModality(row.dfma_modality) ||
    normalizeModality(row.assembly_kind) ||
    modalityFromTextBlob(row) ||
    ""
  );
}

/** Legend line for STEP library / masterlist after Pattern green. */
export const MODALITY_LEGEND =
  "Form · Formless · Fix colors appear after Pattern green (from runtime modality tags — not bid folders).";

/**
 * @param {object|null|undefined} row
 * @param {{ patternGreen?: boolean }} [opts]
 * @returns {{ modality: string, color: string, label: string }|null}
 */
export function modalityColorForRow(row, opts = {}) {
  if (!opts.patternGreen) return null;
  const modality = modalityFromRuntimeRow(row);
  if (!modality) return null;
  const color = MODALITY_COLORS[modality];
  if (!color) return null;
  return { modality, color, label: MODALITY_LABELS[modality] || modality };
}
