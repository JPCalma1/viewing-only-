/**
 * Stamp Command catalog Rev B delta + stale Accept.
 * import() via tuesday_rail_volume_paint — not on the entry graph.
 * Never a percent. Never a total. Lab stays lab.
 */

export const VENDOR_DELTA_ATTR = "data-event-volume-vendor-delta";
export const VENDOR_STALE_ATTR = "data-event-volume-vendor-stale";
export const VENDOR_W8_ATTR = "data-event-volume-vendor-w8";
export const VENDOR_LAB_ATTR = "data-event-volume-vendor-delta-lab";
export const VENDOR_PRICE_STANDS_ATTR = "data-event-volume-vendor-price-stands";
export const VENDOR_REMOVED_ATTR = "data-event-volume-vendor-removed";
export const VENDOR_THREE_PARAM_ATTR = "data-event-volume-vendor-three-param";
export const VENDOR_SAME_ETAG_ATTR = "data-event-volume-vendor-same-etag";
export const VENDOR_BIND_REFUSE_ATTR = "data-event-volume-vendor-bind-refuse";

const DROP = [
  VENDOR_DELTA_ATTR,
  VENDOR_STALE_ATTR,
  VENDOR_W8_ATTR,
  VENDOR_LAB_ATTR,
  VENDOR_PRICE_STANDS_ATTR,
  VENDOR_REMOVED_ATTR,
  VENDOR_THREE_PARAM_ATTR,
  VENDOR_SAME_ETAG_ATTR,
  VENDOR_BIND_REFUSE_ATTR,
];

function _clear(el) {
  for (const attr of DROP) el.removeAttribute(attr);
  return el;
}

/**
 * @param {HTMLElement|null|undefined} el
 * @param {object|null|undefined} state
 */
export function stampVolumeVendorDelta(el, state) {
  if (!el) return el;
  const vol =
    state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
      ? state.catch.volumes
      : null;
  const rec = vol && vol.vendor_delta && typeof vol.vendor_delta === "object" ? vol.vendor_delta : {};
  const line = String(rec.line || "").trim();
  const stale = Array.isArray(rec.stale) ? rec.stale : [];
  const staleSay = stale
    .map((row) => String((row && row.sku) || "").trim())
    .filter(Boolean);
  const samePre = vol && vol.vendor_same_etag && typeof vol.vendor_same_etag === "object" ? vol.vendor_same_etag : {};
  const sameSayPre = String(samePre.say || "").trim();
  const bindPre = vol && vol.vendor_library_refuse && typeof vol.vendor_library_refuse === "object" ? vol.vendor_library_refuse : {};
  const bindSayPre = String(bindPre.say || "").trim();
  if (!line && !staleSay.length && !(samePre.moved === false && sameSayPre) && !bindSayPre) {
    return _clear(el);
  }
  if (line && !/%/.test(line)) el.setAttribute(VENDOR_DELTA_ATTR, line);
  else el.removeAttribute(VENDOR_DELTA_ATTR);
  if (staleSay.length) el.setAttribute(VENDOR_STALE_ATTR, staleSay.join(" · "));
  else el.removeAttribute(VENDOR_STALE_ATTR);
  if (rec.w8 && rec.w8.named) el.setAttribute(VENDOR_W8_ATTR, "1");
  else el.removeAttribute(VENDOR_W8_ATTR);
  const stands = String(rec.say || "").trim();
  if (rec.price_is_not_placement && stands && !/%/.test(stands)) {
    el.setAttribute(VENDOR_PRICE_STANDS_ATTR, stands);
  } else el.removeAttribute(VENDOR_PRICE_STANDS_ATTR);
  const removed = vol && vol.vendor_removed && typeof vol.vendor_removed === "object" ? vol.vendor_removed : {};
  const removedSay = String(removed.say || "").trim();
  if (removedSay && !/%/.test(removedSay)) el.setAttribute(VENDOR_REMOVED_ATTR, removedSay);
  else el.removeAttribute(VENDOR_REMOVED_ATTR);
  const three = vol && vol.vendor_three_param && typeof vol.vendor_three_param === "object" ? vol.vendor_three_param : {};
  const threeSay = String(three.say || "").trim();
  if (threeSay && !/%/.test(threeSay)) el.setAttribute(VENDOR_THREE_PARAM_ATTR, threeSay);
  else el.removeAttribute(VENDOR_THREE_PARAM_ATTR);
  const same = vol && vol.vendor_same_etag && typeof vol.vendor_same_etag === "object" ? vol.vendor_same_etag : {};
  const sameSay = String(same.say || "").trim();
  if (same.moved === false && sameSay && !/%/.test(sameSay)) {
    el.setAttribute(VENDOR_SAME_ETAG_ATTR, sameSay);
  } else el.removeAttribute(VENDOR_SAME_ETAG_ATTR);
  const bindRefuse = vol && vol.vendor_library_refuse && typeof vol.vendor_library_refuse === "object" ? vol.vendor_library_refuse : {};
  const bindSay = String(bindRefuse.say || "").trim();
  if (bindSay && !/%/.test(bindSay)) el.setAttribute(VENDOR_BIND_REFUSE_ATTR, bindSay);
  else el.removeAttribute(VENDOR_BIND_REFUSE_ATTR);
  el.setAttribute(VENDOR_LAB_ATTR, "1");
  return el;
}

export default { stampVolumeVendorDelta };
