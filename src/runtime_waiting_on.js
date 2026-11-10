/**
 * runtime_waiting_on.js — pure "what is the loop waiting on?" projection.
 *
 * Autocomplete runtime: always one suggested completion for the live session.
 * Never invents gates — ranks already-live signals:
 *   1. nextActionPlan.top (live planner)
 *   2. SOS ladder fail/warn (first actionable rung) — blocks false "clean"
 *   3. objective.topDeltas[0] (fused score driver)
 *   4. release gate fail/warn
 *   5. idle ("no ranked blocker")
 *   0. quiet — cold session (no bid / no live posture); hide chrome
 *
 * Pathway payloads reuse existing panel ids so empty/waiting states stay
 * dead-end-free (pathwayButton / request:open_panel).
 */
import { topDirectionLabel } from "./runtime_objective_widget.js";
import { sosClimbProgress } from "./sos_climb.js";
import {
  pathwayLabelForPanelId,
  plainSosTitle,
} from "./runtime_plain_labels.js";
import {
  plainSosWaitingDetail,
  plainSosWaitingFace,
} from "./sos_comprehension.js";
import { snapshotRefSuffix } from "./snapshot_ref.js";
import { contextualRouteForAction } from "./contextual_nav_routes.js";
import { readyForApproveSignal } from "./ready_for_approve_signal.js";
import { READY_FOR_APPROVE_FACE } from "./sos_doctrine.js";
import {
  hasDayOneLoopMonitorEvidence,
  hasDayOneOnmEvidence,
  hasDayOnePartsEvidence,
  hasDayOnePlatformEvidence,
  onmFamilyOwed,
  readStepLibraryVisited,
} from "./day_one_parts_evidence.js";
import { isSosPatternGreen } from "./sos_doctrine.js";
import { fffWipWaitingTip, hasFffWipOwed, readFffWipStreams } from "./platform_fff_wip.js";
import { waitingFromClimbFocus } from "./platform_climb_clarity.js";
import { formationsLaneWaiting } from "./resolution_seek.js";
import { QUIET_YELLOW_LABEL, typesBankCleared } from "./stage_yellow.js";
import { formationsIdentified } from "./formed_formless.js";
import { resolveFffDepthSignals } from "./fff_depth_stages.js";
import { isPreSplitOwnerGltf } from "./primary_gltf_open.js";
import {
  isOwnerGltfMintPending,
  mintPendingLine,
  MINT_PENDING_CHIP_LABEL,
} from "./owner_step_mint_pending.js";
import { getOpenManifest } from "./open_manifest_bridge.js";
import { waitingSliceForOpen } from "./snapshot_evidence.js";
import { COLD_GPS_LINE } from "./product_chrome.js";
import { REQUEST_REPROCESS_LABEL, receiptsNeedReprocessDetail } from "./process_vocabulary.js";
import { bidIsOpened } from "./open_stamps.js";
import { snapshotAlreadyOpen } from "./snapshot_already_open.js";
import {
  climbHoldsAtBoqEnding,
  partsRungRegressed,
} from "./climb_rank_monotonic.js";

export { bidIsOpened };

/** @typedef {{ id: string, [k: string]: unknown }} PathwayPayload */

/**
 * Soft climb owns Suggested next until fabrication + Approve corridor clear.
 * Planner nextTop (reuse / STEP library) resumes only as second gear.
 * @param {{
 *   needsProcess?: boolean,
 *   processWaiting?: boolean,
 *   hasOpenable?: boolean,
 *   bidContext?: object|null,
 *   partTypes?: number|null,
 *   reuseRatio?: number|null,
 *   streams?: object|null,
 *   sosLadder?: object|null,
 *   deliverablesAwaiting?: number|null,
 *   gate?: unknown,
 *   compoundStepStatus?: string,
 *   onmCleared?: boolean,
 * }} [input]
 * @returns {boolean}
 */
