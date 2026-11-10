/**
 * Signal trail — one traceable line per waiting signal / board problem.
 *
 * Field fix: signal descriptions were too opaque for a human to assist —
 * the signal id, root cause id, and FFF depth existed only as CSS data
 * attributes. This leaf composes the existing maps (fff_signal_depth ·
 * fff_depth_stages) into one readable trail, attached to board rows, chip
 * tooltips, and the OE ledger. Pure text: it never ranks, clicks, or paints
 * a second GPS — yellow What's next still owns the click.
 */

import { depthForWaitingSignal } from "./fff_signal_depth.js";
import { problemDepthStageForId } from "./fff_depth_stages.js";

/**
 * Build the trail line for a waiting signal and/or a board root cause id.
 * Empty string when there is nothing traceable — never an invented trail.
 *
 * @param {{ signal?: string, rootId?: string }} [opts]
 * @returns {string}  e.g. "Trace: climb_focus → fff:pattern_gate · depth formations"
 */
export function buildSignalTrail({ signal = "", rootId = "" } = {}) {
  const sig = String(signal || "").trim();
  const root = String(rootId || "").trim();
  if (!sig && !root) return "";
  const depth = sig
    ? depthForWaitingSignal(sig, root)
    : problemDepthStageForId(root);
  const chain = [sig, root && root !== sig ? root : ""].filter(Boolean).join(" → ");
  const parts = [chain];
  if (depth === "feed" || depth === "formations" || depth === "detail") {
    parts.push(`depth ${depth}`);
  }
  return `Trace: ${parts.filter(Boolean).join(" · ")}`;
}

/**
 * Trail for a board problem row (root id only — the board has no signal).
 * @param {string} rootId
 * @returns {string}
 */
export function problemTrailLine(rootId) {
  return buildSignalTrail({ rootId });
}

export default { buildSignalTrail, problemTrailLine };
