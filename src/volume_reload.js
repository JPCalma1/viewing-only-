/**
 * WELL 15 — reload holds language · place; the sentence is GET, never cache.
 * Pure. Never a % or a sum. Never a tour.
 */
import { LOCALE_EN, LOCALE_FIL, STORAGE_KEY } from "./i18n.js";
import { volumeLinkAsked } from "./volume_link.js";
import { volumeLocaleLine } from "./volume_locale.js";

function _bit(value) {
  return String(value ?? "").trim();
}

/**
 * Language from storage, place from ?place=. Empty when unread.
 * @param {{ storage?: { getItem?: Function }, search?: string }} [opts]
 */
export function volumeReloadHeld(opts = {}) {
  let locale = "";
  try {
    const raw = opts.storage && typeof opts.storage.getItem === "function"
      ? opts.storage.getItem(STORAGE_KEY)
      : "";
    if (raw === LOCALE_FIL || raw === LOCALE_EN) locale = raw;
  } catch {
    locale = "";
  }
  const search = _bit(opts.search);
  const place = volumeLinkAsked(search);
  return { locale, place, search };
}

/**
 * Compose from GET. A cached line is ignored — never recited.
 * @param {object|null|undefined} state
 * @param {string} [_cached]
 * @param {(s: string) => string} [tr_]
 */
export function volumeReloadLine(state, _cached, tr_) {
  void _cached;
  const line = volumeLocaleLine(state, tr_);
  return line && !/%/.test(line) ? line : "";
}

let _held = { locale: "", place: "", search: "" };

export function rememberVolumeReload(held) {
  if (held && held.place && held.search && !/%/.test(held.search)) {
    _held = { locale: held.locale || "", place: held.place, search: held.search };
  }
  return _held;
}

export function lastVolumeReload() {
  return _held;
}

export function clearVolumeReload() {
  _held = { locale: "", place: "", search: "" };
  return _held;
}

export default {
  volumeReloadHeld,
  volumeReloadLine,
  rememberVolumeReload,
  lastVolumeReload,
  clearVolumeReload,
};
