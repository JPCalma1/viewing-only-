/**
 * A dry revision names the move that is still waiting on Approve.
 * Stale is a different sentence, written only from the live μ.
 */

import { tr } from "./i18n.js";

const PENDING_APPROVE = "{mark} {field} {old} → {new} — pending Approve";

/** @type {Array<{ mark?: string, field?: string, old?: string, new?: string }>} */
let rows = [];

function text(value) {
  return String(value == null ? "" : value).trim();
}

/** @param {unknown} next */
export function setPendingApprove(next) {
  rows = Array.isArray(next) ? next : [];
}

/** @param {unknown} entry */
export function pendingApproveLine(entry) {
  const row = entry && typeof entry === "object" ? entry : {};
  const payload = row.payload && typeof row.payload === "object" ? row.payload : {};
  const status = text(payload.review_status || row.review_status).toLowerCase();
  if (status === "stale") return "";
  const mark = text(payload.mark || row.mark);
  const field = text(payload.field || payload.cell || row.field || row.cell);
  if (!mark || !field) return "";
  const hit = rows.find((item) => {
    const sameMark = text(item && item.mark).toLowerCase() === mark.toLowerCase();
    const sameField = text(item && item.field).toLowerCase() === field.toLowerCase();
    return sameMark && sameField;
  });
  if (!hit) return "";
  const oldValue = text(hit.old);
  const newValue = text(hit.new);
  if (!oldValue || !newValue) return "";
  return tr(PENDING_APPROVE)
    .replace("{mark}", mark)
    .replace("{field}", field.toLowerCase())
    .replace("{old}", oldValue)
    .replace("{new}", newValue);
}

export default { setPendingApprove, pendingApproveLine };
