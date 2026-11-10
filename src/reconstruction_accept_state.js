/**
 * Decide row Accept state for a reconstruction revision.
 * The flag stays a flag until this line. The accepted value stays.
 * The new sheet value is named. It is not applied.
 */

import { tr } from "./i18n.js";

function text(value) {
  return String(value == null ? "" : value).trim();
}

/** @param {unknown} entry */
export function reconstructionAcceptState(entry) {
  const row = entry && typeof entry === "object" ? entry : {};
  const payload = row.payload && typeof row.payload === "object" ? row.payload : {};
  const status = text(payload.review_status || row.review_status).toLowerCase();
  if (status !== "stale") return "";
  const say = text(payload.say || row.say);
  if (!say) return tr("Accept stale");
  return tr("Accept stale — {say}").replace("{say}", say);
}

export default { reconstructionAcceptState };
