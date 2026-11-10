/**
 * WELL 25 — Open BOQ source names basename_admitted (quickXor only).
 * import() from I-01. Not on the entry graph.
 */
export const BOQ_JOIN_ATTR = "data-boq-join";

export function paintOpenBoqJoin(el, step) {
  if (!el || !step) return el;
  const join = String(step.boq_join || "").trim();
  if (join && join !== "0") el.setAttribute(BOQ_JOIN_ATTR, join);
  else el.removeAttribute(BOQ_JOIN_ATTR);
  return el;
}

export default { paintOpenBoqJoin };
