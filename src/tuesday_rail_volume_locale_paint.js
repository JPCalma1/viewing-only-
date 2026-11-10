/**
 * Stamp WELL 4 — mid-walk language switch restamps from the last GET.
 * import() via tuesday_rail_volume_reader_paint — not on the entry graph.
 * Numbers · codes stay. Never a modal.
 */
import { onLocaleChange } from "./i18n.js";
import { lastVolumeLocaleState, rememberVolumeLocaleState } from "./volume_locale.js";

export const VOLUME_LOCALE_ATTR = "data-volume-locale";

function _queue(el, job) {
  const prev = el._volumeLocaleWork;
  el._volumeLocaleWork = Promise.resolve(prev).then(job);
  return el._volumeLocaleWork;
}

/** Last restamp started by a locale switch. */
export function volumeLocaleWork(el) {
  return Promise.resolve(el && el._volumeLocaleWork);
}

/**
 * @param {HTMLElement|null|undefined} el  data-event-volume host
 * @param {object|null|undefined} state
 * @param {{ document?: Document }} [opts]
 */
export function attachVolumeLocale(el, state, opts = {}) {
  rememberVolumeLocaleState(state);
  if (!el || typeof onLocaleChange !== "function") return null;
  if (el.getAttribute(VOLUME_LOCALE_ATTR) === "1") return el;
  el.setAttribute(VOLUME_LOCALE_ATTR, "1");
  const doc = opts.document || el.ownerDocument;
  onLocaleChange(() => {
    _queue(el, async () => {
      const paint = await import("./tuesday_rail_volume_reader_paint.js");
      const next = lastVolumeLocaleState();
      if (!next) return;
      await paint.stampVolumeReader(el, next, { document: doc, fromLocale: true });
    });
  });
  return el;
}

export default { VOLUME_LOCALE_ATTR, attachVolumeLocale };
