/**
 * WELL 22 — Pull catalog source names basename_admitted (quickXor only).
 * import() from refreshTuesdayRail / I-01. Not on the entry graph.
 */
export const CATALOG_JOIN_ATTR = "data-catalog-join";

export function paintPullCatalogJoin(el, step) {
  if (!el || !step) return el;
  const join = String(step.catalog_join || "").trim();
  if (join && join !== "0") el.setAttribute(CATALOG_JOIN_ATTR, join);
  else el.removeAttribute(CATALOG_JOIN_ATTR);
  return el;
}

export default { paintPullCatalogJoin };
