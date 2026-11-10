/**
 * Withdraw reading: written pack Approve vs current Form join.
 *
 * A pack built before Form ``ds-vol-form`` Approve stays unauthorized
 * while Command recites committed. Never replaces pack cells.
 * Missing current stays current. Never invents shop completion.
 */

import { tr } from "./i18n.js";

function text(value) {
  return String(value == null ? "" : value).trim();
}

function authToken(value) {
  const raw = text(value).toLowerCase();
  if (!raw || raw === "0" || /%/.test(raw) || raw.startsWith("=")) return "";
  return raw;
}

/** Pack vs current Form Approve. Missing current stays current. */
export function schedulePackAuthorizationStaleLine(row) {
  const current = authToken(row?.current_authorized_state);
  if (!current) return "";
  const pack = authToken(row?.authorized_state);
  if (pack === current) return "";
  return tr("Pack authorization {pack} — current issued is {current} — named human must rebuild")
    .replace("{pack}", pack || tr("unread"))
    .replace("{current}", current);
}

function millToken(value) {
  const raw = text(value);
  if (!raw || raw === "0" || /%/.test(raw) || raw.startsWith("=")) return "";
  return raw;
}

/** Pack vs current Process mill id. Missing current stays current. */
export function schedulePackMillStaleLine(row) {
  const current = millToken(row?.current_mill_part_type_id);
  if (!current) return "";
  const pack = millToken(row?.mill_part_type_id) || millToken(row?.authorized_mill_part_type_id);
  if (pack === current) return "";
  return tr("Pack mill {pack} — current issued is {current} — named human must rebuild")
    .replace("{pack}", pack || tr("unread"))
    .replace("{current}", current);
}

export default { schedulePackAuthorizationStaleLine, schedulePackMillStaleLine };
