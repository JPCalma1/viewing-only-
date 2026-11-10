/**
 * Climb-phase caption + premature-row filter for the Shared problem board.
 * Split from platform_problem_board.js (file-budget).
 *
 * Leftover upload receipts (needsProcess) must not re-lock Process/Open after
 * a real Versions → Open (a field user loop, 2026-08).
 */

import { emptyFabricationInputs } from "./empty_inputs_clearance.js";
import { onmFamilyOwed } from "./day_one_parts_evidence.js";
import { hasFffWipOwed } from "./platform_fff_wip.js";
import { formationsIdentified } from "./formed_formless.js";
import { readClimbFocus } from "./platform_climb_clarity.js";

/**
 * One-line climb phase caption for the Shared problem board header.
 * @param {{
 *   needsProcess?: boolean,
 *   processWaiting?: boolean,
 *   bidOpened?: boolean,
 *   loopContext?: unknown,
 *   partTypes?: number|null,
 *   streams?: object|null,
 *   patternGreen?: boolean,
 *   sosLadder?: object|null,
 *   onmEvidence?: boolean,
 *   needDraft?: boolean,
 *   readyForApprove?: boolean,
 *   mintPending?: boolean,
 *   preSplit?: boolean,
 * }} [input]
 * @returns {string}
 */
export function climbPhaseCaption(input = {}) {
  const opened = Boolean(input.bidOpened);
  const rootId =
    String(input.rootCauseId || "").trim() ||
    String(readClimbFocus()?.rootCauseId || "").trim();
  const emptyParts =
    emptyFabricationInputs(input.loopContext) ||
    (input.partTypes != null && Number(input.partTypes) === 0);
  // processWaiting always tips Process; leftover receipts do not after Open.
  if (Boolean(input.processWaiting) || (Boolean(input.needsProcess) && !opened)) {
    return "Climb phase: Request reprocess / Open first — then STEP types.";
  }
  if (opened && rootId.startsWith("extract:")) {
    return "Climb phase: Request reprocess — extract CSVs are empty (already Open).";
  }
  const promoted = formationsIdentified(input.streams);
  // Pre-split stays Feed (honest defect). Promote does not paper over it.
  if (emptyParts && opened && Boolean(input.preSplit) && !promoted) {
    return "Climb phase: Re-Process this pre-split snapshot in Versions — then mint types.";
  }
  if (emptyParts && opened && Boolean(input.mintPending) && !promoted) {
    return "Climb phase: Wait and refresh — parts are being minted in the background.";
  }
  // Empty types bank without Promote = Feed. With Promote, Formations unlocks
  // (Feed mint can continue) — construction constipation dissolves here.
  if (emptyParts && opened && !promoted) {
    return "Climb phase: Mint types in STEP library — a .stp preview is not part_types.";
  }
  if (emptyParts && !opened && !promoted) {
    return "Climb phase: Request reprocess / Open first — then STEP types.";
  }
  if (hasFffWipOwed(input.streams, { patternGreen: true })) {
    return "Climb phase: Clear FFF WIP on Platform Command.";
  }
  if (!Boolean(input.patternGreen)) {
    return "Climb phase: Finish Pattern in Loop Monitor.";
  }
  if (onmFamilyOwed(input) && !Boolean(input.onmEvidence)) {
    return "Climb phase: ONM bind if a family is owed — then Withdraw.";
  }
  if (Boolean(input.needDraft)) {
    return "Climb phase: Create draft in Withdraw.";
  }
  if (Boolean(input.readyForApprove)) {
    return "Climb phase: Ready for Approve in Withdraw.";
  }
  return "Climb phase: Engineered (as-built) — operations produce. That's the end.";
}

/**
 * Before Process/Open mints STEP parts, Approve / SOS-unknown / FFF Pattern
 * rows are premature echoes of one root cause (no parts yet). Drop them so
 * Versions Process stays the only Do this — operators were stuck on false P0s.
 * @param {object[]} problems
 * @param {{
 *   needsProcess?: boolean,
 *   processWaiting?: boolean,
 *   bidOpened?: boolean,
 *   loopContext?: unknown,
 *   partsBankEmpty?: boolean,
 *   partTypes?: number|null,
 *   streams?: object|null,
 * }} [opts]
 * @returns {object[]}
 */
export function filterPrematureBeforePartsClimb(problems, opts = {}) {
  const rows = Array.isArray(problems) ? problems : [];
  const opened = Boolean(opts.bidOpened);
  const knownEmpty =
    opts.partsBankEmpty === true ||
    (opts.partTypes != null && Number(opts.partTypes) === 0);
  const preParts =
    (Boolean(opts.needsProcess) && !opened) ||
    Boolean(opts.processWaiting) ||
    emptyFabricationInputs(opts.loopContext) ||
    knownEmpty;
  if (!preParts) return rows;
  const promoted = formationsIdentified(opts.streams);
  return rows.filter((p) => {
    const id = String(p?.id || "");
    if (id === "gate:no_go") return false;
    if (id.startsWith("approve:")) return false;
    if (id === "deliverables:awaiting") return false;
    if (id === "sos:parts") return false;
    // Promote unlocked Formations — keep FFF rows so Feed mint cannot constipate Pattern.
    if (id.startsWith("fff:")) return promoted;
    if (id.startsWith("modality:")) return promoted;
    return true;
  });
}
