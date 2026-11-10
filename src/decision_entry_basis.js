/**
 * Per-entry Decision Space basis one-liner — what the operator checks before
 * Validate / Reject. Pure; never invents FIT / scores. Prefer real payload
 * fields (file source → rationale → warnings → make/buy·vendor·BOQ → interpreter).
 * Confidence is never a why (field UAT a field user 2026-09-01 · D1 / D6).
 *
 * @see app/docs/FIELD_UAT_2026_09_01.md
 */

import { decisionSourceLine } from "./decision_source_line.js";
export { decisionConfidenceWithBasis } from "./decision_confidence_basis.js";

const EMPTY_BASIS =
  "No interpreter / provenance / rationale on this row yet — run Interpret, or expand for source. Unsure = leave open.";

/**
 * @param {unknown} entry decision entry from the gateway
 * @returns {string} one short basis line (never empty)
 */
export function decisionEntryBasisLine(entry) {
  const e = entry && typeof entry === "object" ? entry : {};
  const p = e.payload && typeof e.payload === "object" ? e.payload : {};
  const parts = [];

  const source = decisionSourceLine(e);
  if (source) parts.push(source);

  const rationale = String(p.rationale || p.proposal_rationale || "").trim();
  if (rationale) {
    parts.push(rationale.length > 140 ? `${rationale.slice(0, 137)}…` : rationale);
  }

  const warnings = Array.isArray(e.blocking_warnings)
    ? e.blocking_warnings.map((w) => String(w || "").trim()).filter(Boolean)
    : [];
  if (warnings.length) {
    const w = warnings.slice(0, 2).join("; ");
    parts.push(`Soft-gate: ${w.length > 100 ? `${w.slice(0, 97)}…` : w}`);
  }

  const mb = String(p.make_or_buy || "").trim();
  const vendor = String(p.recommended_vendor_id || "").trim();
  const boq = String(p.boq_line_id || "").trim();
  const commercial = [];
  if (mb) commercial.push(mb);
  if (vendor) commercial.push(`vendor ${vendor}`);
  if (boq) commercial.push(`BOQ ${boq}`);
  if (commercial.length) parts.push(commercial.join(" · "));

  const gateReason = String((p.gate && p.gate.reason) || "").trim();
  if (gateReason && !rationale) {
    parts.push(gateReason.length > 100 ? `${gateReason.slice(0, 97)}…` : gateReason);
  }

  const interpreter = String(e.interpreter || "").trim();
  const src = String(e.source_status || "").trim();
  const eng = String(e.engineering_status || "").trim();
  const provenanceBits = [];
  if (interpreter) provenanceBits.push(interpreter);
  if (src) provenanceBits.push(src);
  if (eng && eng !== "missing") provenanceBits.push(`eng:${eng}`);
  if (provenanceBits.length) parts.push(provenanceBits.join(" · "));

  if (!parts.length) return EMPTY_BASIS;

  if (!source && !rationale && !warnings.length && commercial.length) {
    return `Helps this bid: ${parts.join(" — ")}`;
  }
  if (!source && !rationale && !warnings.length && !commercial.length) {
    return `Basis: ${parts.join(" — ")}. Expand for full source.`;
  }
  return parts.join(" — ");
}

export const DECISION_ENTRY_BASIS_EMPTY = EMPTY_BASIS;

export default { decisionEntryBasisLine, DECISION_ENTRY_BASIS_EMPTY };
