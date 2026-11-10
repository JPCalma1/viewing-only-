/**
 * Factory pack fire duration and partition type vs the current issued row.
 *
 * Fire is not a floor. 60 min and 1 hour are the same duration. Partition
 * type is not a floor. The same words in another capitalisation stay quiet.
 * A missing current requirement stays quiet. An empty pack cell stays unread.
 * Never compliance. Never installed.
 */

import { tr } from "./i18n.js";

function text(value) {
  return String(value == null ? "" : value).trim();
}

function unread(value) {
  const raw = text(value);
  return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
}

function show(value, unit, key) {
  let shown = text(value);
  const unitS = text(unit);
  if (unitS) shown = `${shown} ${unitS}`;
  const keyS = text(key);
  return keyS ? `${shown} — ${keyS}` : shown;
}

function keysDiffer(packKey, currentKey) {
  const pack = unread(packKey) ? "" : text(packKey).toUpperCase();
  const current = unread(currentKey) ? "" : text(currentKey).toUpperCase();
  return pack !== current;
}

/** Same duration rules as open_bank_fire_fit._hours. Blank unit is hours. */
export function fireHours(value, unit) {
  const raw = text(value);
  if (unread(raw)) return null;
  const match = raw.match(/^(\d+(?:\.\d+)?)\s*(hour|hours|hr|h|min|mins|minute|minutes)?$/i);
  if (!match) return null;
  const num = Number(match[1]);
  if (!(num > 0)) return null;
  const word = (match[2] || "").toLowerCase();
  const unitL = text(unit).toLowerCase();
  if (word.startsWith("min") || (!word && unitL.startsWith("min"))) return num / 60;
  if (
    word === "hour" ||
    word === "hours" ||
    word === "hr" ||
    word === "h" ||
    unitL === "" ||
    unitL === "hour" ||
    unitL === "hours" ||
    unitL === "hr" ||
    unitL === "h"
  ) {
    return num;
  }
  if (unitL.startsWith("min")) return num / 60;
  return null;
}

function rebuild(kind, pack, current) {
  const line =
    kind === "fire"
      ? tr("Pack fire {pack} — current issued is {current} — named human must rebuild")
      : tr("Pack partition {pack} — current issued is {current} — named human must rebuild");
  return line.replace("{pack}", pack).replace("{current}", current);
}

/** Pack fire vs current issued fire. Missing current stays quiet. */
export function schedulePackFireStaleLine(row, packPrefix, currentPrefix) {
  const packKey = String(packPrefix || "");
  const currentKey = String(currentPrefix || "");
  const currentValue = text(row?.[`${currentKey}fire_value`]);
  if (unread(currentValue)) return "";
  const currentUnit = text(row?.[`${currentKey}fire_unit`]);
  const currentName = text(row?.[`${currentKey}fire_key`]);
  const current = show(currentValue, currentUnit, currentName);
  const packValue = text(row?.[`${packKey}fire_value`]);
  if (unread(packValue)) return rebuild("fire", tr("unread"), current);
  const packUnit = text(row?.[`${packKey}fire_unit`]);
  const packName = text(row?.[`${packKey}fire_key`]);
  const packHours = fireHours(packValue, packUnit);
  const currentHours = fireHours(currentValue, currentUnit);
  const sameDuration =
    packHours != null && currentHours != null && Math.abs(packHours - currentHours) < 1e-9;
  if (sameDuration && !keysDiffer(packName, currentName)) return "";
  if (
    packHours == null &&
    currentHours == null &&
    text(`${packValue} ${packUnit}`).toLowerCase() === text(`${currentValue} ${currentUnit}`).toLowerCase() &&
    !keysDiffer(packName, currentName)
  ) {
    return "";
  }
  return rebuild("fire", show(packValue, packUnit, packName), current);
}

function showDuration(value, unit) {
  const raw = text(value);
  const unitS = text(unit);
  if (!raw) return "";
  if (!unitS || raw.toLowerCase().includes(unitS.toLowerCase())) return raw;
  return `${raw} ${unitS}`.trim();
}

function collapse(value) {
  return text(value).replace(/\s+/g, " ");
}

/** Approved fire vs the issued cell. 60 min and 1 hour stay quiet. */
export function scheduleAuthorizedFireLine(row) {
  const approvedValue = text(row?.authorized_fire_value);
  const currentValue = text(row?.fire_value);
  const approvedHours = fireHours(approvedValue, row?.authorized_fire_unit);
  const currentHours = fireHours(currentValue, row?.fire_unit);
  if (approvedHours == null || currentHours == null) return "";
  const approvedKey = text(row?.authorized_fire_key).toUpperCase();
  const currentKey = text(row?.fire_key).toUpperCase();
  if (Math.abs(approvedHours - currentHours) < 1e-9 && approvedKey === currentKey) return "";
  const keyBit = unread(row?.fire_key) ? "" : ` — ${text(row?.fire_key)}`;
  const src = unread(row?.fire_source) ? "" : ` · ${text(row?.fire_source)}`;
  return tr(
    "Authorized fire {approved} — current issued is {current}{key}{source} — named human must re-Approve",
  )
    .replace("{approved}", showDuration(approvedValue, row?.authorized_fire_unit))
    .replace("{current}", showDuration(currentValue, row?.fire_unit))
    .replace("{key}", keyBit)
    .replace("{source}", src);
}

/** Approved partition type vs the issued cell. Not a floor. */
export function scheduleAuthorizedPartitionLine(row) {
  const approved = text(row?.authorized_partition_type);
  const current = text(row?.partition_type);
  if (unread(approved) || unread(current)) return "";
  const approvedKey = unread(row?.authorized_partition_key)
    ? ""
    : text(row?.authorized_partition_key).toUpperCase();
  const currentKey = unread(row?.partition_key) ? "" : text(row?.partition_key).toUpperCase();
  const keyMove = Boolean(approvedKey && currentKey && approvedKey !== currentKey);
  const typeMove = collapse(approved).toLowerCase() !== collapse(current).toLowerCase();
  if (!keyMove && !typeMove) return "";
  const keyBit = unread(row?.partition_key) ? "" : ` — ${text(row?.partition_key)}`;
  const src = unread(row?.partition_source) ? "" : ` · ${text(row?.partition_source)}`;
  return tr(
    "Authorized partition {approved} — current issued is {current}{key}{source} — named human must re-Approve",
  )
    .replace("{approved}", collapse(approved))
    .replace("{current}", collapse(current))
    .replace("{key}", keyBit)
    .replace("{source}", src);
}

/** Pack partition type vs current issued type. Missing current stays quiet. */
export function schedulePackPartitionStaleLine(row, packPrefix, currentPrefix) {
  const packKey = String(packPrefix || "");
  const currentKey = String(currentPrefix || "");
  const currentType = text(row?.[`${currentKey}partition_type`]);
  if (unread(currentType)) return "";
  const currentName = text(row?.[`${currentKey}partition_key`]);
  const current = show(currentType, "", currentName);
  const packType = text(row?.[`${packKey}partition_type`]);
  if (unread(packType)) return rebuild("partition", tr("unread"), current);
  const packName = text(row?.[`${packKey}partition_key`]);
  const norm = (value) => text(value).toLowerCase().replace(/\s+/g, " ");
  if (norm(packType) === norm(currentType) && !keysDiffer(packName, currentName)) return "";
  return rebuild("partition", show(packType, "", packName), current);
}
