/**
 * Stamp the L2 volume reader sentence on Command.
 * import() via tuesday_rail_volume_paint — not on the entry graph.
 * Machine data-event-volume-* attrs stay. Lab stays lab.
 * WELL 3 more and WELL 10 aria ride import() from this stamp — not main.js.
 * WELL 15 reload holds language · place and refuses cache text.
 */

import {
  beginVolumeReaderStamp,
  isStaleVolumeReaderStamp,
  localeStampAllowed,
} from "./volume_locale.js";

export const VOLUME_READER_ROLE = "tuesday-volume-line";

/**
 * @param {HTMLElement|null|undefined} el  data-event-volume host, or any host
 * @param {object|null|undefined} state
 * @param {{ document?: Document, search?: string, mainSrc?: string, fromLocale?: boolean }} [opts]
 */
export async function stampVolumeReader(el, state, opts = {}) {
  const doc = opts.document || el?.ownerDocument;
  if (!el || !doc?.createElement) return null;
  if (opts.fromLocale) {
    if (!localeStampAllowed(el, state)) return null;
  } else {
    beginVolumeReaderStamp(el, state);
  }
  const reload = await import("./tuesday_rail_volume_reload_paint.js");
  if (opts.fromLocale && isStaleVolumeReaderStamp(el, state)) return null;
  const prepared = await reload.stampVolumeReload(el, state, opts);
  if (opts.fromLocale && isStaleVolumeReaderStamp(el, state)) return null;
  const line = prepared.line;
  if (!line || /%/.test(line)) return null;
  let said = el.querySelector(`[data-role='${VOLUME_READER_ROLE}']`);
  if (!said) {
    said = doc.createElement("span");
    said.setAttribute("data-role", VOLUME_READER_ROLE);
    el.appendChild(said);
  }
  if (opts.fromLocale && isStaleVolumeReaderStamp(el, state)) return null;
  if (said.textContent !== line) said.textContent = line;
  said.setAttribute("data-i18n-skip", "1");
  const more = await import("./tuesday_rail_volume_more_paint.js");
  more.stampVolumeMore(el, said, { document: doc, line });
  const locale = await import("./tuesday_rail_volume_locale_paint.js");
  locale.attachVolumeLocale(el, state, { document: doc });
  const link = await import("./tuesday_rail_volume_link_paint.js");
  link.stampVolumeLink(el, said, state, {
    document: doc,
    search: prepared.search || (opts.search != null ? String(opts.search) : ""),
  });
  const help = await import("./tuesday_rail_volume_help_paint.js");
  help.stampVolumeHelp(el, said, state, { document: doc });
  const aria = await import("./tuesday_rail_volume_aria_paint.js");
  aria.stampVolumeAria(el, said);
  const entry = await import("./tuesday_rail_volume_entry_paint.js");
  entry.stampVolumeEntry(el, opts.mainSrc);
  return said;
}

export default { VOLUME_READER_ROLE, stampVolumeReader };
