/**
 * Withdraw doors face — in-door → out-door on one line (MVP_LIFT ship 7).
 *
 * The two-way plane, visible where the fabricator taps: **fed by** the
 * SharePoint library (or local upload) that landed this bid's evidence, and
 * **Returns to** the operator-picked destination — with the Return lane state
 * said (on · off + reason · destination not chosen). Reads the same
 * `/sharepoint-return/status` payload the Return button already uses. Never a
 * write, never an invented door, never a silent flag.
 */

import { tr } from "./i18n.js";
import { fedByBasis, fedByLabel } from "./fleet_read_face.js";
import { fetchReturnLaneStatus } from "./sharepoint_return_ui.js";
import { returnLaneOffLine } from "./sharepoint_return_lane_face.js";
import { fetchRuntimeState, lastRuntimeState } from "./runtime_state_face.js";
import { paintCatchJoinOn } from "./tuesday_rail_catch_join.js";

export const WITHDRAW_DOORS_ATTR = "data-withdraw-doors";
export const WITHDRAW_CATCH_JOIN_ID = "luxon-withdraw-catch-join";

function paintWithdrawCatch(host, state, opts = {}) {
  return paintCatchJoinOn(host, state, {
    id: WITHDRAW_CATCH_JOIN_ID,
    role: "withdraw-catch-join",
    document: opts.document,
  });
}

/**
 * @param {object|null|undefined} dest lane status `dest`
 * @returns {string}
 */
export function returnDestLabel(dest) {
  if (!dest || typeof dest !== "object") return "";
  return String(dest.label || dest.drive_id || "").trim();
}

/**
 * @param {{ enabled?: boolean, reason?: string, dest?: object|null }} lane
 * @returns {string} the out-door sentence — never blank
 */
export function outDoorLabel(lane) {
  const l = lane && typeof lane === "object" ? lane : {};
  const dest = returnDestLabel(l.dest);
  if (!l.enabled) {
    return returnLaneOffLine(l.reason);
  }
  if (!dest) return tr("Return destination not chosen yet");
  return tr("Returns to SharePoint · {dest}").replace("{dest}", dest);
}

/**
 * @param {{ referenced?: object|null, enabled?: boolean, reason?: string, dest?: object|null }} lane
 * @returns {string} one line: in-door → out-door
 */
export function doorsLine(lane) {
  const l = lane && typeof lane === "object" ? lane : {};
  return `${tr("Fed by {door}").replace("{door}", fedByLabel(l.referenced))} → ${outDoorLabel(l)}`;
}

/**
 * Paint (or repaint) the doors strip under the Withdraw status bar.
 * @param {HTMLElement|null} host
 * @param {object|null|undefined} lane
 * @param {{ document?: Document }} [opts]
 */
export function paintWithdrawDoors(host, lane, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  let strip = host.querySelector(`[${WITHDRAW_DOORS_ATTR}]`);
  if (!strip) {
    strip = doc.createElement("div");
    strip.setAttribute(WITHDRAW_DOORS_ATTR, "1");
    strip.className = "ea-section-summary withdraw-doors";
    strip.style.cssText = "font-size:var(--lux-fs-sm, 0.875rem);color:var(--lux-text-muted, #9aa1ad)";
    host.appendChild(strip);
  }
  const l = lane && typeof lane === "object" ? lane : {};
  strip.dataset.inDoor = String(l.referenced?.door || "unknown");
  strip.dataset.outDoor = l.enabled ? (returnDestLabel(l.dest) ? "dest" : "no_dest") : "off";
  strip.textContent = doorsLine(l);
  strip.title = [
    fedByBasis(l.referenced),
    tr("The files stay in this bid. Return copies approved files only."),
  ]
    .filter(Boolean)
    .join(" · ");
  return strip;
}

/**
 * Fetch the lane status for this prefix and paint. Best-effort; a failed read
 * paints the honest "door unknown" + "Return lane off — status unavailable".
 * @param {HTMLElement|null} host
 * @param {{ prefix: string, gatewayFetchJson: (path: string, init?: object) => Promise<any>, document?: Document }} opts
 */
export async function mountWithdrawDoors(host, opts) {
  if (!host) return null;
  const prefix = String(opts?.prefix || "").trim();
  if (!prefix) {
    paintWithdrawCatch(host, lastRuntimeState(), opts);
    return null;
  }
  const lane = await fetchReturnLaneStatus(opts.gatewayFetchJson, { prefix, force: true });
  if (opts.isCurrent && !opts.isCurrent()) return null;
  const strip = paintWithdrawDoors(host, lane, { document: opts.document });
  const fetched = await fetchRuntimeState(prefix, { gatewayJson: opts.gatewayFetchJson });
  if (opts.isCurrent && !opts.isCurrent()) return null;
  paintWithdrawCatch(host, fetched || lastRuntimeState(), opts);
  return strip;
}

export default { doorsLine, outDoorLabel, paintWithdrawDoors, mountWithdrawDoors, returnDestLabel };
