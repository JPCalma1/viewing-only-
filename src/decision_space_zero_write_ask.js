/**
 * Chat Decision Space zero-write ask — “bakit need Approve pagbukas?”
 *
 * Look-only. Decision Space is a projection of the Open snapshot audit.
 * Camera / a detail / a filename does not insert rows. How-to “how do I
 * approve” stays product help. Mix / “galing ba sa bid” stays circuit.
 */

import { tr } from "./i18n.js";

/**
 * @param {string} q
 * @returns {boolean}
 */
export function matchDecisionZeroWriteAsk(q) {
  const t = String(q || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
  if (!t || t.length > 220) return false;
  if (/^how (?:do i|to)\b/.test(t) || /^paano\b/.test(t)) return false;
  if (/\bgaling ba sa\b/.test(t) || /\bnahahalo\b/.test(t)) return false;
  if (/\bneed\s*approve\b/.test(t) || /\bneedapprove\b/.test(t)) return true;
  if (/\bkailangan\s+(?:i-?)?approve\b/.test(t)) return true;
  if (/\b1000\b/.test(t) && /\b(decision|approv|desisyon|entries|entry)/.test(t)) return true;
  if (/\bgeneral pa din\b/.test(t)) return true;
  if (
    /\b(pagbukas|binuksan|opened|opening|looking at)\b/.test(t) &&
    /\b(detail|headboard|file)\b/.test(t) &&
    /\b(approv|decision|1000|desisyon)/.test(t)
  ) {
    return true;
  }
  if (/\bcamera\b/.test(t) && /\b(approv|decision|desisyon)/.test(t)) return true;
  return false;
}

/**
 * @returns {{ answer: string, buttonLabel: string, pathwayId: string }}
 */
export function buildDecisionZeroWriteReply() {
  return {
    answer: [
      tr("Decision Space is the audit of this Open snapshot — looking at a detail does not add Approves."),
      tr("The viewer does not write it. Fetch stays the bid you already Opened."),
      tr("Approve lives on the catch desk for a bid already in the ledger."),
    ].join(" "),
    buttonLabel: tr("Open Decision Space →"),
    pathwayId: "decision_space",
  };
}

export default { matchDecisionZeroWriteAsk, buildDecisionZeroWriteReply };
