/**
 * Stamp Command advisory costing from GET catch.volumes.boq_costing.
 * import() via tuesday_rail_volume_paint — not on the entry graph.
 * Joined-line unit_rate only. Never a sum. Lab stays lab.
 */

export const BOQ_RATE_ATTR = "data-event-volume-boq-rate";
export const BOQ_SPREAD_ATTR = "data-event-volume-boq-spread";
export const BOQ_LOOKUP_ATTR = "data-event-volume-boq-lookup";
export const BOQ_HONESTY_ATTR = "data-event-volume-boq-honesty";
export const BOQ_COST_LAB_ATTR = "data-event-volume-boq-cost-lab";

const DROP = [BOQ_RATE_ATTR, BOQ_SPREAD_ATTR, BOQ_LOOKUP_ATTR, BOQ_HONESTY_ATTR, BOQ_COST_LAB_ATTR];
const HONEST = ["bid_total", "client_price", "live_market", "odoo_sync", "authoritative_rate"];

function _clear(el) {
  for (const attr of DROP) el.removeAttribute(attr);
  return el;
}

/**
 * @param {HTMLElement|null|undefined} el
 * @param {object|null|undefined} state
 */
export function stampVolumeBoqCosting(el, state) {
  if (!el) return el;
  const vol =
    state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
      ? state.catch.volumes
      : null;
  const rec = vol && vol.boq_costing && typeof vol.boq_costing === "object" ? vol.boq_costing : null;
  if (!rec) return _clear(el);
  const rates = (Array.isArray(rec.lines) ? rec.lines : [])
    .map((row) => String((row && row.unit_rate) || "").trim())
    .filter(Boolean);
  if (rates.length) el.setAttribute(BOQ_RATE_ATTR, rates.join(" · "));
  else el.removeAttribute(BOQ_RATE_ATTR);
  const spread = String(rec.rate_spread_say || "").trim();
  if (spread) el.setAttribute(BOQ_SPREAD_ATTR, spread);
  else el.removeAttribute(BOQ_SPREAD_ATTR);
  const lookup = String(rec.lookup || "").trim();
  if (lookup) el.setAttribute(BOQ_LOOKUP_ATTR, lookup);
  else el.removeAttribute(BOQ_LOOKUP_ATTR);
  const honesty = rec.honesty && typeof rec.honesty === "object" ? rec.honesty : {};
  const bits = HONEST.map((k) => `${k}=${honesty[k] ? "1" : "0"}`);
  el.setAttribute(BOQ_HONESTY_ATTR, bits.join(" · "));
  el.setAttribute(BOQ_COST_LAB_ATTR, "1");
  return el;
}

export default { stampVolumeBoqCosting };
