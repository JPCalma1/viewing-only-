/**
 * WELL 3 — clip parts for a sentence over 160. Pure.
 * more stays the mill verb (never translated). Never a % or a sum.
 */
import { VOLUME_MORE, VOLUME_READER_MAX } from "./volume_reader.js";

function _bit(value) {
  return String(value ?? "").trim();
}

/**
 * @param {string} line  full or already-clipped (` · more`) reader sentence
 * @returns {{ full: string, clipped: string, more: boolean }}
 */
export function volumeMoreParts(line) {
  const said = _bit(line);
  const suffix = ` · ${VOLUME_MORE}`;
  if (said.endsWith(suffix)) {
    return { full: said, clipped: said.slice(0, -suffix.length).trimEnd(), more: true };
  }
  if (said.length <= VOLUME_READER_MAX) {
    return { full: said, clipped: said, more: false };
  }
  const keep = VOLUME_READER_MAX - VOLUME_MORE.length - 3;
  const bits = said.split(" · ");
  let clipped = "";
  for (const bit of bits) {
    const next = clipped ? `${clipped} · ${bit}` : bit;
    if (next.length > keep) break;
    clipped = next;
  }
  if (!clipped) clipped = said.slice(0, Math.max(0, keep)).trimEnd();
  return { full: said, clipped, more: true };
}

/**
 * Existing machine chips on the host. Never invents a value.
 * @param {Element|null|undefined} el
 * @returns {Array<{ name: string, value: string }>}
 */
export function volumeChipAttrs(el) {
  if (!el || typeof el.getAttributeNames !== "function") return [];
  const out = [];
  for (const name of el.getAttributeNames()) {
    if (!name.startsWith("data-event-volume-")) continue;
    const value = _bit(el.getAttribute(name));
    if (!value || /%/.test(value)) continue;
    out.push({ name, value });
  }
  return out;
}

export default { volumeMoreParts, volumeChipAttrs };
