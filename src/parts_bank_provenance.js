/**
 * A banked assembly keeps the conditions that made it valid.
 */

import { tr } from "./i18n.js";
import { installSeamStatusStyles } from "./seam_status_styles.js";

export const PARTS_BANK_PROVENANCE_FIELDS = Object.freeze([
  "envelope",
  "fire_rating",
  "stc",
  "approved_by",
  "as_of_rev",
  "source_bid",
]);

function text(value) {
  return String(value == null ? "" : value).trim();
}

export function partsBankProvenance(assembly) {
  const src = assembly && typeof assembly === "object" ? assembly : {};
  const conditions = src.validation_conditions && typeof src.validation_conditions === "object"
    ? src.validation_conditions
    : src;
  const stamp = {};
  for (const key of PARTS_BANK_PROVENANCE_FIELDS) {
    stamp[key] = text(conditions[key] ?? src[key]);
  }
  return stamp;
}

export function paintPartsBankProvenance(host, assembly, doc = host?.ownerDocument || document) {
  if (!host) return null;
  installSeamStatusStyles(doc);
  const stamp = partsBankProvenance(assembly);
  host.dataset.partsBankProvenance = "1";
  host.dataset.sourceBid = stamp.source_bid;
  host.dataset.asOfRev = stamp.as_of_rev;
  const bits = PARTS_BANK_PROVENANCE_FIELDS.map((key) => `${key} ${stamp[key] || tr("unread")}`);
  const line = doc.createElement("p");
  line.dataset.partsBankProvenanceLine = "1";
  line.textContent = bits.join(" · ");
  host.replaceChildren(line);
  return stamp;
}
