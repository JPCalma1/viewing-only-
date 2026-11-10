/**
 * Chat Return-lane ask — "bakit hindi clickable ang Return?"
 *
 * Look-only. Reads the same `/sharepoint-return/status` cache Withdraw
 * already fetched. Never invents ENABLED when the lane said SITE_IDS.
 * How-to "how do I return" stays the static help topic.
 */

import { tr } from "./i18n.js";
import { bidContext } from "./state/stores.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { peekReturnLaneStatus } from "./sharepoint_return_ui.js";
import { returnLaneOffNote } from "./sharepoint_return_lane_face.js";

const _RETURNISH = /\breturn(?:s|ed|ing)?\b|\bibalik\b/i;
const _STUCKISH =
  /\b(grey|gray|disabled|not clickable|unclickable|hindi clickable|hindi mag-?click|ayaw mag-?click|naka-?off|off|stuck)\b/i;
const _NEXTISH = /\b(next (?:click|step)|intended next|susunod)\b/i;

/**
 * @param {string} q
 */
export function matchReturnLaneAsk(q) {
  const t = String(q || "").trim();
  if (!t || t.length > 220) return false;
  if (/^how\b|^paano\b/i.test(t) && !_STUCKISH.test(t)) return false;
  if (!_RETURNISH.test(t)) return false;
  if (_STUCKISH.test(t)) return true;
  if (_NEXTISH.test(t)) return true;
  if (/\bwhy\b.{0,40}\breturn\b/i.test(t)) return true;
  if (/\bbakit\b.{0,40}\breturn\b/i.test(t)) return true;
  return false;
}

function _livePrefix() {
  try {
    return selectBidPrefix() || "";
  } catch {
    return "";
  }
}

/**
 * @param {{ prefix?: string, lane?: { enabled?: boolean, reason?: string }|null }} [deps]
 */
export function buildReturnLaneReply(deps = {}) {
  const prefix = deps.prefix !== undefined ? String(deps.prefix || "") : _livePrefix();
  const lane = deps.lane !== undefined ? deps.lane : peekReturnLaneStatus(prefix);
  if (!lane) {
    return {
      answer: [
        tr("Approve is the gate. Return is the next click and never auto-fires."),
        tr("Open Withdraw — the note under Return names which wait (ENABLED · SITE_IDS · credentials)."),
        tr("Download stays available. The files stay in this bid."),
      ].join(" "),
      buttonLabel: tr("Open Withdraw →"),
      pathwayId: "withdraw",
    };
  }
  if (lane.enabled) {
    return {
      answer: [
        tr("Return writes are on."),
        tr("Approve first, then Return copies files to the customer SharePoint."),
        tr("It never auto-fires."),
      ].join(" "),
      buttonLabel: tr("Open Withdraw →"),
      pathwayId: "withdraw",
    };
  }
  return {
    answer: returnLaneOffNote({ reason: lane.reason, approved: true }),
    buttonLabel: tr("Open Withdraw →"),
    pathwayId: "withdraw",
  };
}

export default { matchReturnLaneAsk, buildReturnLaneReply };
