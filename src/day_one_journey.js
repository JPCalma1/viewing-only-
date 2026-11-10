/**
 * Day-one → week-two → deeper → Approve corridor:
 * Upload → Process → Open → STEP → FFF WIP · Platform Command → Loop → family if owed → Withdraw.
 * Pure step derivation. Pattern green gates the family hop; ONM Bind only when owed — never invents FIT/Go.
 */

import { bidIsOpened } from "./runtime_waiting_on.js";
import {
  hasDayOneOnmEvidence,
  hasDayOnePartsEvidence,
  hasDayOnePlatformEvidence,
  onmFamilyOwed,
} from "./day_one_parts_evidence.js";
import { isSosPatternGreen } from "./sos_doctrine.js";
import { readyForApproveSignal } from "./ready_for_approve_signal.js";
import { formationsIdentified } from "./formed_formless.js";
import { downstreamOnmRcdSatisfied } from "./climb_rank_monotonic.js";

/** @typedef {"idle"|"current"|"done"} DayOneLevel */

export const DAY_ONE_STEPS = Object.freeze([
  Object.freeze({ id: "upload", label: "Upload", panelId: "bid_upload" }),
  Object.freeze({ id: "process", label: "Process", panelId: "versions" }),
  Object.freeze({ id: "open", label: "Open", panelId: "versions" }),
  Object.freeze({ id: "parts", label: "STEP library", panelId: "components" }),
  Object.freeze({
    id: "platform",
    label: "Platform Command",
    panelId: "manufacturing",
  }),
  Object.freeze({
    id: "deeper",
    label: "Loop Monitor",
    panelId: "loop_monitor",
  }),
  Object.freeze({ id: "onm", label: "Family (only if owed)", panelId: "onm" }),
  Object.freeze({ id: "approve", label: "Withdraw", panelId: "withdraw" }),
]);

export {
  dayOneBidKey,
  hasDayOnePartsEvidence,
  hasDayOnePlatformEvidence,
  hasDayOneLoopMonitorEvidence,
  hasDayOneOnmEvidence,
  markStepLibraryVisited,
  markPlatformCommandVisited,
  markLoopMonitorVisited,
  markOnmVisited,
  readStepLibraryVisited,
  readPlatformCommandVisited,
  readLoopMonitorVisited,
  readOnmVisited,
} from "./day_one_parts_evidence.js";

/**
 * @param {object} [input]
 * @param {boolean} [input.preSplit]
 * @param {boolean} [input.mintPending]
 * @returns {{
 *   steps: Array<{ id: string, label: string, panelId: string, level: DayOneLevel }>,
 *   currentId: string,
 *   ctaPanelId: string,
 *   ctaLabel: string,
 *   ctaRoute: string,
 * }}
 */
