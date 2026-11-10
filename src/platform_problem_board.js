/**
 * Shared problem board — Platform Command (sealed identity).
 *
 * Platform Command IS this board: aggregate open blockers / waits / modality
 * gaps into a ranked list so the team solves the climb together.
 * Never invents counts; never ranks people or agent scorecards.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import {
  doThisPathwayLabel,
  pathwayLabelForPanelId,
} from "./runtime_plain_labels.js";
import { nextFormedFormlessAction } from "./formed_formless.js";
import {
  fffWipBoardProblems,
  fffWipFaceLine,
  optimizationSecondGearLine,
  PLATFORM_COMMAND_FFF_WIP_FACE,
} from "./platform_fff_wip.js";
import {
  PLATFORM_COMMAND_DASH_FACE,
  PLATFORM_COMMAND_ONE_LINER,
  READY_FOR_APPROVE_FACE,
  FORMED_FORMLESS_OPT_FACE,
} from "./sos_doctrine.js";
import { readyForApproveSignal } from "./ready_for_approve_signal.js";
import {
  emptyInputsBoardProblems,
  partsBankStoreFallbackProblem,
} from "./empty_inputs_clearance.js";
import { isPreSplitOwnerGltf } from "./primary_gltf_open.js";
import { isOwnerGltfMintPending } from "./owner_step_mint_pending.js";
import { applyPartsBankFaceHonesty } from "./resolution_seek.js";
import { getOpenManifest } from "./open_manifest_bridge.js";
import { climbSuggestedFallbackPanel } from "./opened_climb_pathways.js";
import { approveCorridorOwed } from "./runtime_waiting_on.js";
import { snapshotIsOpen } from "./state/open_snapshot.js";
import { bidContext } from "./state/stores.js";
import { hasDayOneOnmEvidence, readStepLibraryVisited } from "./day_one_parts_evidence.js";
import { snapshotAlreadyOpen } from "./opened_loop_guard.js";
import { modelSupplied } from "./snapshot_evidence.js";
import {
  climbFocusBidKey,
  collapseClimbEchoes,
} from "./platform_climb_clarity.js";
import {
  buildClimbEvidenceRungs,
  climbEvidenceCaption,
  enrichProblemsForBoard,
  formatCollapsedEchoesLine,
  problemLaneForId,
} from "./platform_problem_board_strengthen.js";
import { buildFffDepthStageModel } from "./fff_depth_stages.js";
import {
  climbPhaseCaption,
  filterPrematureBeforePartsClimb,
} from "./platform_problem_board_phase.js";
import { extractionDeficiencyBoardProblems } from "./extraction_deficiency_board.js";
import { evidenceChainBoardProblems } from "./evidence_chain_board.js";
import { commandArtefactProblems } from "./command_artefact_problems.js";
import { reconstructionBoardProblems } from "./reconstruction_board.js";
import { ensurePlatformBoardPaint } from "./platform_board_paint.js";
export { climbPhaseCaption, filterPrematureBeforePartsClimb };

const PRIORITY_ORDER = Object.freeze({ p0: 0, p1: 1, p2: 2 });
const MAX_VISIBLE = 8;

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.style) node.style.cssText = opts.style;
  if (opts.dataset) {
    for (const [k, v] of Object.entries(opts.dataset)) node.dataset[k] = String(v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

function text(value) {
  return String(value == null ? "" : value).trim();
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function priorityOf(value) {
  const key = text(value).toLowerCase();
  return PRIORITY_ORDER[key] != null ? key : "p2";
}

/**
 * @param {object} [input]
 * @param {object|null} [input.glance] buildPlatformGlanceModel result
 * @param {object[]} [input.risks] rankProductionRisks / commandModel.risks
 * @param {object|null} [input.streams] summarizeFormedFormlessStreams
 * @param {boolean} [input.patternGreen]
 * @param {boolean} [input.hasOpenable]
 * @param {boolean} [input.processWaiting]
 * @param {unknown} [input.gate]
 * @param {object|null} [input.loopContext] loop_context tool result (fail-open)
 * @returns {{ openCount: number, p0: number, p1: number, p2: number, problems: object[], hiddenCount: number }}
 */
