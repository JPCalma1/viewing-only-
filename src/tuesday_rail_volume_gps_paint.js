/**
 * Stamp the L4 volume GPS yellow on Command.
 * import() via tuesday_rail_volume_paint — not on the entry graph.
 * Exactly one yellow. Names the place and the person.
 */
import { attachEventGps } from "./tuesday_rail_gps.js";

export const VOLUME_GPS_ROLE = "tuesday-gps";

/**
 * @param {HTMLElement|null|undefined} host
 * @param {object|null|undefined} payload Tuesday rail GET (steps required)
 * @param {object|null|undefined} state GET /v1/runtime/state
 * @param {{ document?: Document }} [opts]
 */
export function stampVolumeGps(host, payload, state, opts = {}) {
  const pack = payload && typeof payload === "object" ? payload : null;
  if (!host || !pack || !Array.isArray(pack.steps) || !pack.steps.length) return null;
  const doc = opts.document || host.ownerDocument;
  const search = opts.search != null
    ? String(opts.search)
    : String(doc?.defaultView?.location?.search || pack.search || "");
  return attachEventGps(host, { ...pack, search }, {
    document: doc,
    catch: state && state.catch,
    state,
  });
}

export default { VOLUME_GPS_ROLE, stampVolumeGps };
