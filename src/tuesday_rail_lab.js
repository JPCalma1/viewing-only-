/**
 * E10 — remaining I-01 lab inject is named lab-only on the face.
 * Not on the entry graph — I-01 and tests import this leaf.
 */
export function attachLabOnly(el, reason) {
  if (!el) return el;
  const why = String(reason || "").trim();
  if (why) el.setAttribute("data-lab-only", why);
  return el;
}

export default { attachLabOnly };