export function plannerLockedBySoftClimb(input = {}) {
  if (Boolean(input.processWaiting)) return true;
  // Leftover upload receipts must not lock after Open (a field user 2026-08-12):
  // Versions still lists _bid_manifest.jsonl, so needsProcess stays true forever
  // unless we require !opened.
  if (Boolean(input.needsProcess) && !snapshotAlreadyOpen(input.bidContext)) return true;
  if (Boolean(input.hasOpenable) && !snapshotAlreadyOpen(input.bidContext)) return true;
  if (snapshotAlreadyOpen(input.bidContext)) {
    if (
      !hasDayOnePartsEvidence({
        reuseRatio: input.reuseRatio,
        partTypes: input.partTypes,
        bidContext: input.bidContext,
        sosLadder: input.sosLadder,
      })
    ) {
      return true;
    }
    const cached = readFffWipStreams();
    const fffStreams =
      input.streams !== undefined ? input.streams : cached.streams;
    const patternGreen = isSosPatternGreen(input.sosLadder);
    if (hasFffWipOwed(fffStreams, { patternGreen })) return true;
    if (!patternGreen) return true;
    if (
      onmFamilyOwed(input) &&
      !hasDayOneOnmEvidence({
        sosLadder: input.sosLadder,
        compoundStepStatus: input.compoundStepStatus,
        onmCleared: input.onmCleared,
        bidContext: input.bidContext,
      })
    ) {
      return true;
    }
    const approve = readyForApproveSignal({
      hasOpenable: true,
      processWaiting: Boolean(input.processWaiting),
      deliverablesAwaiting: input.deliverablesAwaiting,
      gate: input.gate,
    });
    if (approve.needDraft || approve.ready) return true;
  }
  return false;
}

/**
 * True while Pattern → family-if-owed → Create draft / Ready still owns Do this.
 * Used to demote Optimization second-gear faces mid-corridor.
 * @param {object} [input]
 * @returns {boolean}
 */
export function approveCorridorOwed(input = {}) {
  if (!snapshotAlreadyOpen(input.bidContext) && !Boolean(input.hasOpenable)) {
    return false;
  }
  if (
    !hasDayOnePartsEvidence({
      reuseRatio: input.reuseRatio,
      partTypes: input.partTypes,
      bidContext: input.bidContext,
      sosLadder: input.sosLadder,
    })
  ) {
    return false;
  }
  const patternGreen = isSosPatternGreen(input.sosLadder);
  if (!patternGreen) return true;
  if (
    onmFamilyOwed(input) &&
    !hasDayOneOnmEvidence({
      sosLadder: input.sosLadder,
      compoundStepStatus: input.compoundStepStatus,
      onmCleared: input.onmCleared,
      bidContext: input.bidContext,
    })
  ) {
    return true;
  }
  const approve = readyForApproveSignal({
    hasOpenable: Boolean(input.hasOpenable) || snapshotAlreadyOpen(input.bidContext),
    processWaiting: Boolean(input.processWaiting),
    deliverablesAwaiting: input.deliverablesAwaiting,
    gate: input.gate,
  });
  return Boolean(approve.needDraft || approve.ready);
}

/**
 * One glance line: Next + title (+ pathway when known).
 * @param {string} title
 * @param {PathwayPayload|null} pathway
 * @param {{ sos?: boolean }} [opts]
 */
function nextShortLine(title, pathway, opts = {}) {
  const head = opts.sos ? `Next (SOS): ${plainSosTitle(title)}` : `Next: ${title}`;
  const pathLabel = pathway?.id ? pathwayLabelForPanelId(pathway.id) : "";
  if (!pathLabel) return head;
  // Avoid "Open X → — Open X →" when the title already names the panel.
  if (head.toLowerCase().includes(pathLabel.replace(/\s*→\s*$/, "").toLowerCase())) {
    return head;
  }
  return `${head} — ${pathLabel}`;
}

/**
 * A kernel snapshot is live evidence only when it carries something real — a
 * project/bid, a gate the run or manifest actually stated, a lane with a
 * status, or an SOS ladder. A cold-session snapshot (defaults only) is not a
 * session (UX_UPGRADE_WALK_2026_09_07 P1a).
 * @param {object|null|undefined} dfma
 * @returns {boolean}
 */
export function dfmaCarriesEvidence(dfma) {
  if (!dfma || typeof dfma !== "object") return false;
  if (String(dfma.project || "").trim() || String(dfma.bid || "").trim()) return true;
  const rg = dfma.releaseGate || {};
  if (rg.status && rg.status !== "unknown") return true;
  if (rg.humanOverrideRequired) return true;
  if (dfma.sosLadder && typeof dfma.sosLadder === "object") return true;
  const lanes = dfma.lanes && typeof dfma.lanes === "object" ? dfma.lanes : {};
  for (const lane of Object.values(lanes)) {
    if (lane && lane.status && lane.status !== "unknown") return true;
  }
  return false;
}