export function buildSharedProblemBoard(input = {}) {
  const glance = input.glance && typeof input.glance === "object" ? input.glance : {};
  const bidCtx = input.bidContext || bidContext.get?.() || null;
  const opened = snapshotIsOpen(bidCtx) || snapshotAlreadyOpen(bidCtx);
  const risks = [
    ...asArray(input.risks),
    ...extractionDeficiencyBoardProblems({ ...input, bidOpened: opened }),
    ...evidenceChainBoardProblems(input),
    ...commandArtefactProblems({ ...input, bidOpened: opened }),
  ];
  // Pre-split snapshot (published before leaf-mint) — STEP library cannot mint
  // types from it; Do this must be Versions Re-Process, not a STEP bounce.
  let preSplit = false;
  let mintPending = false;
  let noModel = false;
  try {
    const man = getOpenManifest();
    mintPending =
      input.mintPending != null
        ? Boolean(input.mintPending)
        : isOwnerGltfMintPending(man);
    preSplit =
      input.preSplit != null
        ? Boolean(input.preSplit)
        : isPreSplitOwnerGltf(man);
    noModel = modelSupplied(man) === false;
  } catch {
    mintPending = input.mintPending != null ? Boolean(input.mintPending) : false;
    preSplit = input.preSplit != null ? Boolean(input.preSplit) : false;
    noModel = false;
  }
  const skipPartsBounce =
    opened && !preSplit && !mintPending && (readStepLibraryVisited(bidCtx) || noModel);
  /** @type {Map<string, object>} */
  const byId = new Map();

  const push = (row) => {
    if (!row || !text(row.id) || !text(row.title)) return;
    const id = text(row.id);
    if (byId.has(id)) return;
    const priority = priorityOf(row.priority);
    byId.set(id, {
      id,
      priority,
      title: text(row.title),
      evidence: text(row.evidence),
      panelId: text(row.panelId) || "manufacturing",
    });
  };

  for (const risk of risks) {
    push({
      id: risk.id,
      priority: risk.priority,
      title: risk.title,
      evidence: risk.evidence || risk.recommendation,
      panelId: risk.panelId,
    });
  }

  // Evidence-only empty Parts Bank / no RCD — never invent factories here.
  for (const row of emptyInputsBoardProblems(input.loopContext, {
    bidOpened: opened,
    preSplit,
    mintPending,
    skipPartsBounce,
  })) {
    if (row.id === "inputs:parts_bank" && byId.has("extract:part_index")) continue;
    push({
      id: row.id,
      priority: row.priority,
      title: tr(row.title),
      evidence: tr(row.evidence),
      panelId: row.panelId,
    });
  }
  // Live store may know part_types=0 before / without loop_context payload.
  if (
    !skipPartsBounce &&
    !byId.has("inputs:parts_bank") &&
    !byId.has("extract:part_index") &&
    input.partTypes != null &&
    Number(input.partTypes) === 0
  ) {
    const row = partsBankStoreFallbackProblem({
      bidOpened: opened,
      mintPending,
      preSplit,
    });
    push({
      id: row.id,
      priority: row.priority,
      title: tr(row.title),
      evidence: tr(row.evidence),
      panelId: row.panelId,
    });
  }

  for (const row of reconstructionBoardProblems(input.climb, input.loopContext)) {
    push(row);
  }

  // Primary WIP face — FFF inchoateness before factory / procurement / modality-P2.
  for (const row of fffWipBoardProblems({
    streams: input.streams,
    patternGreen: Boolean(input.patternGreen),
  })) {
    push({
      id: row.id,
      priority: row.priority,
      title: tr(row.title),
      evidence: tr(row.evidence),
      panelId: row.panelId,
    });
  }

  // Client-only waits that risks may not yet carry.
  const deliverables =
    glance.deliverablesAwaiting == null ? null : Number(glance.deliverablesAwaiting) || 0;

  const gateRaw = input.gate ?? glance.gate ?? null;
  const gateText = text(
    typeof gateRaw === "object" && gateRaw
      ? gateRaw.status || gateRaw.label || ""
      : gateRaw,
  );
  if (/no-?go|fail/i.test(gateText)) {
    push({
      id: "gate:no_go",
      priority: "p0",
      title: tr("Release gate No-go — Approve in Withdraw"),
      evidence: tr(
        "Approver role required. If gate ≠ pass, Approve needs override notes. Resolve labels navigate here; they do not flip the gate.",
      ),
      panelId: "withdraw",
    });
  }

  const approveSignal = readyForApproveSignal({
    hasOpenable: Boolean(input.hasOpenable),
    processWaiting: Boolean(input.processWaiting),
    deliverablesAwaiting: deliverables == null ? 0 : deliverables,
    gate: gateRaw,
  });
  if (approveSignal.needDraft) {
    push({
      id: "approve:create_draft",
      priority: "p1",
      title: tr("Create a fabrication pack draft first"),
      evidence:
        approveSignal.evidence ||
        tr("Gate still owes clearance — Create draft in Withdraw, then Approve."),
      panelId: approveSignal.panelId,
    });
  } else if (approveSignal.ready) {
    push({
      id: "approve:ready",
      priority: "p1",
      title: tr(READY_FOR_APPROVE_FACE),
      evidence: approveSignal.evidence || tr("Open Withdraw and Approve — silence ≠ consent."),
      panelId: approveSignal.panelId,
    });
  }
  if (deliverables != null && deliverables > 0) {
    push({
      id: "deliverables:awaiting",
      priority: "p1",
      title: tr("Deliverables awaiting approval"),
      evidence: `${deliverables} ${tr("draft/pending deliverable(s).")}`,
      panelId: "withdraw",
    });
  }

  const stepPending =
    glance.stepReviewPending == null ? null : Number(glance.stepReviewPending) || 0;
  if (stepPending != null && stepPending > 0) {
    push({
      id: "step:review_pending",
      priority: "p1",
      title: tr("STEP handoffs awaiting decision"),
      evidence: `${stepPending} ${tr("pending STEP review row(s).")}`,
      panelId: "step_decisions",
    });
  } else {
    const stepDrawer =
      glance.stepDrawerCount == null ? null : Number(glance.stepDrawerCount) || 0;
    if (stepDrawer != null && stepDrawer > 0) {
      push({
        id: "step:outputs_ready",
        priority: "p2",
        title: tr("Generated STEP drafts in Outputs"),
        evidence: `${stepDrawer} ${tr("STEP file(s) in the Outputs drawer — inspect or hand off.")}`,
        panelId: "outputs",
      });
    }
  }

  const suggested = text(glance.suggestedNextLine);
  const suggestedPanel = climbSuggestedFallbackPanel({
    panelId: glance.suggestedNextPanelId,
    bidOpened: opened,
  });
  if (suggested && !/^Next: follow the yellow/i.test(suggested)) {
    // Prefer waiting-chip line when no SOS/risk / FFF primary already owns that panel.
    const alreadyOwned = [...byId.values()].some(
      (p) =>
        p.panelId === suggestedPanel &&
        (p.priority === "p0" ||
          p.id.startsWith("fff:") ||
          p.id.startsWith("approve:") ||
          p.id === "inputs:parts_bank"),
    );
    if (!alreadyOwned) {
      push({
        id: "suggested:next",
        priority: "p1",
        title: suggested,
        evidence: tr("Same brain as the yellow waiting chip — shared next click."),
        panelId: suggestedPanel,
      });
    }
  }

  if (input.patternGreen) {
    const next = nextFormedFormlessAction({
      patternGreen: true,
      streams: input.streams,
      showProductionMetrics: true,
    });
    const nextPanel = text(next?.panelId);
    // Skip when FFF WIP / a higher-ranked problem already pathways to that panel.
    const panelTaken = nextPanel
      ? [...byId.values()].some((p) => p.panelId === nextPanel)
      : true;
    const fffOwns = [...byId.keys()].some((id) => id.startsWith("fff:"));
    if (next?.title && nextPanel && !panelTaken && !fffOwns) {
      push({
        id: `modality:${nextPanel}`,
        priority: "p2",
        title: tr(text(next.title)),
        evidence: tr(text(next.action)),
        panelId: nextPanel,
      });
    }
  }

  const partTypesKnown =
    input.partTypes != null
      ? Number(input.partTypes)
      : input.loopContext?.parts_bank?.part_types;
  let problems = filterPrematureBeforePartsClimb([...byId.values()], {
    needsProcess: Boolean(input.needsProcess),
    processWaiting: Boolean(input.processWaiting),
    bidOpened: opened,
    loopContext: input.loopContext,
    partTypes: partTypesKnown,
    streams: input.streams,
  }).sort((a, b) => {
    const pa = PRIORITY_ORDER[a.priority] ?? 9;
    const pb = PRIORITY_ORDER[b.priority] ?? 9;
    if (pa !== pb) return pa - pb;
    // Within the same priority, FFF WIP rows outrank other waits (real climb).
    const aFff = a.id.startsWith("fff:") ? 0 : 1;
    const bFff = b.id.startsWith("fff:") ? 0 : 1;
    if (aFff !== bFff) return aFff - bFff;
    return a.id.localeCompare(b.id);
  });

  // Clarity UX: when nothing is P0 and no FFF WIP, Suggested next is Do this #1.
  const hasP0 = problems.some((p) => p.priority === "p0");
  const hasFff = problems.some((p) => p.id.startsWith("fff:") && p.priority !== "p2");
  if (!hasP0 && !hasFff) {
    const sugIdx = problems.findIndex((p) => p.id === "suggested:next");
    if (sugIdx > 0) {
      const [sug] = problems.splice(sugIdx, 1);
      problems = [sug, ...problems];
    }
  } else if (!hasP0 && hasFff) {
    // Promote first FFF WIP row to Do this #1.
    const fffIdx = problems.findIndex(
      (p) => p.id.startsWith("fff:") && p.priority !== "p2",
    );
    if (fffIdx > 0) {
      const [fff] = problems.splice(fffIdx, 1);
      problems = [fff, ...problems];
    }
  }

  const onmEvidence = hasDayOneOnmEvidence({
    sosLadder: input.sosLadder,
    compoundStepStatus: input.compoundStepStatus,
    onmCleared: input.onmCleared,
    bidContext: bidContext.get?.() || null,
  });
  const corridorOwed = approveCorridorOwed({
    bidContext: bidContext.get?.() || null,
    hasOpenable: Boolean(input.hasOpenable),
    processWaiting: Boolean(input.processWaiting),
    partTypes: input.loopContext?.parts_bank?.part_types,
    streams: input.streams,
    sosLadder: input.sosLadder,
    compoundStepStatus: input.compoundStepStatus,
    onmCleared: input.onmCleared,
    deliverablesAwaiting: deliverables,
    gate: gateRaw,
  });

  if (corridorOwed) {
    problems = problems.filter((p) => p.id !== "fff:optimize_second");
  }

  const clarity = collapseClimbEchoes(problems, {
    patternGreen: Boolean(input.patternGreen),
    bidKey: climbFocusBidKey(bidCtx),
    streams: input.streams,
    sosLadder: input.sosLadder,
    bidOpened: opened,
    skipPartsLock: skipPartsBounce,
  });
  problems = enrichProblemsForBoard(clarity.problems);
  if (problems[0]) {
    problems[0] = applyPartsBankFaceHonesty(problems[0], {
      mintPending,
      preSplit,
      opened,
    });
  }
  const hiddenCount =
    Math.max(0, problems.length - MAX_VISIBLE) +
    Math.max(0, Number(clarity.hiddenByCollapse) || 0);

  const fffLine = fffWipFaceLine(input.streams, {
    patternGreen: Boolean(input.patternGreen),
  });
  // Prefer naming the root Do this on the FFF strip when Pattern still owes.
  const rootTitle = text(clarity.doThisTitle || problems[0]?.title);
  const focusedFffLine =
    !Boolean(input.patternGreen) && rootTitle
      ? `Clear Do this #1: ${rootTitle}`
      : fffLine;

  const evidenceRungs = buildClimbEvidenceRungs({
    partTypes: partTypesKnown,
    patternGreen: Boolean(input.patternGreen),
    streams: input.streams,
    onmEvidence,
    needDraft: Boolean(approveSignal.needDraft),
    readyForApprove: Boolean(approveSignal.ready),
    deliverablesAwaiting: deliverables,
  });
  const depthStages = buildFffDepthStageModel({
    partTypes: partTypesKnown,
    needsProcess: Boolean(input.needsProcess),
    processWaiting: Boolean(input.processWaiting),
    bidOpened: opened,
    loopContext: input.loopContext,
    streams: input.streams,
    patternGreen: Boolean(input.patternGreen),
    onmEvidence,
    needDraft: Boolean(approveSignal.needDraft),
    readyForApprove: Boolean(approveSignal.ready),
    deliverablesAwaiting: deliverables,
    rootCauseId: problems[0]?.id || clarity.rootCauseId,
  });
  if (problems[0]?.panelId) depthStages.panelId = problems[0].panelId;

  return {
    openCount: problems.length,
    p0: problems.filter((p) => p.priority === "p0").length,
    p1: problems.filter((p) => p.priority === "p1").length,
    p2: problems.filter((p) => p.priority === "p2").length,
    problems,
    hiddenCount,
    rootCauseId: clarity.rootCauseId || "",
    focusLine: clarity.focusLine || "",
    afterClearLine: clarity.afterClearLine || "",
    collapsedLine: clarity.collapsedLine || "",
    stepFace: clarity.stepFace || "",
    nextStripLine: clarity.nextStripLine || "",
    clearHowLine: problems[0]?.clearHow || "",
    askLine: problems[0]?.resolutionQuery || "",
    rootLane: problems[0]?.lane || problemLaneForId(clarity.rootCauseId),
    evidenceRungs,
    evidenceCaption: climbEvidenceCaption(evidenceRungs),
    depthStages,
    fffWipLine: focusedFffLine,
    climbPhase: climbPhaseCaption({
      needsProcess: Boolean(input.needsProcess),
      processWaiting: Boolean(input.processWaiting),
      bidOpened: opened,
      loopContext: input.loopContext,
      partTypes: partTypesKnown,
      streams: input.streams,
      patternGreen: Boolean(input.patternGreen),
      sosLadder: input.sosLadder,
      onmEvidence,
      needDraft: Boolean(approveSignal.needDraft),
      readyForApprove: Boolean(approveSignal.ready),
      mintPending,
      preSplit,
    }),
    secondGearLine: optimizationSecondGearLine({
      streams: input.streams,
      patternGreen: Boolean(input.patternGreen),
      partTypes: partTypesKnown,
      approveCorridorOwed: corridorOwed,
      waitingSignal: text(glance.waitingSignal || glance.suggestedNextSignal),
    }),
  };
}

