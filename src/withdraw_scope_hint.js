/**
 * Withdraw create — what each deliverable scope actually ships on
 * Approve → Return to SharePoint. Honest: BOQ CSVs are a chosen pack;
 * costing hints stay advisory and are never a Return file.
 */
import { tr } from "./i18n.js";

export const WITHDRAW_SCOPE_HINTS = Object.freeze({
  fabrication_package:
    "STEP geometry only — not BOQ or costing CSVs. Pick boq_trade for BOQ CSVs. Costing hints stay advisory (not a Return file).",
  factory_transmittal:
    "Factory pack from the transmittal manifest — master STEP, BOM/qty when listed, issued authorization · drawing revision · shop acceptance. Issued pending is not shop executed. Vendor pricing stays Vendor Catalog / POs unless listed here. Not a costing dump.",
  provenance_bundle:
    "Provenance CSVs/JSONL (transformer readiness, run catalog). Not BOQ or costing.",
  boq_trade:
    "BOQ CSVs: boq_lines.csv + scope_matrix.csv (PDF-lane CSVs if present). BOM rides factory_transmittal when listed. Vendor pricing stays Vendor Catalog / POs. Costing hints are advisory — not a Return file.",
  revision_set:
    "Latest manifest, the outputs index when present, and document_control.csv when present. Changed drawings only if document control names a supersede. Not a fabrication STEP pack and not a full BOQ.",
  scene_bundle: "Viewer scene files (.xkt / .glb / .ifc). Not BOQ or costing CSVs.",
  evidence_pack:
    "Board pack: approvals, ledgers, as_built_register.csv (provisional register — not a full BOQ + costing dump). For BOQ CSVs pick boq_trade.",
});

function _namedFiles(entry) {
  if (!entry || !Array.isArray(entry.names)) return [];
  return entry.names.map((n) => String(n || "").trim()).filter(Boolean);
}

/**
 * When revision_set already has basenames, recite those. The static line
 * says "this published revision's files", which a person reads as the drawings.
 * @param {string} [scopeType]
 * @param {{ names?: string[]|null }} [entry]
 */
export function withdrawScopeHint(scopeType, entry) {
  const key = String(scopeType || "").trim();
  const names = _namedFiles(entry);
  if (key === "revision_set" && names.length) {
    return tr("Copies {names}. Not a full BOQ + costing dump.").replace("{names}", names.join(", "));
  }
  const line = WITHDRAW_SCOPE_HINTS[key] || WITHDRAW_SCOPE_HINTS.fabrication_package;
  return tr(line);
}

/** Withdraw signs URLs for the files in this pack. Fabrication is the STEP pack only. */
export function withdrawEffectTitle(scopeType, status) {
  if (String(status || "") !== "approved") {
    return tr("Approve first, then Withdraw for signed URLs.");
  }
  if (String(scopeType || "") === "fabrication_package") {
    return tr("Withdraw mints short-lived signed URLs for fab.");
  }
  return tr("Withdraw mints short-lived signed URLs for the files in this pack.");
}
