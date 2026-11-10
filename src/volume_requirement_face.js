/**
 * Volume requirement on the faces people already use.
 * The sentence is the reading. Not a modality. Not compliance.
 */

import { tr } from "./i18n.js";

function text(value) {
  return String(value == null ? "" : value).trim();
}

function honest(value) {
  const raw = text(value);
  if (!raw || raw === "0" || /%/.test(raw) || raw.startsWith("=")) return "";
  return raw;
}

/** Issued or Decide row: the carried sentences, or "". */
export function volumeRequirementFromLine(row) {
  return ["acoustic_from", "fire_from", "partition_from"]
    .map((key) => honest(row?.[key]))
    .filter(Boolean)
    .join(" · ");
}

/** See HUD: each volume requirement, prefixed when the say is the place itself. */
export function volumeRequirementSeeLine(volumes) {
  const nodes = Array.isArray(volumes?.nodes) ? volumes.nodes : [];
  const bits = [];
  for (const node of nodes) {
    const reqs = Array.isArray(node?.requirements) ? node.requirements : [];
    for (const rec of reqs) {
      const say = honest(rec?.say);
      if (!say) continue;
      bits.push(say.startsWith("From ") || say.startsWith("Bounds ") ? say : `From ${say}`);
      const elements = honest(rec?.elements);
      if (elements) bits.push(elements);
    }
  }
  return bits.join(" · ");
}

/** Authored RCD acoustic / fire / partition. A carried sentence replaces that cell. */
export function scheduleRequirementLine(row) {
  const bits = [];
  const acousticFrom = honest(row?.acoustic_from);
  const acoustic = text(row?.acoustic_value);
  const unit = text(row?.acoustic_unit).toUpperCase();
  const acousticKey = text(row?.acoustic_key);
  const source = text(row?.acoustic_source);
  const unread = (value) =>
    !value || value === "0" || /%/.test(value) || value.startsWith("=");
  if (acousticFrom) {
    bits.push(acousticFrom);
  } else if (unread(acoustic) || unit !== "STC") {
    bits.push(tr("Requirement unread — no authored acoustic on this row"));
  } else {
    const src = unread(source) ? "" : ` · ${source}`;
    const key = unread(acousticKey) ? "" : ` — ${acousticKey}`;
    bits.push(
      tr("Requirement STC {value}{key}{source}")
        .replace("{value}", acoustic)
        .replace("{key}", key)
        .replace("{source}", src),
    );
  }
  const fireFrom = honest(row?.fire_from);
  const fire = text(row?.fire_value);
  const fireUnit = text(row?.fire_unit);
  const fireKey = text(row?.fire_key);
  if (fireFrom) {
    bits.push(fireFrom);
  } else if (!unread(fire)) {
    bits.push(
      tr("Fire {value} {unit} — {key}")
        .replace("{value}", fire)
        .replace("{unit}", fireUnit || tr("unread"))
        .replace("{key}", unread(fireKey) ? tr("unread") : fireKey),
    );
  }
  const partitionFrom = honest(row?.partition_from);
  const partition = text(row?.partition_type);
  const partitionKey = text(row?.partition_key);
  if (partitionFrom) {
    bits.push(partitionFrom);
  } else if (!unread(partition)) {
    bits.push(
      tr("Type {type} — {key}")
        .replace("{type}", partition)
        .replace("{key}", unread(partitionKey) ? tr("unread") : partitionKey),
    );
  }
  return bits.join(" · ");
}
