/**
 * WELL 17 — Command names takeoff TF-05 ≠ Formless TF-02.
 * import() from I-01. Not on the entry graph. Never a painted 0.
 */

export const BOQ_MISMATCH_ATTR = "data-event-volume-boq-mismatch";

/**
 * @param {HTMLElement|null|undefined} el
 * @param {{ say?: string }|null|undefined} rec
 */
export function paintBoqMismatch(el, rec) {
  if (!el) return el;
  const line = String((rec && rec.say) || "").trim();
  if (!line || line === "0" || /%/.test(line)) {
    el.removeAttribute(BOQ_MISMATCH_ATTR);
    return el;
  }
  el.setAttribute(BOQ_MISMATCH_ATTR, line);
  return el;
}

export default { paintBoqMismatch };