/**
 * True when the harness has something to steer (bid, gate, reuse, or objective).
 * Cold entry: one yellow GPS to Versions — not a quiet void behind Welcome.
 * @param {object} [input]
 * @returns {boolean}
 */
export function sessionIsLive({
  bidContext = null,
  gate = null,
  reuseRatio = null,
  objective = null,
  dfma = null,
  hasOpenable = false,
  processWaiting = false,
  needsProcess = false,
} = {}) {
  if (dfmaCarriesEvidence(dfma)) return true;
  if (hasOpenable || processWaiting || needsProcess) return true;
  // Versions dropdown selection alone is NOT live (a field user 2026-08-01 recording):
  // header said "No bid loaded" while Next screamed Governance. Require Open.
  if (snapshotAlreadyOpen(bidContext)) return true;
  const g = String(gate || "").trim();
  // "unknown" is the cold default, not a reading (no evidence, no gate).
  if (g && g !== "—" && g !== "-" && g.toLowerCase() !== "null" && g.toLowerCase() !== "unknown") return true;
  if (reuseRatio != null && Number.isFinite(Number(reuseRatio))) return true;
  const score = objective && Number(objective.scorePercent);
  if (Number.isFinite(score)) return true;
  if (objective && Array.isArray(objective.topDeltas) && objective.topDeltas.length) return true;
  return false;
}

/**
 * Map a planner command / stage to a drawer pathway. Fail-open to Bid Review.
 * @param {{ command?: string|null, stage?: string|null }} [action]
 * @returns {PathwayPayload}
 */
export function pathwayForNextAction(action) {
  return { id: contextualRouteForAction(action).panelId };
}

/** True when the live Next action is an SOS ladder signal. */
export function isSosNextAction(action) {
  const title = String(action?.title || "").trim();
  const id = String(action?.id || "").trim();
  if (/^gate:sos:/i.test(id)) return true;
  return /\bSOS\b/i.test(title);
}

/**
 * SOS ladder → waiting projection (blocks false "Loop clean" / "Ready to issue").
 * @param {object|null|undefined} sosLadder
 * @returns {{
 *   state: "waiting",
 *   label: string,
 *   detail: string,
 *   pathway: PathwayPayload,
 *   shortLine: string,
 *   signal: "sos",
 * }|null}
 */
export function waitingFromSosLadder(sosLadder, bidContext = null) {
  if (!sosLadder || typeof sosLadder !== "object") return null;
  const climb = sosClimbProgress(sosLadder, {
    bidOpened: snapshotAlreadyOpen(bidContext),
  });
  if (!climb.blocked) return null;
  // Hardened fallback: blocked ladder without a rung stays upstream (Loop Monitor).
  const path = climb.pathway || {
    id: "loop_monitor",
    label: pathwayLabelForPanelId("loop_monitor"),
  };
  const notes = String(
    (climb.current && sosLadder.rungs?.[climb.current.id]?.notes) ||
      sosLadder.notes ||
      "",
  ).trim();
  const snap = snapshotRefSuffix(bidContext);
  // Comprehension: action-first face (rung + pathway), not climb jargon echo.
  const face = plainSosWaitingFace(climb);
  return {
    state: "waiting",
    label: face || climb.suggestedTitle || climb.climbLine,
    detail: `${plainSosWaitingDetail(climb, notes)}${snap}`,
    pathway: path,
    shortLine: `${face || nextShortLine(climb.climbLine, path, { sos: true })}${snap}`,
    signal: "sos",
    climb,
  };
}

