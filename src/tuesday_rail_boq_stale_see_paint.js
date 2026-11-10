/**
 * WELL 14 — See names KING lines stale while takeoff Rev B waits on the dry.
 * import() from I-01. Not on the entry graph. Never a painted 0.
 */

export const BOQ_STALE_SEE_ATTR = "data-see-volume-stale";

/**
 * @param {HTMLElement|null|undefined} el
 * @param {{ line?: string }|null|undefined} rec
 */
export function paintBoqStaleSee(el, rec) {
  if (!el) return el;
  const line = String((rec && rec.line) || "").trim();
  if (!line || line === "0" || /%/.test(line)) {
    el.removeAttribute(BOQ_STALE_SEE_ATTR);
    return el;
  }
  el.setAttribute(BOQ_STALE_SEE_ATTR, line);
  return el;
}

export default { paintBoqStaleSee };
