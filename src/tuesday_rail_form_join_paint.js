/**
 * WELL 24 — Open Form pick names basename_admitted (quickXor only).
 * import() from I-01 / paintRailOpen. Not on the entry graph.
 */
export const FORM_JOIN_ATTR = "data-form-join";

export function paintOpenFormJoin(el, step) {
  if (!el || !step) return el;
  const pick = step.form_pick && typeof step.form_pick === "object" ? step.form_pick : {};
  const join = String(pick.join || "").trim();
  if (join && join !== "0") el.setAttribute(FORM_JOIN_ATTR, join);
  else el.removeAttribute(FORM_JOIN_ATTR);
  return el;
}

export default { paintOpenFormJoin };
