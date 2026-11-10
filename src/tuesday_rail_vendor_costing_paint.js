/**
 * Stamp Command vendor costing honesty from GET catch.volumes.vendor_costing.
 * import() via tuesday_rail_volume_paint — not on the entry graph.
 * Authored unit_price per SKU. Never a sum. Lab stays lab.
 */

export const VENDOR_PRICE_ATTR = "data-event-volume-vendor-price";
export const VENDOR_SPREAD_ATTR = "data-event-volume-vendor-spread";
export const VENDOR_LOOKUP_ATTR = "data-event-volume-vendor-lookup";
export const VENDOR_HONESTY_ATTR = "data-event-volume-vendor-honesty";
export const VENDOR_QTY_ATTR = "data-event-volume-vendor-qty-times";
export const VENDOR_COST_LAB_ATTR = "data-event-volume-vendor-cost-lab";

const DROP = [
  VENDOR_PRICE_ATTR,
  VENDOR_SPREAD_ATTR,
  VENDOR_LOOKUP_ATTR,
  VENDOR_HONESTY_ATTR,
  VENDOR_QTY_ATTR,
  VENDOR_COST_LAB_ATTR,
];
const HONEST = ["bid_total", "client_price", "live_market", "odoo_sync", "authoritative_rate"];

function _clear(el) {
  for (const attr of DROP) el.removeAttribute(attr);
  return el;
}

/**
 * @param {HTMLElement|null|undefined} el
 * @param {object|null|undefined} state
 */
export function stampVolumeVendorCosting(el, state) {
  if (!el) return el;
  const vol =
    state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
      ? state.catch.volumes
      : null;
  const rec = vol && vol.vendor_costing && typeof vol.vendor_costing === "object" ? vol.vendor_costing : null;
  if (!rec) return _clear(el);
  const prices = (Array.isArray(rec.lines) ? rec.lines : [])
    .map((row) => String((row && row.unit_price) || "").trim())
    .filter(Boolean);
  if (prices.length) el.setAttribute(VENDOR_PRICE_ATTR, prices.join(" · "));
  else el.removeAttribute(VENDOR_PRICE_ATTR);
  const spread = String(rec.rate_spread_say || "").trim();
  if (spread) el.setAttribute(VENDOR_SPREAD_ATTR, spread);
  else el.removeAttribute(VENDOR_SPREAD_ATTR);
  const lookup = String(rec.lookup || "").trim();
  if (lookup) el.setAttribute(VENDOR_LOOKUP_ATTR, lookup);
  else el.removeAttribute(VENDOR_LOOKUP_ATTR);
  const honesty = rec.honesty && typeof rec.honesty === "object" ? rec.honesty : {};
  el.setAttribute(VENDOR_HONESTY_ATTR, HONEST.map((k) => `${k}=${honesty[k] ? "1" : "0"}`).join(" · "));
  const qtySay = String(rec.say || "").trim();
  if (qtySay && !/%/.test(qtySay)) el.setAttribute(VENDOR_QTY_ATTR, qtySay);
  else el.removeAttribute(VENDOR_QTY_ATTR);
  el.setAttribute(VENDOR_COST_LAB_ATTR, "1");
  return el;
}

export default { stampVolumeVendorCosting };
