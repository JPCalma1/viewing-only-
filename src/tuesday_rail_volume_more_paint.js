/**
 * Stamp WELL 3 more — opens machine chips. Never a wall. Never a modal.
 * import() via tuesday_rail_volume_reader_paint — not on the entry graph.
 * Button is not yellow. One yellow stays L4.
 */
import { VOLUME_MORE } from "./volume_reader.js";
import { volumeChipAttrs, volumeMoreParts } from "./volume_more.js";

export const VOLUME_MORE_ROLE = "tuesday-volume-more";
export const VOLUME_CHIPS_ROLE = "tuesday-volume-chips";

function _chipKey(name) {
  return String(name || "").replace(/^data-event-volume-/, "");
}

function _clearMore(el) {
  el?.querySelector(`[data-role='${VOLUME_MORE_ROLE}']`)?.remove();
  el?.querySelector(`[data-role='${VOLUME_CHIPS_ROLE}']`)?.remove();
}

function _toggleChips(btn, chips) {
  if (!btn || !chips) return;
  const open = chips.hasAttribute("hidden");
  if (open) chips.removeAttribute("hidden");
  else chips.setAttribute("hidden", "");
  chips.setAttribute("aria-hidden", "true");
  btn.setAttribute("aria-expanded", open ? "true" : "false");
}

/**
 * @param {HTMLElement|null|undefined} el  data-event-volume host
 * @param {HTMLElement|null|undefined} said  tuesday-volume-line
 * @param {{ document?: Document, line?: string }} [opts]
 */
export function stampVolumeMore(el, said, opts = {}) {
  const doc = opts.document || el?.ownerDocument;
  if (!el || !said || !doc?.createElement) return null;
  const parts = volumeMoreParts(opts.line != null ? opts.line : said.textContent);
  if (!parts.more || /%/.test(parts.clipped)) {
    _clearMore(el);
    return null;
  }
  if (said.textContent !== parts.clipped) said.textContent = parts.clipped;

  let btn = el.querySelector(`[data-role='${VOLUME_MORE_ROLE}']`);
  if (!btn) {
    btn = doc.createElement("button");
    btn.type = "button";
    btn.setAttribute("data-role", VOLUME_MORE_ROLE);
    said.insertAdjacentElement("afterend", btn);
  }
  btn.textContent = VOLUME_MORE;
  btn.setAttribute("aria-expanded", "false");
  btn.classList.remove("luxon-pathway-btn--next");
  btn.removeAttribute("data-role-next");
  btn.style.pointerEvents = "auto";
  btn.style.position = "relative";
  btn.style.zIndex = "1";

  let chips = el.querySelector(`[data-role='${VOLUME_CHIPS_ROLE}']`);
  if (!chips) {
    chips = doc.createElement("span");
    chips.setAttribute("data-role", VOLUME_CHIPS_ROLE);
    el.appendChild(chips);
  }
  chips.replaceChildren();
  for (const chip of volumeChipAttrs(el)) {
    const bit = doc.createElement("span");
    bit.setAttribute("data-volume-chip", _chipKey(chip.name));
    bit.textContent = chip.value;
    chips.appendChild(bit);
  }
  chips.setAttribute("hidden", "");
  chips.setAttribute("aria-hidden", "true");
  btn.setAttribute("aria-controls", VOLUME_CHIPS_ROLE);
  btn.onclick = () => _toggleChips(btn, chips);
  return btn;
}

export default { VOLUME_MORE_ROLE, VOLUME_CHIPS_ROLE, stampVolumeMore };
