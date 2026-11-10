/**
 * After Tuesday rail refresh, Return pack leftover FFF.
 * import() from refreshTuesdayRail — not on the entry graph.
 */
import { fetchRuntimeState, lastRuntimeState } from "./runtime_state_face.js";
import { attachReturnClock, paintPackVolume } from "./tuesday_rail_return_clock.js";
import { stampReturnLanded } from "./tuesday_rail_return_landed_paint.js";
import { railVolumeHost } from "./tuesday_rail_volume_paint.js";

/**
 * @param {HTMLElement|null|undefined} rail
 * @param {string} prefix
 * @param {object|null|undefined} payload
 * @param {{ document?: Document, state?: object, gatewayJson?: Function }} [opts]
 */
export async function paintRailPack(rail, prefix, payload, opts = {}) {
  const host = railVolumeHost(rail, opts);
  if (!host) return null;
  const place = await import("./tuesday_rail_volume_place.js");
  place.placeVolumeHost(host, rail);
  const doc = opts.document || host.ownerDocument;
  const raw = Array.isArray(payload && payload.steps) ? payload.steps : [];
  const ret = raw.find((s) => s && s.id === "return");
  const cell = (rail && rail.querySelector && rail.querySelector('[data-tuesday-step="return"]'))
    || doc.querySelector('[data-tuesday-step="return"]');
  if (cell && ret) {
    attachReturnClock(cell, ret);
    stampReturnLanded(cell, ret, { document: doc });
  }
  let state = opts.state && typeof opts.state === "object" ? opts.state : null;
  if (!state && String(prefix || "").trim()) {
    state = await fetchRuntimeState(prefix, opts);
  }
  if (!state) state = lastRuntimeState();
  const painted = paintPackVolume(host, state, { document: doc });
  const form = await import("./tuesday_rail_form_paint.js");
  const vol = state && state.catch && state.catch.volumes ? state.catch.volumes : null;
  form.paintVolumeFormQuote(painted, vol, "pack");
  const boq = await import("./tuesday_rail_boq_pack_paint.js");
  boq.paintVolumeBoqPack(painted, vol, "pack");
  const vendor = await import("./tuesday_rail_vendor_pack_paint.js");
  vendor.paintVolumeVendorPack(painted, vol, "pack");
  const cover = await import("./tuesday_rail_volume_pack_cover_paint.js");
  cover.stampVolumePackCover(host, state, { document: doc, before: painted });
  return painted;
}

export default { paintRailPack };
