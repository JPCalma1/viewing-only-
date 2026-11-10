/**
 * Stamp WELL 10 — sentence is the only aria-label; chips stay aria-hidden.
 * import() via tuesday_rail_volume_reader_paint — not on the entry graph.
 */
import {
  VOLUME_ARIA_ATTR,
  VOLUME_ARIA_N_ATTR,
  volumeAriaStamp,
} from "./volume_aria.js";

export const VOLUME_ARIA_CHIPS = "tuesday-volume-chips";

function _hideChips(el) {
  const chips = el?.querySelector(`[data-role='${VOLUME_ARIA_CHIPS}']`);
  if (chips) chips.setAttribute("aria-hidden", "true");
  for (const chip of el?.querySelectorAll("[data-volume-chip]") || []) {
    chip.setAttribute("aria-hidden", "true");
  }
}

/**
 * @param {HTMLElement|null|undefined} el  data-event-volume host
 * @param {HTMLElement|null|undefined} said  tuesday-volume-line
 */
export function stampVolumeAria(el, said) {
  if (!el || !said) return null;
  const line = String(said.textContent || "").trim();
  const prev = said.getAttribute(VOLUME_ARIA_ATTR) || "";
  const stamp = volumeAriaStamp(line, prev);
  el.removeAttribute("aria-label");
  if (!stamp.label) {
    said.removeAttribute("aria-label");
    said.removeAttribute("aria-live");
    said.removeAttribute("aria-atomic");
    _hideChips(el);
    return null;
  }
  said.setAttribute("aria-live", stamp.live);
  said.setAttribute("aria-atomic", "true");
  if (stamp.announce) {
    said.setAttribute("aria-label", stamp.label);
    said.setAttribute(VOLUME_ARIA_ATTR, stamp.label);
    const n = Number(said.getAttribute(VOLUME_ARIA_N_ATTR) || "0") + 1;
    said.setAttribute(VOLUME_ARIA_N_ATTR, String(n));
  }
  _hideChips(el);
  return said;
}

export default { VOLUME_ARIA_CHIPS, stampVolumeAria };
