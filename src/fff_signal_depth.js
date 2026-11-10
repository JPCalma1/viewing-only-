/**
 * FFF depth as the hygiene signal of OE — one canonical map, one gate.
 *
 * Every waiting signal owes exactly one honest depth (feed · formations ·
 * detail) or derives it from its root cause id. Sealed limits: Decide is a
 * human gate not a depth, quiet is the end state not a depth, and there is
 * no fourth "cross-depth" tag — a row that touches two depths still owes
 * one lane. This map does not rank, click, or paint: yellow What's next
 * stays the only GPS; `fff_signal_hygiene.spec.js` is the gate (same
 * family as the i18n audit / file budget).
 */

import { problemDepthStageForId } from "./fff_depth_stages.js";

/**
 * Waiting signal → FFF depth. `null` = the signal is an echo/carrier whose
 * depth lives on its root cause id (resolve via depthForWaitingSignal), or
 * an end/mute state that owns no depth ("" after resolution).
 */
export const WAITING_SIGNAL_DEPTH = Object.freeze({
  // Feed — ingest / Process / Open / mint types.
  open_bid: "feed",
  process: "feed",
  open_published: "feed",
  needs_process: "feed",
  mint_pending: "feed",
  parts_empty: "feed",
  step_library: "feed",
  // Formations — shape (Pattern / classify / Fix lane).
  formations_ask: "formations",
  pattern_climb: "formations",
  // Detail — clearance (placement / bind / OSM / Approve gate).
  onm_climb: "detail",
  create_draft: "detail",
  ready_for_approve: "detail",
  gate: "detail",
  // Carriers — depth comes from the root cause id they carry.
  sos: null,
  next: null,
  climb_focus: null,
  fff_wip: null,
  platform_command: null,
  objective: null,
  // End / mute states — no depth owed (quiet is Detail engineered, not a tag).
  idle: null,
  quiet: null,
  // Documented ghost (never emitted today) — kept mapped so the gate stays
  // honest if it ever fires again.
  loop_monitor: "formations",
});

/**
 * Resolve the honest depth for a waiting signal.
 * Carriers fall through to the root cause id (board depth map); end states
 * resolve to "" — never "decide", never "quiet", never a fourth tag.
 *
 * @param {string} signal
 * @param {string} [rootCauseId]
 * @returns {"feed"|"formations"|"detail"|""}
 */
export function depthForWaitingSignal(signal, rootCauseId = "") {
  const key = String(signal || "").trim();
  const mapped = WAITING_SIGNAL_DEPTH[key];
  if (mapped === "feed" || mapped === "formations" || mapped === "detail") {
    return mapped;
  }
  const fromRoot = problemDepthStageForId(String(rootCauseId || ""));
  return fromRoot === "feed" || fromRoot === "formations" || fromRoot === "detail"
    ? fromRoot
    : "";
}

export default { WAITING_SIGNAL_DEPTH, depthForWaitingSignal };
