/**
 * AI quality check — one click composes a grounded release-readiness audit
 * prompt and hands it to the co-pilot.
 *
 * "Easy UI" by design: the operator presses one button; the prompt carries
 * the session's live posture (gate, reuse ratio, RCD baseline state) so the
 * LLM starts from facts the UI already shows, then asks it to audit the
 * seams a human reviewer would: unreviewed assumptions, undecided proposals,
 * replaced drawings still referenced, PO quantities vs the fabrication
 * order, and deliverables waiting on sign-off. The verdict format (Go /
 * Hold / No-go, most important fix first) keeps the answer actionable.
 *
 * Pure core (`buildQualityCheckPrompt`) + a thin store-reading wrapper.
 */

import { bidLabel, dfmaGate, rcdDescriptor, reuseRatio } from "./state/stores.js";

/**
 * Compose the audit prompt from an explicit posture snapshot. Pure.
 * @param {{ bid?: string, gate?: string|null, reuse?: number|null,
 *           rcd?: { present?: boolean, status?: string, version?: string,
 *                   unreviewedAssumptions?: number }|null }} s
 * @returns {string}
 */
export function buildQualityCheckPrompt(s = {}) {
  const bid = String(s.bid || "").trim();
  const gate = String(s.gate || "").trim() || "unknown";
  const reuse = typeof s.reuse === "number" && Number.isFinite(s.reuse) ? s.reuse.toFixed(2) : "n/a";
  const rcd = s.rcd && typeof s.rcd === "object" ? s.rcd : null;
  let rcdLine = "none ingested";
  if (rcd && rcd.present) {
    const status = String(rcd.status || "draft");
    const version = String(rcd.version || "").trim();
    const open = Number(rcd.unreviewedAssumptions || 0);
    rcdLine = `${status}${version ? ` ${version}` : ""}, ${open} assumption(s) unreviewed`;
  }
  return [
    `Run a release-readiness quality check on this bid${bid ? ` (${bid})` : ""}.`,
    `Current posture: release gate = ${gate}; reuse ratio = ${reuse}; RCD baseline = ${rcdLine}.`,
    "Audit each of these and cite evidence (drawings, BOQ lines, register entries):",
    "1. RCD assumptions still unreviewed, and what they block.",
    "2. Proposals still undecided in governance.",
    "3. STEP-library types whose controlling drawing is replaced or needs review.",
    "4. PO lines whose quantity or vendor disagrees with the fabrication order or vendor catalog.",
    "5. Deliverables awaiting approval, and the release gate's reason if it is not green.",
    "Finish with one verdict — Go / Hold / No-go — and the single most important fix first.",
  ].join("\n");
}

/** Snapshot the live stores and compose the prompt. */
export function qualityCheckPrompt() {
  return buildQualityCheckPrompt({
    bid: bidLabel.get(),
    gate: dfmaGate.get(),
    reuse: reuseRatio.get(),
    rcd: rcdDescriptor.get(),
  });
}
