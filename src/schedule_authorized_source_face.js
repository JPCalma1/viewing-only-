/**
 * Approved requirement source vs the issued spec file.
 *
 * The rating and the key stayed. The file did not. A missing file is
 * not a difference. 0, %, =, and a SharePoint URL stay unread. Another
 * capitalisation of the same filename is a different stored source.
 * A rating or key that already moved keeps that sentence.
 * Never an automatic re-Approve. Never installed.
 */

import { tr } from "./i18n.js";
import {
  fireHours,
  scheduleAuthorizedFireLine,
  scheduleAuthorizedPartitionLine,
} from "./schedule_pack_fire_face.js";

function text(value) {
  return String(value == null ? "" : value).trim();
}

function sourceToken(value) {
  const raw = text(value);
  if (!raw || raw === "0" || /%/.test(raw) || raw.startsWith("=")) return "";
  if (/^https?:/i.test(raw)) return "";
  return raw;
}

function stcHeld(row) {
  const approved = text(row?.authorized_acoustic_value);
  const current = text(row?.acoustic_value);
  const bad = (value) =>
    !value || value === "0" || /%/.test(value) || value.startsWith("=");
  if (bad(approved) || bad(current)) return false;
  if (text(row?.authorized_acoustic_unit).toUpperCase() !== "STC") return false;
  if (text(row?.acoustic_unit).toUpperCase() !== "STC") return false;
  return (
    approved === current &&
    text(row?.authorized_acoustic_key) === text(row?.acoustic_key)
  );
}

function keyBit(value) {
  const token = sourceToken(value);
  return token ? ` — ${token}` : "";
}

function showDuration(value, unit) {
  const raw = text(value);
  const unitS = text(unit);
  if (!raw) return "";
  if (!unitS || raw.toLowerCase().includes(unitS.toLowerCase())) return raw;
  return `${raw} ${unitS}`.trim();
}

/** Spec file moved. The STC rating and the key stayed. */
export function scheduleAuthorizedStcSourceLine(row) {
  if (!stcHeld(row)) return "";
  const approved = sourceToken(row?.authorized_acoustic_source);
  const current = sourceToken(row?.acoustic_source);
  if (!approved || !current || approved === current) return "";
  return tr(
    "Authorized requirement source {approved} — current issued is {current} — STC {rating}{key} — named human must re-Approve",
  )
    .replace("{approved}", approved)
    .replace("{current}", current)
    .replace("{rating}", text(row?.authorized_acoustic_value))
    .replace("{key}", keyBit(row?.acoustic_key));
}

/** Spec file moved. The fire duration and the key stayed. */
export function scheduleAuthorizedFireSourceLine(row) {
  if (scheduleAuthorizedFireLine(row)) return "";
  const approvedHours = fireHours(row?.authorized_fire_value, row?.authorized_fire_unit);
  const currentHours = fireHours(row?.fire_value, row?.fire_unit);
  if (approvedHours == null || currentHours == null) return "";
  const approved = sourceToken(row?.authorized_fire_source);
  const current = sourceToken(row?.fire_source);
  if (!approved || !current || approved === current) return "";
  return tr(
    "Authorized fire source {approved} — current issued is {current} — {rating}{key} — named human must re-Approve",
  )
    .replace("{approved}", approved)
    .replace("{current}", current)
    .replace("{rating}", showDuration(row?.authorized_fire_value, row?.authorized_fire_unit))
    .replace("{key}", keyBit(row?.fire_key));
}

/** Spec file moved. The partition type and the key stayed. */
export function scheduleAuthorizedPartitionSourceLine(row) {
  if (scheduleAuthorizedPartitionLine(row)) return "";
  const approvedType = text(row?.authorized_partition_type);
  const currentType = text(row?.partition_type);
  const bad = (value) =>
    !value || value === "0" || /%/.test(value) || value.startsWith("=");
  if (bad(approvedType) || bad(currentType)) return "";
  const approved = sourceToken(row?.authorized_partition_source);
  const current = sourceToken(row?.partition_source);
  if (!approved || !current || approved === current) return "";
  return tr(
    "Authorized partition source {approved} — current issued is {current} — {rating}{key} — named human must re-Approve",
  )
    .replace("{approved}", approved)
    .replace("{current}", current)
    .replace("{rating}", approvedType.replace(/\s+/g, " "))
    .replace("{key}", keyBit(row?.partition_key));
}
