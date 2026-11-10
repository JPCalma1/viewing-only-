/**
 * After Tuesday rail refresh, recite leftover FFF from GET catch.volumes.
 * import() from refreshTuesdayRail — not on the entry graph.
 */
import { fetchRuntimeState, lastRuntimeState } from "./runtime_state_face.js";
import { paintRailArrive } from "./tuesday_rail_arrive_paint.js";
import { paintCommandVolume } from "./tuesday_rail_command.js";
import { stampDecideIssue } from "./tuesday_rail_decide_issue.js";
import { stampVolumeIssue } from "./tuesday_rail_issue_paint.js";
import { stampVolumeRooms } from "./tuesday_rail_volume_rooms.js";
import { stampVolumeStepUnread } from "./tuesday_rail_volume_step.js";
import { stampVolumeLaneHint } from "./tuesday_rail_volume_lane.js";

export const RAIL_VOLUME_HOST_ID = "luxon-tuesday-rail-volume";
export const RAIL_VOLUME_ROLE = "tuesday-rail-volume";

/**
 * Host beside the rail — never a child of the step nav (layout).
 * Prefers an existing Command board when I-01 already mounted one.
 * @param {HTMLElement|null|undefined} rail
 * @param {{ document?: Document }} [opts]
 */
export function railVolumeHost(rail, opts = {}) {
  const doc = opts.document || rail?.ownerDocument;
  if (!doc?.createElement) return null;
  const command = doc.querySelector('[data-role="tuesday-command"]');
  let staged = doc.getElementById(RAIL_VOLUME_HOST_ID);
  if (command) {
    if (staged && staged !== command) {
      for (const node of [...staged.querySelectorAll("[data-event-volume], [data-consume-volume], [data-pack-volume]")]) {
        command.appendChild(node);
      }
      staged.remove();
    }
    return command;
  }
  if (!staged) {
    staged = doc.createElement("div");
    staged.id = RAIL_VOLUME_HOST_ID;
    staged.setAttribute("data-role", RAIL_VOLUME_ROLE);
    if (rail && rail.parentElement && !rail.closest('[data-finish-screen-rows]')) rail.insertAdjacentElement("afterend", staged);
    else doc.body.appendChild(staged);
  }
  return staged;
}

/**
 * @param {HTMLElement|null|undefined} rail
 * @param {string} prefix
 * @param {{ document?: Document, state?: object, gatewayJson?: Function }} [opts]
 */
export async function paintRailCommandVolume(rail, prefix, opts = {}) {
  const host = railVolumeHost(rail, opts);
  if (!host) return null;
  const place = await import("./tuesday_rail_volume_place.js");
  place.placeVolumeHost(host, rail);
  paintRailArrive(host, prefix, opts);
  let state = opts.state && typeof opts.state === "object" ? opts.state : null;
  if (!state && String(prefix || "").trim()) {
    state = await fetchRuntimeState(prefix, opts);
  }
  if (!state) state = lastRuntimeState();
  const el = paintCommandVolume(host, state, { document: opts.document || host.ownerDocument });
  stampVolumeRooms(el, state);
  stampVolumeStepUnread(el, state);
  stampVolumeLaneHint(el, state);
  stampVolumeIssue(el, state);
  const boq = await import("./tuesday_rail_boq_gaps_paint.js");
  boq.stampVolumeBoqGaps(el, state);
  const cost = await import("./tuesday_rail_boq_costing_paint.js");
  cost.stampVolumeBoqCosting(el, state);
  const vendor = await import("./tuesday_rail_vendor_wants_paint.js");
  vendor.stampVolumeVendorWants(el, state);
  const vendorDelta = await import("./tuesday_rail_vendor_delta_paint.js");
  vendorDelta.stampVolumeVendorDelta(el, state);
  const vendorCost = await import("./tuesday_rail_vendor_costing_paint.js");
  vendorCost.stampVolumeVendorCosting(el, state);
  const reader = await import("./tuesday_rail_volume_reader_paint.js");
  const doc = opts.document || host.ownerDocument;
  await reader.stampVolumeReader(el, state, {
    document: doc,
    search: opts.search != null ? String(opts.search) : String(doc?.defaultView?.location?.search || ""),
  });
  const explain = await import("./tuesday_rail_volume_explain_paint.js");
  explain.stampVolumeExplain(el, state, { document: opts.document || host.ownerDocument });
  const path = await import("./tuesday_rail_volume_pathway_paint.js");
  path.stampVolumePathway(el, state, { document: opts.document || host.ownerDocument });
  const gps = await import("./tuesday_rail_volume_gps_paint.js");
  gps.stampVolumeGps(host, opts.payload, state, { document: opts.document || host.ownerDocument });
  try {
    const pull = await import("./sharepoint_pull_operation_client.js");
    pull.installPullOperationRestore(doc);
    const dest = String(prefix || "").trim();
    if (dest) {
      const op = await pull.readPullOperation(dest);
      if (op && op.state && op.state !== "none") pull.paintPullFiles(doc, op);
    }
  } catch {
    /* Pull restore reads the bid record; it does not call Graph */
  }
  return stampDecideIssue(el, state);
}

/** Last GET catch.volumes already fetched on this rail refresh. */
export function lastRailVolumeState() {
  return lastRuntimeState();
}

export default { RAIL_VOLUME_HOST_ID, RAIL_VOLUME_ROLE, paintRailCommandVolume, railVolumeHost, lastRailVolumeState };
