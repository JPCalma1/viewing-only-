/**
 * Mission-walk receipt drivers — named dirt is driven, never gifted green.
 *
 * public_door lives on Vendor catalog quarantine Accept (not Bid Upload).
 * send_back / download need the SharePoint segment visible, then the
 * named control. Download asserts BID_SUMMARY_OUT_LABEL.
 */

import { BID_SUMMARY_OUT_LABEL } from "./bid_upload_support.js";

export { BID_SUMMARY_OUT_LABEL };

export const PUBLIC_DOOR_ACCEPT_SEL = "[data-quarantine-action='accept']";
export const PUBLIC_DOOR_EMPTY_SEL = "[data-quarantine-empty]";
export const PUBLIC_DOOR_STRIP_SEL = "[data-vendor-quarantine]";
export const WORKSPACE_SHAREPOINT_SEG = '[data-workspace="segment-sharepoint"]';
export const WORKSPACE_PUSH_SEL = '[data-workspace="push"]';
export const WORKSPACE_DOWNLOAD_SEL = '[data-workspace="download"]';

/** Open payload for the walker — SharePoint out-arc needs the segment route. */
export function walkOpenPayload(step) {
  const id = String(step?.surface || "").trim();
  const route = String(step?.route || "").trim();
  return route ? { id, route } : { id };
}

export function receiptDriveSelector(stepId) {
  const id = String(stepId || "");
  if (id === "public_door") return PUBLIC_DOOR_ACCEPT_SEL;
  if (id === "send_back") return WORKSPACE_PUSH_SEL;
  if (id === "download") return WORKSPACE_DOWNLOAD_SEL;
  return "";
}

export function receiptNeedsSharePointReveal(stepId) {
  const id = String(stepId || "");
  return id === "send_back" || id === "download";
}

/** Download receipt: label + status. Never a server receipt. */
export function downloadReceiptObserved({ label, status } = {}) {
  const lab = String(label || "");
  const st = String(status || "");
  return lab.includes("this device only") && /Downloaded .+ — this device only/.test(st);
}

/** Send-back receipt: server write landed. */
export function sendBackReceiptObserved(status) {
  return /Sent .+ to your SharePoint workspace/.test(String(status || ""));
}

/** Public-door receipt: Accept ran and quarantine is clear. Empty-without-Accept is dirt. */
export function publicDoorReceiptObserved({ accepted, empty } = {}) {
  return Boolean(accepted) && Boolean(empty);
}
