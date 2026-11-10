import { PROCESS_INPUTS_POINTER, PROCESS_UNKNOWN_POINTER, WATCH_PROCESS_LABEL } from "./process_action_pointers.js";

const pointer = (panelId, message, button, action = "") => Object.freeze({ panelId, message, button, action });

const versions = Object.freeze({
  reading: pointer("versions", "Reading the server result. Stay in Versions; Refresh to read again.", "Refresh Versions →", "Refresh"),
  failed: pointer("versions", "The check failed on the server. Next: Request reprocess on the saved-file row in Versions.", "Request reprocess in Versions →", "Request reprocess"),
  unknown: PROCESS_UNKNOWN_POINTER,
  absent: pointer("versions", "No check was found for this wait. Next: Request reprocess on the saved-file row in Versions.", "Request reprocess in Versions →", "Request reprocess"),
  running: pointer("versions", "The check is still running on the server. Wait here; Refresh Versions to read its status. Open this version when it finishes.", WATCH_PROCESS_LABEL, "Wait / Refresh"),
  queued: pointer("versions", "The check is queued. Wait here; Versions shows its queue status and Open when it finishes.", WATCH_PROCESS_LABEL, "Wait / Refresh"),
  finished: pointer("versions", "Check finished. Next: Open this version on the newest row in Versions.", "Open this version in Versions →", "Open this version"),
  held: pointer("manufacturing", "A held ticket needs a human decision. Next: Approve, Hold or Deny on Platform Command.", "Review held ticket on Platform Command →"),
});
const otherSurface = (state) => state === "absent" ? PROCESS_INPUTS_POINTER : pointer(versions[state].panelId, versions[state].message, versions[state].button);
const nonOwner = Object.freeze(Object.fromEntries(Object.keys(versions).map((state) => [state, otherSurface(state)])));

export const PROCESS_NEXT_POINTERS = Object.freeze({
  versions,
  manufacturing: Object.freeze({ ...Object.fromEntries(Object.keys(versions).map((state) => [state, otherSurface(state)])), held: pointer("manufacturing", "Held ticket — Approve, Hold or Deny here.", "Review held ticket →", "Approve / Hold / Deny") }),
  loop_monitor: nonOwner,
  bid_upload: nonOwner,
  files: nonOwner,
});

export function processNextPointer(surface, state) {
  return PROCESS_NEXT_POINTERS[surface]?.[state] || PROCESS_NEXT_POINTERS.versions.unknown;
}