/**
 * @param {HTMLElement} host
 * @param {ReturnType<typeof buildSharedProblemBoard>} b
 */
function paintEvidenceRungs(host, b) {
  const rungs = Array.isArray(b.evidenceRungs) ? b.evidenceRungs : [];
  if (!rungs.length) return;
  ensurePlatformBoardPaint(host.ownerDocument || document);
  const strip = el("div", {
    cls: "pboard-rungs",
    dataset: { climbEvidence: "1" },
  });
  let owed = false;
  rungs.forEach((rung, i) => {
    if (i > 0) {
      strip.appendChild(el("span", { cls: "pboard-rung-arrow", text: "→" }));
    }
    const rungTip =
      rung.state === "cleared"
        ? tr("Cleared on this reading (evidence).")
        : rung.state === "owed"
          ? tr("Owed now — clear this before the next steps.")
          : tr("Waiting on upstream evidence — not skipped.");
    if (rung.state === "owed") owed = true;
    strip.appendChild(
      el("span", {
        cls: "pboard-rung",
        dataset: { rung: rung.id, rungState: rung.state },
        text: tr(rung.label),
        title: rungTip,
      }),
    );
  });
  host.appendChild(strip);
  // The owed reason is visible text — a blocking state never hides behind hover (UX PUSH 4).
  if (owed) {
    host.appendChild(
      el("p", {
        cls: "pboard-rung-note",
        dataset: { rungNote: "1" },
        text: tr("Owed now — clear this before the next steps."),
      }),
    );
  }
  if (b.evidenceCaption) {
    host.appendChild(
      el("p", {
        cls: "pboard-caption",
        dataset: { evidenceCaption: "1" },
        text: tr(b.evidenceCaption),
      }),
    );
  }
}