export function deriveDayOneJourney(input = {}) {
  const processWaiting = Boolean(input.processWaiting);
  const needsProcess = Boolean(input.needsProcess);
  const hasOpenable = Boolean(input.hasOpenable);
  const opened = bidIsOpened(input.bidContext);
  const hasPartsEvidence =
    hasDayOnePartsEvidence(input) || downstreamOnmRcdSatisfied(input.sosLadder);
  const promoted = formationsIdentified(input.streams);
  const patternGreen =
    isSosPatternGreen(input.sosLadder) || downstreamOnmRcdSatisfied(input.sosLadder);
  const hasPlatformEvidence = hasDayOnePlatformEvidence({
    ...input,
    patternGreen,
  });
  const hasOnmEvidence = hasDayOneOnmEvidence(input);
  const familyOwed = onmFamilyOwed(input);
  const approve = readyForApproveSignal({
    hasOpenable: hasOpenable || opened,
    processWaiting,
    deliverablesAwaiting: input.deliverablesAwaiting,
    gate: input.gate,
  });

  const uploadDone = needsProcess || processWaiting || hasOpenable || opened;
  // Process is current only while publishing, or when receipts exist with no
  // openable yet. Leftover upload receipts after Open must not pin Process
  // forever (a field user 2026-08-12 — Opened bid still screamed Process).
  const processCurrent =
    processWaiting || (needsProcess && !hasOpenable && !opened);
  const processDone = !processWaiting && (hasOpenable || opened);
  const openCurrent = !processCurrent && hasOpenable && !opened;
  const openDone = opened;
  const partsCurrent = openDone && !hasPartsEvidence;
  const partsDone = openDone && hasPartsEvidence;
  const platformCurrent = partsDone && !hasPlatformEvidence;
  const platformDone = partsDone && hasPlatformEvidence;
  const deeperCurrent = platformDone && !patternGreen;
  const deeperDone = platformDone && patternGreen;
  const onmCurrent = deeperDone && familyOwed && !hasOnmEvidence;
  const onmDone = deeperDone && (!familyOwed || hasOnmEvidence);
  // Withdraw done needs a *witnessed* awaiting count of 0 — never a hardcoded
  // or unknown 0 (false green on checkpoint 8 = silent-Go smell).
  const awaitingKnown = input.deliverablesAwaiting != null;
  const approveCurrent =
    onmDone && (approve.needDraft || approve.ready || !awaitingKnown);
  const approveDone =
    onmDone && awaitingKnown && !approve.needDraft && !approve.ready;
  const deeperStuckOnPattern = deeperCurrent;

  /** @type {string} */
  let currentId = "upload";
  if (!uploadDone) currentId = "upload";
  else if (processCurrent) currentId = "process";
  else if (openCurrent) currentId = "open";
  else if (
    partsCurrent &&
    (Boolean(input.preSplit) || Boolean(input.mintPending))
  ) {
    currentId = "parts";
  } else if (promoted && !patternGreen && openDone) currentId = "deeper";
  else if (partsCurrent) currentId = "parts";
  else if (platformCurrent) currentId = "platform";
  else if (deeperCurrent) currentId = "deeper";
  else if (onmCurrent) currentId = "onm";
  else if (approveCurrent || approveDone) currentId = "approve";
  else currentId = "upload";

  const levelFor = (id) => {
    if (id === "upload") return !uploadDone ? "current" : "done";
    if (id === "process") {
      if (processCurrent) return "current";
      if (processDone) return "done";
      return "idle";
    }
    if (id === "open") {
      if (openCurrent) return "current";
      if (openDone) return "done";
      return "idle";
    }
    if (id === "parts") {
      if (partsCurrent && !(promoted && !patternGreen && !input.preSplit && !input.mintPending)) {
        return "current";
      }
      if (partsDone) return "done";
      return "idle";
    }
    if (id === "platform") {
      if (platformCurrent) return "current";
      if (platformDone) return "done";
      return "idle";
    }
    if (id === "deeper") {
      if (deeperCurrent || (promoted && !patternGreen && openDone && !input.preSplit && !input.mintPending)) {
        return "current";
      }
      if (deeperDone) return "done";
      return "idle";
    }
    if (id === "onm") {
      if (onmCurrent) return "current";
      if (onmDone) return "done";
      return "idle";
    }
    if (id === "approve") {
      if (approveCurrent) return "current";
      if (approveDone) return "done";
      return "idle";
    }
    return "idle";
  };

  const steps = DAY_ONE_STEPS.map((s) => ({
    id: s.id,
    label: s.label,
    panelId: s.panelId,
    level: /** @type {DayOneLevel} */ (levelFor(s.id)),
  }));

  const current = steps.find((s) => s.id === currentId) || steps[0];
  let ctaPanelId = current.panelId;
  let ctaRoute = currentId === "upload" ? "sharepoint" : "";
  let ctaLabel =
    currentId === "upload"
      ? "From SharePoint →"
      : currentId === "process"
        ? processWaiting
          ? "Do this: Open Versions →"
          : "Do this: Request reprocess →"
        : currentId === "open"
          ? "Open this snapshot →"
          : currentId === "parts"
            ? "Do this: Open STEP library →"
            : currentId === "platform"
              ? "Do this: Clear FFF WIP on Platform Command →"
              : currentId === "onm"
                ? "Do this: Open ONM →"
                : currentId === "approve"
                  ? approve.ready
                    ? "Do this: Ready for Approve in Withdraw →"
                    : approve.needDraft
                      ? "Do this: Create draft in Withdraw →"
                      : "Open Withdraw →"
                  : deeperStuckOnPattern
                    ? "Do this: Finish Pattern in Loop Monitor →"
                    : "Do this: Open Loop Monitor →";
  if (currentId === "parts" && Boolean(input.preSplit)) {
    ctaPanelId = "versions";
    ctaLabel = "Reprocess this bid →";
  } else if (currentId === "parts" && Boolean(input.mintPending)) {
    ctaLabel = "Do this: Check again — minting in background →";
  }

  return {
    steps,
    currentId,
    ctaPanelId,
    ctaLabel,
    ctaRoute,
  };
}
