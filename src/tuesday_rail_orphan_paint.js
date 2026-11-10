/**
 * WELL 23 — Open names an extract part whose source left the pull.
 * import() from I-01. Not on the entry graph.
 */
export const OPEN_ORPHAN_ATTR = "data-open-extract-orphan";
export const OPEN_ORPHAN_SOURCE_ATTR = "data-open-extract-orphan-source";

export function paintOpenExtractOrphan(el, step) {
  if (!el || !step) return el;
  const rows = Array.isArray(step.extract_parts) ? step.extract_parts : [];
  const orphan = rows.find((row) => row && String(row.orphan || "") === "1");
  const pid = String((orphan && orphan.part_type_id) || "").trim();
  const src = String((orphan && orphan.source) || "").trim();
  if (pid && pid !== "0") el.setAttribute(OPEN_ORPHAN_ATTR, pid);
  else el.removeAttribute(OPEN_ORPHAN_ATTR);
  if (src && src !== "0") el.setAttribute(OPEN_ORPHAN_SOURCE_ATTR, src);
  else el.removeAttribute(OPEN_ORPHAN_SOURCE_ATTR);
  return el;
}

export default { paintOpenExtractOrphan };