/**
 * @param {HTMLElement|null} host
 * @param {ReturnType<typeof buildSharedProblemBoard>} board
 */
export function renderSharedProblemBoard(host, board) {
  if (!host) return;
  host.replaceChildren();
  host.dataset.platformProblemBoard = "1";
  host.dataset.platformCommandIdentity = "shared_problem_board";
  ensurePlatformBoardPaint(host.ownerDocument || document);

  const b =
    board && typeof board === "object" ? board : buildSharedProblemBoard();

  host.appendChild(
    el("div", {
      cls: "po-odoo-head pboard-head",
      text: tr("Shared problem board"),
    }),
  );
  const addLine = (cls, dataset, text, title = "") => {
    if (!text) return;
    host.appendChild(el("p", { cls: `vlink-why ${cls}`, dataset, text, ...(title ? { title } : {}) }));
  };
  addLine("pboard-face", { problemBoardFace: "1" }, tr(PLATFORM_COMMAND_ONE_LINER));
  addLine("pboard-face--note", null, tr(PLATFORM_COMMAND_DASH_FACE));
  if (b.climbPhase) addLine("pboard-phase", { climbPhase: "1" }, tr(b.climbPhase));
  paintEvidenceRungs(host, b);
  if (b.stepFace || b.focusLine) {
    addLine(
      "pboard-focus",
      { climbFocus: "1", rootCauseId: b.rootCauseId || "" },
      b.rootLane ? `${tr(b.stepFace || b.focusLine)} · ${tr(b.rootLane)}` : tr(b.stepFace || b.focusLine),
    );
  }
  if (b.focusLine) addLine("pboard-focus-detail", { climbFocusDetail: "1" }, tr(b.focusLine));
  if (b.clearHowLine) addLine("pboard-clear", { clearHow: "1" }, tr(b.clearHowLine));
  if (b.afterClearLine) addLine("pboard-after", { afterClear: "1" }, tr(b.afterClearLine));
  if (b.collapsedLine) {
    addLine(
      "pboard-collapsed",
      { collapsedEchoes: "1" },
      formatCollapsedEchoesLine(b.collapsedLine, b.hiddenCount, tr),
    );
  }
  addLine(
    "pboard-fff",
    { fffWipFace: "1" },
    tr(b.fffWipLine || PLATFORM_COMMAND_FFF_WIP_FACE),
    tr(PLATFORM_COMMAND_FFF_WIP_FACE),
  );
  if (b.secondGearLine) {
    addLine("pboard-second-gear", { secondGear: "1" }, tr(b.secondGearLine), tr(FORMED_FORMLESS_OPT_FACE));
  }

  const tally = el("div", { cls: "pboard-tally" });
  tally.append(
    el("span", {
      cls: "pboard-tally-count",
      text: `${tr("Open problems")}: ${b.openCount}`,
    }),
    el("span", {
      cls: "pboard-tally-detail",
      text: `P0 ${b.p0} · P1 ${b.p1} · P2 ${b.p2}`,
    }),
  );
  host.appendChild(tally);

  if (!b.problems.length) {
    host.appendChild(
      el("div", {
        cls: "vlink-why pboard-empty",
        text: tr(
          "No open shared problems on this reading — keep climbing or Issue when ready.",
        ),
      }),
    );
    host.appendChild(
      pathwayButton(tr("Open Loop Monitor →"), { id: "loop_monitor" }, {
        document: host.ownerDocument,
        primary: true,
      }),
    );
    return;
  }

  // One amber move (UX PUSH 4): the pin names "Your move" + lane + title and
  // the single NEXT action lives on the Do this #1 row right below it — no
  // duplicate CTA competing for the same click.
  const top = b.problems[0];
  if (top?.panelId) {
    const pin = el("div", {
      cls: "platform-problem-board-pin pboard-pin",
      dataset: { doThisPin: "1", problemId: top.id },
    });
    pin.appendChild(
      el("span", {
        cls: "pboard-pin-kicker",
        text: tr("Your move"),
      }),
    );
    if (top.lane) {
      pin.appendChild(
        el("span", {
          cls: "pboard-pin-lane",
          text: tr(top.lane),
        }),
      );
    }
    pin.appendChild(
      el("strong", {
        cls: "pboard-pin-title",
        text: top.title,
      }),
    );
    host.appendChild(pin);
  }

  const list = el("div", { cls: "platform-problem-board-list pboard-list" });

  const visible = b.problems.slice(0, MAX_VISIBLE);
  visible.forEach((problem, index) => {
    const isDoThis = index === 0;
    const row = el("div", {
      cls: "platform-problem-board-row pboard-row",
      dataset: {
        problemId: problem.id,
        priority: problem.priority,
        role: problem.role || (isDoThis ? "do_this" : "later"),
        lane: problem.lane || "",
        depthStage: problem.depthStage || "",
      },
    });
    const topRow = el("div", { cls: "pboard-row-top" });
    topRow.appendChild(
      el("span", {
        cls: isDoThis ? "pboard-kind pboard-kind--do" : "pboard-kind",
        text: isDoThis ? tr("Do this #1") : tr("Later"),
      }),
    );
    if (problem.lane) {
      topRow.appendChild(
        el("span", {
          cls: "pboard-lane",
          text: tr(problem.lane),
        }),
      );
    }
    topRow.appendChild(
      el("span", {
        cls: "pboard-priority",
        dataset: { priority: problem.priority },
        text: problem.priority.toUpperCase(),
      }),
    );
    topRow.appendChild(
      el("strong", {
        cls: "pboard-title",
        text: problem.title,
      }),
    );
    row.appendChild(topRow);
    if (problem.evidence) {
      row.appendChild(
        el("div", {
          cls: "pboard-evidence",
          text: problem.evidence,
        }),
      );
    }
    if (isDoThis && problem.clearHow) {
      row.appendChild(
        el("div", {
          cls: "pboard-clear-row",
          dataset: { clearHow: "1" },
          text: tr(problem.clearHow),
        }),
      );
    }
    if (!isDoThis) {
      row.appendChild(
        el("div", {
          cls: "pboard-later",
          text: tr("After Do this #1 — not the climb move yet."),
        }),
      );
    }
    const pathLabel = isDoThis
      ? doThisPathwayLabel(problem.panelId)
      : pathwayLabelForPanelId(problem.panelId);
    row.appendChild(
      pathwayButton(pathLabel, { id: problem.panelId }, {
        document: host.ownerDocument,
        // Amber NEXT on row 0 — the single sticky "clear this first" cue.
        next: isDoThis,
        primary: isDoThis,
        quiet: !isDoThis,
      }),
    );
    list.appendChild(row);
  });
  host.appendChild(list);

  // Climb focus already names quieter echoes via collapsedLine — avoid a second tally.
  if (b.hiddenCount > 0 && !b.collapsedLine) {
    host.appendChild(
      el("div", {
        cls: "vlink-why pboard-hidden",
        text: tr("+{n} more — clear the top problems first.").replace(
          "{n}",
          String(b.hiddenCount),
        ),
      }),
    );
  }
}