/**
 * Pure view model for waiting-on chrome.
 * @param {object} [input]
 * @param {string|null} [input.gate]  release-gate status
 * @param {object|null} [input.nextTop]  nextActionPlan.top
 * @param {object|null} [input.objective]  runtime_objective_json
 * @param {string|null} [input.roleHint]  unused reserved for role-aware copy
 * @param {boolean} [input.hasSession]  when false, chrome stays quiet (cold entry)
 * @param {object|null} [input.bidContext]
 * @param {number|null} [input.reuseRatio]
 * @param {object|null} [input.sosLadder]  dfma.sosLadder — arbitration safety net
 * @param {boolean} [input.processWaiting]  Versions Process poll active
 * @param {boolean} [input.needsProcess]  receipts only — no openable snapshot yet
 * @param {boolean} [input.hasOpenable]  Versions lists a published openable snapshot
 * @param {number|null} [input.partTypes]  parts_bank.part_types when known
 * @param {boolean} [input.stepLibraryVisited]  override session STEP visit mark
 * @param {boolean} [input.platformCommandVisited]  override session PC visit mark
 * @param {boolean} [input.loopMonitorVisited]  override session Loop Monitor visit mark
 * @param {boolean} [input.onmVisited]  override session ONM visit mark
 * @param {object|null} [input.streams]  Form·Formless·Fix streams (optional; cache fallback)
 * @returns {{
 *   state: "quiet"|"idle"|"waiting",
 *   label: string,
 *   detail: string,
 *   pathway: PathwayPayload|null,
 *   shortLine: string,
   *   signal?: "sos"|"next"|"objective"|"gate"|"idle"|"quiet"|"process"|"needs_process"|"open_published"|"step_library"|"parts_empty"|"mint_pending"|"loop_monitor"|"platform_command"|"pattern_climb"|"onm_climb"|"fff_wip"|"climb_focus"|"formations_ask"|"create_draft"|"ready_for_approve"|"open_bid",
 * }}
 */
