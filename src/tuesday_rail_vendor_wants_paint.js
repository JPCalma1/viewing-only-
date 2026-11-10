/**
 * Stamp Command vendor wants from GET catch.volumes.vendor_wants.
 * import() via tuesday_rail_volume_paint — not on the entry graph.
 * Never a percent. Never a fourth F. Lab stays lab.
 */

export const VENDOR_WANTS_ATTR = "data-event-volume-vendor-wants";
export const VENDOR_MOVE_ATTR = "data-event-volume-vendor-move";
export const VENDOR_LAB_ATTR = "data-event-volume-vendor-lab";
export const VENDOR_DRY_YIELD_ATTR = "data-event-volume-vendor-dry-yield";
export const VENDOR_OSM_ATTR = "data-event-volume-vendor-osm";
export const VENDOR_PENDING_ATTR = "data-event-volume-vendor-pending";

const DROP = [
  VENDOR_WANTS_ATTR,
  VENDOR_MOVE_ATTR,
  VENDOR_LAB_ATTR,
  VENDOR_DRY_YIELD_ATTR,
  VENDOR_OSM_ATTR,
  VENDOR_PENDING_ATTR,
];

function _clear(el) {
  for (const attr of DROP) el.removeAttribute(attr);
  return el;
}

/**
 * @param {HTMLElement|null|undefined} el
 * @param {object|null|undefined} state
 */
export function stampVolumeVendorWants(el, state) {
  if (!el) return el;
  const vol =
    state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
      ? state.catch.volumes
      : null;
  const rows = Array.isArray(vol && vol.vendor_wants) ? vol.vendor_wants : [];
  const says = [];
  const seenSay = new Set();
  for (const row of rows) {
    const say = String((row && row.say) || "").trim();
    if (!say || seenSay.has(say) || /%/.test(say)) continue;
    seenSay.add(say);
    says.push(say);
  }
  const moves = [];
  const seenMove = new Set();
  for (const row of rows) {
    const move = String((row && row.first_move) || "").trim();
    if (!move || seenMove.has(move)) continue;
    seenMove.add(move);
    moves.push(move);
  }
  const dry =
    vol && vol.vendor_dry_yield && typeof vol.vendor_dry_yield === "object"
      ? vol.vendor_dry_yield
      : null;
  const drySay = String((dry && dry.say) || "").trim();
  const osm =
    vol && vol.vendor_osm && typeof vol.vendor_osm === "object" ? vol.vendor_osm : null;
  const osmSay = String((osm && osm.say) || "").trim();
  const pending =
    vol && vol.vendor_pending && typeof vol.vendor_pending === "object"
      ? vol.vendor_pending
      : null;
  const pendingSay = String((pending && pending.say) || "").trim();
  if (!says.length && !drySay && !osmSay && !pendingSay) return _clear(el);
  if (says.length) el.setAttribute(VENDOR_WANTS_ATTR, says.join(" · "));
  else el.removeAttribute(VENDOR_WANTS_ATTR);
  if (moves.length) el.setAttribute(VENDOR_MOVE_ATTR, moves.join(" · "));
  else el.removeAttribute(VENDOR_MOVE_ATTR);
  if (drySay) el.setAttribute(VENDOR_DRY_YIELD_ATTR, drySay);
  else el.removeAttribute(VENDOR_DRY_YIELD_ATTR);
  if (osmSay) el.setAttribute(VENDOR_OSM_ATTR, osmSay);
  else el.removeAttribute(VENDOR_OSM_ATTR);
  if (pendingSay) el.setAttribute(VENDOR_PENDING_ATTR, pendingSay);
  else el.removeAttribute(VENDOR_PENDING_ATTR);
  el.setAttribute(VENDOR_LAB_ATTR, "1");
  return el;
}

export default { stampVolumeVendorWants };
