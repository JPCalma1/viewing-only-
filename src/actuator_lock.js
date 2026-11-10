/**
 * Plain-language lock reasons for gated actuators (UAT #11 pattern).
 * Never disable a control in silence — return one sentence for tooltip + note.
 */

import { tr } from "./i18n.js";

/**
 * @param {{ hasBid?: boolean, canWrite?: boolean, writeRole?: string }} [state]
 * @returns {string} empty when unlocked
 */
export function actuatorLockReason({ hasBid = true, canWrite = true, writeRole = "operator" } = {}) {
  if (!hasBid) {
    return tr("Open a project and bid first");
  }
  if (!canWrite) {
    return tr(`Read-only — an ${writeRole} role is required`);
  }
  return "";
}
