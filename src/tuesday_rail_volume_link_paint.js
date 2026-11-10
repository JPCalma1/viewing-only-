/**
 * Stamp WELL 13 — ?place= hides Arrival; a miss says no such room.
 * import() via tuesday_rail_volume_reader_paint — not on the entry graph.
 */
import {
  VOLUME_LINK_ATTR,
  VOLUME_LINK_MISS_ATTR,
  rememberVolumeLink,
  volumeLinkMissLine,
} from "./volume_link.js";

/**
 * @param {HTMLElement|null|undefined} el
 * @param {HTMLElement|null|undefined} said
 * @param {object|null|undefined} state
 * @param {{ document?: Document, search?: string }} [opts]
 */
export function stampVolumeLink(el, said, state, opts = {}) {
  const doc = opts.document || el?.ownerDocument;
  if (!el || !said || !doc) return null;
  const search = opts.search != null
    ? String(opts.search)
    : String(doc.defaultView?.location?.search || "");
  const link = rememberVolumeLink(search, state);
  const arrive = doc.querySelector("[data-role='tuesday-arrive-line']")?.parentElement;
  if (!link.asked) {
    arrive?.removeAttribute("hidden");
    el.removeAttribute(VOLUME_LINK_ATTR);
    el.removeAttribute(VOLUME_LINK_MISS_ATTR);
    return null;
  }
  arrive?.setAttribute("hidden", "");
  el.setAttribute(VOLUME_LINK_ATTR, link.asked);
  el.setAttribute(VOLUME_LINK_MISS_ATTR, link.miss ? "1" : "0");
  if (link.miss) {
    const miss = volumeLinkMissLine(link.asked);
    if (miss && said.textContent !== miss) said.textContent = miss;
  }
  return said;
}

export default { stampVolumeLink };
