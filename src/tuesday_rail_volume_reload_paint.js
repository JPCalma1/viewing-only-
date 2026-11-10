/**
 * Stamp WELL 15 — reload holds language · place; wipe cache text.
 * import() via tuesday_rail_volume_reader_paint — not on the entry graph.
 */
import { getLocale, loadFilDict, LOCALE_FIL, setLocale } from "./i18n.js";
import {
  clearVolumeReload,
  lastVolumeReload,
  rememberVolumeReload,
  volumeReloadHeld,
  volumeReloadLine,
} from "./volume_reload.js";
import { volumeLinkAsked } from "./volume_link.js";

export const VOLUME_RELOAD_ROLES = Object.freeze([
  "tuesday-volume-line",
  "tuesday-volume-help",
  "tuesday-volume-more",
  "tuesday-volume-chips",
]);

function _wipe(el) {
  if (!el?.querySelector) return;
  for (const role of VOLUME_RELOAD_ROLES) {
    el.querySelector(`[data-role='${role}']`)?.remove();
  }
}

/**
 * @param {HTMLElement|null|undefined} el
 * @param {object|null|undefined} state
 * @param {{ document?: Document, search?: string, storage?: Storage }} [opts]
 */
export async function stampVolumeReload(el, state, opts = {}) {
  const doc = opts.document || el?.ownerDocument;
  let search = opts.search != null
    ? String(opts.search)
    : String(doc?.defaultView?.location?.search || lastVolumeReload().search || "");
  if (!volumeLinkAsked(search)) {
    const last = lastVolumeReload().search;
    if (last && volumeLinkAsked(last)) search = last;
  }
  const storage = opts.storage || doc?.defaultView?.localStorage;
  const held = volumeReloadHeld({ storage, search });
  if (opts.search != null && !volumeLinkAsked(String(opts.search)) && !opts.fromLocale) {
    clearVolumeReload();
    const line = volumeReloadLine(state);
    if (!line) {
      _wipe(el);
      return { locale: held.locale, place: "", search: "", line: "" };
    }
    return { locale: held.locale, place: "", search: "", line };
  }
  rememberVolumeReload(held);
  if (held.locale === LOCALE_FIL) await loadFilDict();
  if (held.locale && getLocale() !== held.locale) setLocale(held.locale);
  const line = volumeReloadLine(state);
  if (!line) {
    _wipe(el);
    return { ...held, line: "" };
  }
  return { ...held, line };
}

export default { VOLUME_RELOAD_ROLES, stampVolumeReload };
