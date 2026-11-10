/**
 * After Tuesday rail refresh, honest-empty consume + leftover FFF.
 * import() from refreshTuesdayRail — not on the entry graph.
 */
import { fetchRuntimeState, lastRuntimeState } from "./runtime_state_face.js";
import { paintConsumeVolume, paintTuesdayConsume } from "./tuesday_rail_consume.js";
import { railVolumeHost } from "./tuesday_rail_volume_paint.js";

/**
 * @param {HTMLElement|null|undefined} rail
 * @param {string} prefix
 * @param {object|null|undefined} payload
 * @param {{ document?: Document, state?: object, gatewayJson?: Function }} [opts]
 */
export async function paintRailConsume(rail, prefix, payload, opts = {}) {
  const host = railVolumeHost(rail, opts);
  if (!host) return null;
  const place = await import("./tuesday_rail_volume_place.js");
  place.placeVolumeHost(host, rail);
  const doc = opts.document || host.ownerDocument;
  paintTuesdayConsume(host, payload, { document: doc, prefix });
  let state = opts.state && typeof opts.state === "object" ? opts.state : null;
  if (!state && String(prefix || "").trim()) {
    state = await fetchRuntimeState(prefix, opts);
  }
  if (!state) state = lastRuntimeState();
  const painted = paintConsumeVolume(host, state, { document: doc });
  const form = await import("./tuesday_rail_form_paint.js");
  const vol = state && state.catch && state.catch.volumes ? state.catch.volumes : null;
  form.paintVolumeFormQuote(painted, vol, "consume");
  const boq = await import("./tuesday_rail_boq_pack_paint.js");
  boq.paintVolumeBoqPack(painted, vol, "consume");
  const vendor = await import("./tuesday_rail_vendor_pack_paint.js");
  vendor.paintVolumeVendorPack(painted, vol, "consume");
  return painted;
}

export default { paintRailConsume };