export function waitingOnViewModel({
  gate = null,
  nextTop = null,
  objective = null,
  roleHint = null,
  hasSession = undefined,
  bidContext = null,
  reuseRatio = null,
  sosLadder = null,
  processWaiting = false,
  needsProcess = false,
  hasOpenable = false,
  deliverablesAwaiting = 0,
  partTypes = null,
  stepLibraryVisited = undefined,
  platformCommandVisited = undefined,
  loopMonitorVisited = undefined,
  onmVisited = undefined,
  streams = undefined,
  compoundStepStatus = undefined,
  onmCleared = undefined,
  boqLinesPresent = undefined,
} = {}) {
  void roleHint;
  void onmVisited; // Menu soft only — not waiting graduation
  const openedNow = snapshotAlreadyOpen(bidContext);
  const live =
    (hasSession === undefined
      ? sessionIsLive({
          bidContext,
          gate,
          reuseRatio,
          objective,
          hasOpenable,
          processWaiting,
          needsProcess,
        })
      : Boolean(hasSession)) || openedNow;
  if (!live) {
    const pathway = { id: "versions" };
    return {
      state: "waiting",
      label: COLD_GPS_LINE,
      detail: "Versions lists published bids. Open one to load the model and fill these panels.",
      pathway,
      shortLine: nextShortLine(COLD_GPS_LINE, pathway),
      signal: "open_bid",
    };
  }
  const snap = snapshotRefSuffix(bidContext);
  const opened = openedNow;
  // Absolute: Process publish wait stays visible even if Versions is closed.
  if (processWaiting) {
    const pathway = { id: "versions" };
    return {
      state: "waiting",
      label: "Waiting on Process",
      detail: `Process is publishing an openable snapshot${snap}. Open Versions — list refreshes automatically.`,
      pathway,
      shortLine: `${nextShortLine("Waiting on Process", pathway)}${snap}`,
      signal: "process",
    };
  }
  // Absolute (a field user): openable ready → Open before Understand.
  // Beats leftover upload receipts so Open is not drowned by needsProcess.
  if (hasOpenable && !opened) {
    const pathway = { id: "versions" };
    return {
      state: "waiting",
      label: "Open published bid",
      detail:
        `Ready to Open — Process finished. Open the new snapshot in Versions. STEP library fills after Open when this snapshot has STEP.${snap}`,
      pathway,
      shortLine: `${nextShortLine("Open published bid", pathway)}${snap}`,
      signal: "open_published",
    };
  }
  // Absolute: receipts-only before first Open — Request reprocess first.
  // After Open, leftover _bid_manifest.jsonl rows must NOT forever tip Process
  // (a field user 2026-08-12 — screenshot stuck on Process after Open).
  if (needsProcess && !opened) {
    const pathway = { id: "versions" };
    return {
      state: "waiting",
      label: REQUEST_REPROCESS_LABEL,
      detail: receiptsNeedReprocessDetail(snap),
      pathway,
      shortLine: `${nextShortLine(REQUEST_REPROCESS_LABEL, pathway)}${snap}`,
      signal: "needs_process",
    };
  }
  const top = nextTop && typeof nextTop === "object" ? nextTop : null;
  const lockPlanner = plannerLockedBySoftClimb({
    needsProcess,
    processWaiting,
    hasOpenable,
    bidContext,
    partTypes,
    reuseRatio,
    streams,
    sosLadder,
    deliverablesAwaiting,
    gate,
    compoundStepStatus,
    onmCleared,
  });
  if (!lockPlanner && top && String(top.title || "").trim()) {
    const title = String(top.title).trim();
    const detail = String(top.detail || "").trim();
    const sos = isSosNextAction(top);
    const pathway = pathwayForNextAction(top);
    const pathHint = pathwayLabelForPanelId(pathway.id);
    return {
      state: "waiting",
      label: title,
      detail:
        detail ||
        (sos
          ? `Suggested next (SOS): clear this rung. ${pathHint}${snap}`
          : `Suggested next: clear this blocker to move the live loop. ${pathHint}${snap}`),
      pathway,
      shortLine: `${nextShortLine(title, pathway, { sos })}${sos ? snap : ""}`,
      signal: sos ? "sos" : "next",
    };
  }

  // After Open, empty parts-bank owns GPS unless Promote already unlocked Formations.
  // Downstream-complete (ONM + RCD²) must not restart STEP library.
  const holdsAtBoq = climbHoldsAtBoqEnding({
    sos: sosLadder,
    partTypes,
    boqLinesPresent,
  });
  if (opened) {
    const partsHere = typesBankCleared(partTypes);
    const cachedEarly = readFffWipStreams();
    const fffStreamsEarly =
      streams !== undefined ? streams : cachedEarly.streams;
    const promoted = formationsIdentified(fffStreamsEarly);
    const partsRegressed = partsRungRegressed(sosLadder, partTypes);
    if (!partsHere && (partsRegressed || (!holdsAtBoq && !promoted))) {
      let mintPendingEarly = false;
      try {
        mintPendingEarly = isOwnerGltfMintPending(getOpenManifest());
      } catch {
        mintPendingEarly = false;
      }
      if (mintPendingEarly) {
        const pathway = { id: "components" };
        const label = MINT_PENDING_CHIP_LABEL;
        return {
          state: "waiting",
          label,
          detail: `${mintPendingLine()}${snap}`,
          pathway,
          shortLine: `${nextShortLine(label, pathway)}${snap}`,
          signal: "mint_pending",
        };
      }
      let preSplit = false;
      try {
        preSplit = isPreSplitOwnerGltf(getOpenManifest());
      } catch {
        preSplit = false;
      }
      if (preSplit) {
        const pathway = { id: "versions" };
        return {
          state: "waiting",
          label: "Re-Process this bid (pre-split snapshot)",
          detail:
            `This snapshot predates the part-split fix${snap} — the model renders but cannot mint part_types. Re-Process (mint parts) on the current Versions row, then Open the new snapshot.`,
          pathway,
          shortLine: `${nextShortLine("Re-Process this bid (pre-split snapshot)", pathway)}${snap}`,
          signal: "parts_empty",
        };
      }
      let evidenceWait = null;
      try {
        evidenceWait = waitingSliceForOpen(getOpenManifest(), bidContext);
      } catch {
        evidenceWait = null;
      }
      if (evidenceWait) {
        const pathway = evidenceWait.pathway;
        return {
          state: "waiting",
          label: evidenceWait.label,
          detail: `${evidenceWait.detail}${snap}`,
          pathway,
          shortLine: `${nextShortLine(evidenceWait.label, pathway)}${snap}`,
          signal: evidenceWait.signal,
        };
      }
      const alreadyInLibrary =
        stepLibraryVisited === true ||
        (stepLibraryVisited !== false && readStepLibraryVisited(bidContext));
      if (!promoted && alreadyInLibrary) {
        const pathway = { id: "components" };
        return {
          state: "waiting",
          label: "Mint types in STEP library",
          detail:
            `STEP library is already open${snap}. A .stp preview is not part_types — mint types here. Re-Process in Versions only if this snapshot had no ID+MEP kit.`,
          pathway,
          shortLine: `${nextShortLine("Mint types in STEP library", pathway)}${snap}`,
          signal: "parts_empty",
        };
      }
      if (!promoted) {
        const pathway = { id: "components" };
        return {
          state: "waiting",
          label: "Open STEP library",
          detail:
            `Published bid is open${snap}. Continue in Understand → STEP library (parts after Open).`,
          pathway,
          shortLine: `${nextShortLine("Open STEP library", pathway)}${snap}`,
          signal: "step_library",
        };
      }
      // Promote unlocked Formations — Feed mint can continue; yellow hops to Pattern.
    }
    // Types exist or Promote unlocked: Formations owns GPS.
    const climbWait = waitingFromClimbFocus({ bidContext, snap });
    const climbPanel = String(climbWait?.pathway?.id || "");
    if (
      climbWait &&
      !(holdsAtBoq && (climbPanel === "components" || climbPanel === "versions"))
    ) {
      return climbWait;
    }
    const formationWait = holdsAtBoq
      ? null
      : formationsLaneWaiting({
          sosLadder,
          streams: fffStreamsEarly,
          snap,
        });
    if (formationWait) return formationWait;
  }

  // Autocomplete safety net: SOS fail/warn never reads as "Loop clean".
  const sosWait = waitingFromSosLadder(sosLadder, bidContext);
  if (sosWait) return sosWait;

  // Soft handoff after Open BEFORE Approve — UAT must not jump to Withdraw
  // while STEP → PC → Loop → Pattern (and ONM only if a family is owed) is still owed.
  // Once Pattern + (family Bind if owed) hold, do not restart that corridor.
  if (snapshotAlreadyOpen(bidContext) && !holdsAtBoq) {
    // Board already named Do this #1 — spine GPS uses that panel, not a PC bounce.
    const climbWait = waitingFromClimbFocus({ bidContext, snap });
    if (climbWait) return climbWait;
    // Real climb = FFF modality WIP on Platform Command. Pattern debt tips Loop.
    const cached = readFffWipStreams();
    const fffStreams = streams !== undefined ? streams : cached.streams;
    const patternGreen = isSosPatternGreen(sosLadder);
    const fffTip = fffWipWaitingTip({
      streams: fffStreams,
      // Modality-only — Pattern green is Loop Monitor's job.
      patternGreen: true,
      snap,
    });
    // When streams known and FFF still inchoate, tip Platform Command WIP face.
    if (fffTip) return fffTip;

    const platformEvidence = hasDayOnePlatformEvidence({
      platformCommandVisited,
      bidContext,
      streams: fffStreams,
      patternGreen,
      sosLadder,
    });
    if (!platformEvidence) {
      const pathway = { id: "manufacturing" };
      return {
        state: "waiting",
        label: "FFF WIP — Platform Command",
        detail:
          `STEP library done for this bid${snap}. Next: Platform Command — FFF WIP is the real climb (do not restart at STEP).`,
        pathway,
        shortLine: `${nextShortLine("FFF WIP — Platform Command", pathway)}${snap}`,
        signal: "platform_command",
      };
    }
    const loopEvidence = hasDayOneLoopMonitorEvidence({
      loopMonitorVisited,
      bidContext,
      patternGreen,
      sosLadder,
    });
    if (!loopEvidence) {
      const pathway = { id: "loop_monitor" };
      return {
        state: "waiting",
        label: "Continue climb — Loop Monitor",
        detail:
          `FFF WIP quiet on Platform Command${snap}. Next: Loop Monitor → Pattern. ONM stays silent unless a family is owed.`,
        pathway,
        shortLine: `${nextShortLine("Continue climb — Loop Monitor", pathway)}${snap}`,
        signal: "pattern_climb",
      };
    }
    // ONM only when Pattern is green AND a family is owed — never invent FIT.
    if (isSosPatternGreen(sosLadder)) {
      const familyOwed = onmFamilyOwed({
        sosLadder,
        compoundStepStatus,
      });
      const onmEvidence = hasDayOneOnmEvidence({
        sosLadder,
        compoundStepStatus,
        onmCleared,
        bidContext,
      });
      if (familyOwed && !onmEvidence) {
        const pathway = { id: "onm" };
        return {
          state: "waiting",
          label: "Family (only if owed) — ONM",
          detail:
            `Pattern is green${snap}. Same kit, many rooms — Bind once. Skip if parts are one-offs.`,
          pathway,
          shortLine: `${nextShortLine("Family (only if owed) — ONM", pathway)}${snap}`,
          signal: "onm_climb",
        };
      }
      // Pattern green + no family owed (or already bound) → Approve / idle.
    } else {
      const pathway = { id: "loop_monitor" };
      return {
        state: "waiting",
        label: "Finish Pattern — Loop Monitor",
        detail:
          `Loop Monitor opened${snap}. Finish Pattern green on evidence. ONM stays silent unless a family is owed.`,
        pathway,
        shortLine: `${nextShortLine("Finish Pattern — Loop Monitor", pathway)}${snap}`,
        signal: "pattern_climb",
      };
    }
  }

  // Orchestration face: only after soft climb clears (Pattern green + ONM when opened).
  // Never auto-flips Release Gate Go. Empty drafts → Create draft tip (not Approve).
  const approve = readyForApproveSignal({
    hasOpenable,
    processWaiting,
    deliverablesAwaiting,
    gate,
  });
  if (approve.needDraft) {
    const pathway = { id: "withdraw" };
    const label = "Create a fabrication pack draft first";
    return {
      state: "waiting",
      label,
      detail:
        `Suggested next: ${label}${snap}. Gate still owes clearance — Create draft in Withdraw, then Approve (silence ≠ consent).`,
      pathway,
      shortLine: `${nextShortLine(label, pathway)}${snap}`,
      signal: "create_draft",
    };
  }
  if (approve.ready) {
    const pathway = { id: "withdraw" };
    const label = READY_FOR_APPROVE_FACE;
    return {
      state: "waiting",
      label,
      detail:
        `Suggested next: ${label}. Open Withdraw — Create draft is done; you Approve in-panel — silence ≠ consent.${snap}`,
      pathway,
      shortLine: `${nextShortLine(label, pathway)}${snap}`,
      signal: "ready_for_approve",
    };
  }
  if (holdsAtBoq && opened) {
    return {
      state: "idle",
      label: QUIET_YELLOW_LABEL,
      detail:
        "Detail engineered — rich as-built. Operations produce. That's the end — not a next phase.",
      pathway: null,
      shortLine: QUIET_YELLOW_LABEL,
      signal: "idle",
    };
  }

  const direction = topDirectionLabel(objective);
  if (direction) {
    const pathway = { id: "decision_space" };
    return {
      state: "waiting",
      label: direction,
      detail:
        "Suggested next: this driver is pulling the live objective down — open Decision Space.",
      pathway,
      shortLine: nextShortLine(direction, pathway),
      signal: "objective",
    };
  }

  const g = String(gate || "").trim().toLowerCase();
  if (g && g !== "pass" && g !== "go" && g !== "—" && g !== "-" && g !== "unknown") {
    const label = `Release gate (${String(gate).trim()})`;
    const pathway = { id: "manufacturing" };
    return {
      state: "waiting",
      label,
      detail:
        "Suggested next: DFMA release gate is not Go — clear the blocker on Platform Command before issuing.",
      pathway,
      shortLine: nextShortLine(label, pathway),
      signal: "gate",
    };
  }

  const cachedEnd = readFffWipStreams();
  const endStreams = streams !== undefined ? streams : cachedEnd.streams;
  const endSig = resolveFffDepthSignals({
    bidOpened: opened,
    partTypes,
    streams: endStreams,
    patternGreen: isSosPatternGreen(sosLadder),
    onmEvidence: hasDayOneOnmEvidence({
      sosLadder,
      compoundStepStatus,
      onmCleared,
      bidContext,
    }),
    needDraft: false,
    readyForApprove: false,
    deliverablesAwaiting,
  });
  // Honest Quiet (streams known): mute yellow — not "issue when ready", not Withdraw.
  // Create draft / Ready for Approve already returned above when owed.
  if (opened && endSig.active === "quiet" && endSig.streams) {
    return {
      state: "idle",
      label: QUIET_YELLOW_LABEL,
      detail:
        "Detail engineered — rich as-built. Operations produce. That's the end — not a next phase.",
      pathway: null,
      shortLine: QUIET_YELLOW_LABEL,
      signal: "idle",
    };
  }

  return {
    state: "idle",
    label: "Loop clean",
    detail:
      "No ranked blocker — yellow stays mute until evidence names a depth. That's the end is only when Detail is honest — never invent Withdraw.",
    pathway: null,
    shortLine: "Loop clean — yellow stays mute",
    signal: "idle",
  };
}
