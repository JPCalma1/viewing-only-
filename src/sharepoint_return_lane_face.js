/**
 * Return-lane copy — one reading of GET /sharepoint-return/status.reason.
 *
 * Architecture stays sealed. This only names the block the field already
 * hit: grey Return after Approve. Server reason wins; unknown reasons stay
 * verbatim. Never invents SITE_IDS when the lane said ENABLED.
 */

import { tr } from "./i18n.js";

/** Server phrases from `return_lane_usable` — match those, not guesses. */
export function returnLaneOffLine(reason) {
  const r = String(reason || "").trim();
  if (!r) return tr("Return lane off");
  if (/no_bind_grant/i.test(r)) {
    return tr("Return waits — Bind this bid's library first");
  }
  if (/OPENCLAW_SHAREPOINT_SITE_IDS allowlist empty/i.test(r)) {
    return tr("Return waits — IT adds OPENCLAW_SHAREPOINT_SITE_IDS");
  }
  if (/OPENCLAW_SHAREPOINT_RETURN_ENABLED is not set/i.test(r)) {
    return tr("Return waits — IT sets OPENCLAW_SHAREPOINT_RETURN_ENABLED=1");
  }
  if (/SharePoint auth|TENANT\/CLIENT\/SECRET/i.test(r)) {
    return tr("Return waits — SharePoint app credentials missing");
  }
  if (/^status unavailable$/i.test(r)) {
    return tr("Return waits — could not read the lane");
  }
  return tr("Return lane off — {reason}").replace("{reason}", r);
}

function _ended(s) {
  const t = String(s || "").trim();
  if (!t) return t;
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

/**
 * Note under the grey Return button. Approved packs name the next click.
 * @param {{ reason?: string, approved?: boolean }} [opts]
 */
export function returnLaneOffNote(opts = {}) {
  const line = returnLaneOffLine(opts.reason);
  if (opts.approved) {
    return `${tr("Approved. Return is the next click.")} ${_ended(line)} ${tr("Download stays available. The files stay in this bid.")}`;
  }
  return `${_ended(line)} ${tr("This project's library is chosen here after Approve.")}`;
}

export default { returnLaneOffLine, returnLaneOffNote };
