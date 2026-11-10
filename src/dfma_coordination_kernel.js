/**
 * DFMA Coordination Kernel — Single Source of Truth for DFMA Execution Posture.
 *
 * This module is the direct answer to the "DFMA Coordination 7/10 (vocabulary good,
 * state weak)" gap identified in the 10-Grok MCP audit and the follow-up request
 * to make every scorecard category 10/10.
 *
 * It derives a canonical, versioned, observable state object from the live sources
 * that already exist in the viewer (manifest, live orchestrator run, workspace
 * session, run tray, profile map, and runtime environment info).
 *
 * The kernel is intentionally pure where possible. The small reactive holder
 * (`createDfmaKernel`) is the only piece with internal mutable state; everything
 * else is deterministic derivation + event publication.
 *
 * Consumers (timeline, badges, notifications, future readiness board, MCP
 * drivers, LLM context) must go through the kernel. No more ad-hoc reads of
 * liveOrchestratorRun scattered across the codebase.
 *
 * Events published on the bus:
 *   "dfma:coordination_state_updated" — { state: DfmaCoordinationState, changeSummary: string }
 *   "dfma:lane_warning"               — DfmaLaneIssue (severity: "warning")
 *   "dfma:lane_error"                 — DfmaLaneIssue (severity: "error")
 *
 * Lane warning/error events use a small, actionable category vocabulary
 * (see DFMA_LANE_ISSUE_CATEGORIES). They are emitted only on transition —
 * each unique issue fingerprint fires at most once per occurrence, so the
 * Notification Center and Orchestration Timeline do not spam operators.
 *
 * Dev/MCP hook: when mounted, the kernel instance is exposed as
 * window.dfmaKernel (safe — only read + subscribe surface, no privileged ops).
 */

import { publish } from "./event_bus.js";
import {
  deriveSosLadderFromSources,
  normalizeSosLadderPatch,
} from "./sos_dfma_bridge.js";

const KERNEL_VERSION = 1;

/**
 * Actionable, small, stable vocabulary for lane-level issues. UI surfaces
 * (notifications, timeline, badges) and external consumers (LLM context,
 * MCP drivers) can pattern-match on these without parsing free text.
 */
export const DFMA_LANE_ISSUE_CATEGORIES = Object.freeze({
  STEP_QUALITY_BELOW_THRESHOLD: "step_quality_below_threshold",
  FABRICATION_LINKAGE_INCOMPLETE: "fabrication_linkage_incomplete",
  PROCUREMENT_MATCH_LOW: "procurement_match_low",
  HUMAN_OVERRIDE_REQUIRED: "human_override_required",
  ORCHESTRATOR_POLL_FAILED: "orchestrator_poll_failed",
  RELEASE_GATE_NO_GO: "release_gate_no_go",
  LANE_FAILURE: "lane_failure",
});

const STEP_QUALITY_WARNING_PCT = 90;
const STEP_QUALITY_ERROR_PCT = 70;
const PROCUREMENT_WARNING_PCT = 80;
const PROCUREMENT_ERROR_PCT = 60;

/**
 * Maps the kernel's synthetic "important lane" vocabulary onto the REAL lane
 * ids the orchestrator emits, so posture badges reflect live status instead of
 * a permanent "unknown". `agent_orchestration` is handled separately (it has no
 * lane of its own — it mirrors the release gate). Exported so tests and any
 * external consumer can assert the mapping without duplicating it.
 */
export const LANE_ALIASES = Object.freeze({
  fabrication_scene_model: "ifc_scene_extract",
  procurement_intelligence: "boq_procurement_compute",
});

/**
 * @typedef {Object} DfmaLaneState
 * @property {'pass'|'fail'|'warning'|'queued'|'unknown'} status
 * @property {string} summary
 * @property {number} [qualityPercent]
 * @property {number} [artifactsPending]
 * @property {string} [lastUpdated]
 */

/**
 * @typedef {Object} DfmaCoordinationState
 * @property {1} version
 * @property {string} project
 * @property {string} bid
 * @property {string} workspaceSessionId
 * @property {number} updatedAt
 * @property {{status: string, humanOverrideRequired: boolean, lastEvaluatedAt?: string}} releaseGate
 * @property {{status: string}} waveGate
 * @property {Record<string, DfmaLaneState>} lanes
 * @property {Array<{sceneId:string, label:string, fabricationReadiness:number, supportGroupCoverage:number}>} scenes
 * @property {Array<{packageId:string, label:string, sceneIds:string[]}>} commercialPackages
 * @property {{boqLines:number, boqCostingHints:number, procurementPrimaryMatchPercent?:number, stepArtifactsTotal:number, stepArtifactsPending:number}} signals
 * @property {{stepCsv?:string, boqProposalsCsv?:string, scopeReviewQueueCsv?:string, transformerReadinessJson?:string}} readinessArtifacts
 * @property {{tier:'tier-1'|'tier-2'|'unknown', gatewayConfigured:boolean, lastSuccessfulPollAt?:number, lastPollAttemptAt?:number, pollLatencyMs?:number, lastPollOk?:boolean, stale:boolean, staleReason?:string}} runtime
 * @property {string} [changeSummary]
 * @property {DfmaLaneIssue[]} laneIssues
 */

function safeStr(v) {
  return String(v ?? "").trim();
}

function safeNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

// Like safeNum, but returns undefined when the source is missing — so the
// downstream UI (badges, timeline) can show "no data" instead of "0".
// JS default-parameter semantics treat passing undefined as "use default",
// which is why we need a dedicated helper rather than safeNum(x, undefined).
function safeOptionalNum(v) {
  if (v === undefined || v === null || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Human-readable relative time for the last successful orchestrator poll.
 * Pure and deterministic — ideal for Vitest + UI rendering of production
 * readiness telemetry ("2m ago", "just now", "47s ago").
 */
export function formatLastPollRelative(lastAt, now = Date.now()) {
  if (!lastAt || typeof lastAt !== "number") return "never";
  const delta = now - lastAt;
  if (delta < 0) return "never";
  const sec = Math.floor(delta / 1000);
  if (sec < 5) return "just now";
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 48) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

function normalizeStatus(s) {
  const v = String(s || "").toLowerCase().trim();
  if (["pass", "ok", "good", "green"].includes(v)) return "pass";
  if (["fail", "error", "red", "blocked"].includes(v)) return "fail";
  if (["warning", "warn", "yellow", "hold"].includes(v)) return "warning";
  if (["queued", "pending", "running"].includes(v)) return "queued";
  return "unknown";
}

/**
 * Pure derivation. Given the raw sources that main.js already collects,
 * produce the canonical DFMA coordination state.
 *
 * This function is 100% synchronous and side-effect free — ideal for Vitest.
 */
export function deriveDfmaCoordinationState({
  manifest = null,
  liveRun = null,
  workspaceSession = null,
  runTray = [],
  profileMap = null,
  runtimeInfo = {},
} = {}) {
  const v = manifest?.viewer && typeof manifest.viewer === "object" ? manifest.viewer : {};
  const mm = v.multiModelStatus && typeof v.multiModelStatus === "object" ? v.multiModelStatus : {};

  const lr = liveRun && typeof liveRun === "object" ? liveRun : null;
  const ws = workspaceSession && typeof workspaceSession === "object" ? workspaceSession : null;

  // A run read without its manifest still names its bid (gate issues carry it).
  const prefix = safeStr(v.spacesKeyPrefix || lr?.key_prefix);
  const { project, bid } = parsePrefixForKernel(prefix); // lightweight local shim (same logic as _prefixProjectBid)

  const wsId = safeStr(ws?.projectSessionId || v.workspaceSession?.projectSessionId || "");

  // No evidence, no gate (UX_UPGRADE_WALK_2026_09_07 P1a): a "warning" default
  // with neither a live run nor a manifest posture used to invent a
  // human-override lane issue on a cold session, so What's next said
  // "Approve in Withdraw" while the Feed strip said "Open Versions". The gate
  // is `unknown` (paints as "—") until a run or the manifest actually says.
  const gateEvidence = safeStr(
    lr?.release_gate_status || mm.agentOrchestrationModelStatus || "",
  );
  const releaseGateStatus = gateEvidence ? normalizeStatus(gateEvidence) : "unknown";
  const humanOverride =
    Boolean(lr?.human_override_required) ||
    (Boolean(gateEvidence) && releaseGateStatus === "warning");

  // Lanes
  const rawLanes = lr?.lane_states && typeof lr.lane_states === "object" ? lr.lane_states : {};
  const lanes = {};
  for (const [laneId, lane] of Object.entries(rawLanes)) {
    const metrics = lane?.metrics && typeof lane.metrics === "object" ? lane.metrics : {};
    lanes[laneId] = {
      status: normalizeStatus(lane?.status),
      summary: safeStr(lane?.summary),
      qualityPercent: safeOptionalNum(
        metrics.fabrication_ifc_rows_with_linked_step_percent ||
          metrics.linked_step_percent ||
          metrics.step_quality_percent
      ),
      artifactsPending: safeOptionalNum(metrics.step_artifacts_pending || metrics.artifacts_pending),
      lastUpdated: safeStr(lane?.updated_at_utc || lr?.updated_at_utc),
    };
  }

  // Vocabulary reconcile: the kernel's posture UI reads a synthetic "important
  // lane" vocabulary (fabrication_scene_model / procurement_intelligence /
  // agent_orchestration) that the orchestrator never actually emits — it emits
  // ifc_scene_extract / boq_procurement_compute and reports orchestration
  // posture through the release gate. Without aliasing those badges are pinned
  // to "unknown" forever. Alias each synthetic id onto its real source so the
  // badges reflect live lane status. Pure derivation, no new UI surface.
  for (const [aliasId, realId] of Object.entries(LANE_ALIASES)) {
    if (!lanes[aliasId] && lanes[realId]) {
      lanes[aliasId] = { ...lanes[realId], aliasOf: realId };
    }
  }
  // agent_orchestration has no lane of its own — it mirrors the release gate.
  if (!lanes.agent_orchestration) {
    lanes.agent_orchestration = {
      status: releaseGateStatus,
      summary: `release gate: ${releaseGateStatus}`,
      aliasOf: "release_gate_status",
    };
  }

  // Fallback important lanes if neither the run nor an alias supplied them yet.
  const importantLanes = ["step_logic_generate", "fabrication_scene_model", "procurement_intelligence", "agent_orchestration"];
  for (const laneId of importantLanes) {
    if (!lanes[laneId]) {
      lanes[laneId] = {
        status: "unknown",
        summary: "",
      };
    }
  }

  // Scenes
  const scenes = Array.isArray(v.scenes)
    ? v.scenes.map((s) => ({
        sceneId: safeStr(s.sceneId || s.scene_id),
        label: safeStr(s.sceneLabel || s.scene_label || s.sceneId),
        fabricationReadiness: safeNum(s.fabricationReadiness ?? s.fabrication_readiness ?? 0),
        supportGroupCoverage: safeNum(s.supportGroupCoverage ?? s.support_group_coverage ?? 0),
      }))
    : [];

  // Commercial packages
  const commercialPackages = Array.isArray(v.commercialPackages)
    ? v.commercialPackages.map((p) => ({
        packageId: safeStr(p.packageId || p.package_id),
        label: safeStr(p.label),
        sceneIds: Array.isArray(p.sceneIds) ? p.sceneIds.map(safeStr) : [],
      }))
    : [];

  // Signals (assembly / logistics / finance)
  const boq = v.boqSummary && typeof v.boqSummary === "object" ? v.boqSummary : {};
  const costing = v.costingSummary && typeof v.costingSummary === "object" ? v.costingSummary : {};
  const proc = mm.procurementIntelligenceModelStatus || "";

  const signals = {
    boqLines: safeNum(boq.totalLines || boq.lineCount || 0),
    boqCostingHints: safeNum(costing.hintsCount || costing.totalHints || 0),
    procurementPrimaryMatchPercent: safeOptionalNum(mm.primaryMatchPercent || mm.procurement_match_percent),
    stepArtifactsTotal: safeNum(lr?.step_artifacts_total || 0),
    stepArtifactsPending: safeNum(lr?.step_artifacts_pending || 0),
  };

  // Readiness artifacts (direct URLs that already exist in the manifest)
  const o = v.outputArtifacts || {};
  const readinessArtifacts = {
    stepCsv: typeof o.stepCsv === "string" ? o.stepCsv : undefined,
    boqProposalsCsv: typeof o.pdfBoqProposalsCsv === "string" ? o.pdfBoqProposalsCsv : undefined,
    scopeReviewQueueCsv: typeof o.scopeReviewQueueCsv === "string" ? o.scopeReviewQueueCsv : undefined,
    transformerReadinessJson: typeof o.transformerReadinessReportJson === "string" ? o.transformerReadinessReportJson : undefined,
  };

  // Runtime environment
  const tier = runtimeInfo.tier === "tier-2" ? "tier-2" : runtimeInfo.tier === "tier-1" ? "tier-1" : "unknown";
  const runtime = {
    tier,
    gatewayConfigured: Boolean(runtimeInfo.gatewayConfigured),
    lastSuccessfulPollAt: safeOptionalNum(runtimeInfo.lastSuccessfulPollAt),
    lastPollAttemptAt: safeOptionalNum(runtimeInfo.lastPollAttemptAt),
    pollLatencyMs: safeOptionalNum(runtimeInfo.pollLatencyMs),
    lastPollOk:
      typeof runtimeInfo.lastPollOk === "boolean" ? runtimeInfo.lastPollOk : undefined,
    stale: Boolean(runtimeInfo.stale),
    staleReason: safeStr(runtimeInfo.staleReason),
    consecutiveFailures: safeNum(runtimeInfo.consecutiveFailures, 0),
    currentPollDelayMs: safeOptionalNum(runtimeInfo.currentPollDelayMs),
  };

  const now = Date.now();

  // Production readiness hardening: derive staleness *from the carried timestamps*
  // so lastSuccessfulPollAt + pollLatencyMs are not just passed through but
  // actively produce a reliable "stale" signal when gateway is live and data ages.
  // Callers in main.js no longer need perfect bookkeeping; the kernel makes it crisp.
  if (runtime.gatewayConfigured && runtime.lastSuccessfulPollAt && !runtime.stale) {
    const age = now - runtime.lastSuccessfulPollAt;
    if (age > 45000) {
      runtime.stale = true;
      runtime.staleReason = runtime.staleReason || "orchestrator poll age exceeded 45s";
    }
  }

  const sosLadder = deriveSosLadderFromSources(
    lr,
    mm,
    runtimeInfo,
    normalizeStatus,
    safeOptionalNum,
    safeStr,
  );

  const state = {
    version: KERNEL_VERSION,
    project,
    bid,
    workspaceSessionId: wsId,
    updatedAt: now,
    releaseGate: {
      status: releaseGateStatus,
      humanOverrideRequired: humanOverride,
      lastEvaluatedAt: safeStr(lr?.updated_at_utc || mm.updated_at_utc),
    },
    waveGate: {
      status: mm.agentOrchestrationModelStatus
        ? normalizeStatus(mm.agentOrchestrationModelStatus)
        : "unknown",
    },
    sosLadder,
    lanes,
    scenes,
    commercialPackages,
    signals,
    readinessArtifacts,
    runtime,
  };

  // Compact human change summary (used by timeline + notifications)
  const changeSummary = buildChangeSummary(state, lr);

  const baseForIssues = { ...state, changeSummary };
  const laneIssues = deriveDfmaLaneIssues(baseForIssues);
  return { ...state, changeSummary, laneIssues };
}

function parsePrefixForKernel(raw) {
  const prefix = safeStr(raw).replace(/\/+$/, "");
  if (!prefix) return { prefix: "", project: "", bid: "" };
  const parts = prefix.split("/").filter(Boolean);
  if (parts.length >= 3 && (parts[0] === "luxon-bids" || parts[0] === "luxon")) {
    return { prefix, project: safeStr(parts[1]), bid: safeStr(parts[2]) };
  }
  if (parts.length >= 2) return { prefix, project: safeStr(parts[0]), bid: safeStr(parts[1]) };
  return { prefix, project: safeStr(parts[0]), bid: "" };
}

function buildChangeSummary(state, liveRun) {
  const bits = [];
  const rg = state.releaseGate;
  if (rg.humanOverrideRequired) bits.push("human override required");
  if (rg.status === "pass") bits.push("release gate: go");
  else if (rg.status === "fail") bits.push("release gate: no-go");
  else bits.push(`release gate: ${rg.status}`);

  const step = state.lanes.step_logic_generate;
  if (step && step.status !== "unknown") {
    if (step.qualityPercent != null) bits.push(`step ${step.qualityPercent}% linked`);
    else if (step.status === "pass") bits.push("step logic clean");
    else bits.push(`step: ${step.status}`);
  }

  const stale = state.runtime.stale;
  if (stale) bits.push("data stale");

  return bits.join(" · ");
}

/* -------------------------------------------------------------------------- */
/* Lane-level issue derivation (normalized warnings + errors)                 */
/* -------------------------------------------------------------------------- */

/**
 * @typedef {Object} DfmaLaneIssue
 * @property {string} category       One of DFMA_LANE_ISSUE_CATEGORIES values.
 * @property {'warning'|'error'} severity
 * @property {string} [laneId]       The lane this issue is attached to (when applicable).
 * @property {string} message        Short, operator-readable summary.
 * @property {string} fingerprint    Stable id so consumers can dedupe.
 * @property {Record<string, any>} details Raw metric values used to derive the issue.
 * @property {{type:'open-ea',label:string}} action One-click action descriptor.
 * @property {string} project
 * @property {string} bid
 * @property {number} at             Wall-clock ms at derivation time.
 */

const OPEN_EA_ACTION = Object.freeze({ type: "open-ea", label: "Open governance" });
const OPEN_MFG_ACTION = Object.freeze({
  type: "open-manufacturing",
  label: "Clear FFF WIP on Platform Command",
});

function _issue(category, severity, message, extras = {}) {
  const bid = extras.bid || "";
  return {
    category,
    severity,
    message,
    // Per bid: another bid's No-go is news, not a repeat of this one.
    fingerprint: extras.fingerprint || `${category}:${extras.laneId || "_"}:${severity}:${bid}`,
    details: extras.details || {},
    action: extras.action || OPEN_EA_ACTION,
    project: extras.project || "",
    bid,
    laneId: extras.laneId,
    at: Date.now(),
  };
}

/**
 * Pure derivation: given a DFMA coordination state, return the list of
 * actionable lane-level issues (warnings + errors). 100% synchronous and
 * side-effect free so Vitest can fully lock the vocabulary.
 *
 * @param {object|null} state - kernel state (as produced by deriveDfmaCoordinationState)
 * @returns {DfmaLaneIssue[]}
 */
export function deriveDfmaLaneIssues(state) {
  if (!state || typeof state !== "object") return [];

  const out = [];
  const project = safeStr(state.project);
  const bid = safeStr(state.bid);
  const ctx = { project, bid };

  const rg = state.releaseGate || {};

  if (rg.status === "fail") {
    out.push(
      _issue(
        DFMA_LANE_ISSUE_CATEGORIES.RELEASE_GATE_NO_GO,
        "error",
        "Release gate is No-go — Approve in Withdraw (approver + override notes).",
        {
          ...ctx,
          action: OPEN_MFG_ACTION,
          details: { releaseGate: rg.status, lastEvaluatedAt: rg.lastEvaluatedAt || null },
        }
      )
    );
  }

  if (rg.humanOverrideRequired) {
    out.push(
      _issue(
        DFMA_LANE_ISSUE_CATEGORIES.HUMAN_OVERRIDE_REQUIRED,
        "warning",
        "Human override required — Approve in Withdraw clears the release gate.",
        {
          ...ctx,
          action: OPEN_MFG_ACTION,
          details: { releaseGate: rg.status },
        }
      )
    );
  }

  const lanes = state.lanes && typeof state.lanes === "object" ? state.lanes : {};

  // step_logic_generate — quality below threshold
  const step = lanes.step_logic_generate;
  if (step) {
    const pct = step.qualityPercent;
    if (typeof pct === "number") {
      if (pct < STEP_QUALITY_ERROR_PCT) {
        out.push(
          _issue(
            DFMA_LANE_ISSUE_CATEGORIES.STEP_QUALITY_BELOW_THRESHOLD,
            "error",
            `Step lane quality is critically low (${pct}% linked, target ≥${STEP_QUALITY_WARNING_PCT}%).`,
            {
              ...ctx,
              laneId: "step_logic_generate",
              details: { qualityPercent: pct, threshold: STEP_QUALITY_ERROR_PCT },
            }
          )
        );
      } else if (pct < STEP_QUALITY_WARNING_PCT) {
        out.push(
          _issue(
            DFMA_LANE_ISSUE_CATEGORIES.STEP_QUALITY_BELOW_THRESHOLD,
            "warning",
            `Step lane quality below target (${pct}% linked, target ≥${STEP_QUALITY_WARNING_PCT}%).`,
            {
              ...ctx,
              laneId: "step_logic_generate",
              details: { qualityPercent: pct, threshold: STEP_QUALITY_WARNING_PCT },
            }
          )
        );
      }
    }
    if (step.status === "fail") {
      out.push(
        _issue(
          DFMA_LANE_ISSUE_CATEGORIES.LANE_FAILURE,
          "error",
          `Step lane failed${step.summary ? ` — ${step.summary}` : ""}.`,
          { ...ctx, laneId: "step_logic_generate", details: { status: step.status } }
        )
      );
    }
  }

  // fabrication_scene_model — linkage incomplete / failure
  const fab = lanes.fabrication_scene_model;
  if (fab) {
    if (fab.status === "fail") {
      out.push(
        _issue(
          DFMA_LANE_ISSUE_CATEGORIES.FABRICATION_LINKAGE_INCOMPLETE,
          "error",
          `Fabrication lane failed${fab.summary ? ` — ${fab.summary}` : ""}.`,
          { ...ctx, laneId: "fabrication_scene_model", details: { status: fab.status } }
        )
      );
    } else if (fab.status === "warning") {
      out.push(
        _issue(
          DFMA_LANE_ISSUE_CATEGORIES.FABRICATION_LINKAGE_INCOMPLETE,
          "warning",
          `Fabrication linkage incomplete${fab.summary ? ` — ${fab.summary}` : ""}.`,
          { ...ctx, laneId: "fabrication_scene_model", details: { status: fab.status } }
        )
      );
    }
  }

  // procurement_intelligence — primary-match percent low
  const proc = lanes.procurement_intelligence;
  const procPct = state.signals?.procurementPrimaryMatchPercent;
  if (proc && typeof procPct === "number") {
    if (procPct < PROCUREMENT_ERROR_PCT) {
      out.push(
        _issue(
          DFMA_LANE_ISSUE_CATEGORIES.PROCUREMENT_MATCH_LOW,
          "error",
          `Procurement primary-match critically low (${procPct}%, target ≥${PROCUREMENT_WARNING_PCT}%).`,
          {
            ...ctx,
            laneId: "procurement_intelligence",
            details: { matchPercent: procPct, threshold: PROCUREMENT_ERROR_PCT },
          }
        )
      );
    } else if (procPct < PROCUREMENT_WARNING_PCT) {
      out.push(
        _issue(
          DFMA_LANE_ISSUE_CATEGORIES.PROCUREMENT_MATCH_LOW,
          "warning",
          `Procurement primary-match below target (${procPct}%, target ≥${PROCUREMENT_WARNING_PCT}%).`,
          {
            ...ctx,
            laneId: "procurement_intelligence",
            details: { matchPercent: procPct, threshold: PROCUREMENT_WARNING_PCT },
          }
        )
      );
    }
  }

  // Catch-all for any other lane that is failing. Skip lanes already covered
  // by a dedicated branch above, the real ids their synthetic aliases point at
  // (so one underlying failure isn't reported twice), and agent_orchestration
  // (it mirrors the release gate, which has its own RELEASE_GATE_NO_GO issue).
  const _coveredLaneIds = new Set([
    "step_logic_generate",
    "fabrication_scene_model",
    "procurement_intelligence",
    ...Object.values(LANE_ALIASES),
    "agent_orchestration",
  ]);
  for (const [laneId, lane] of Object.entries(lanes)) {
    if (_coveredLaneIds.has(laneId)) {
      continue;
    }
    if (lane?.status === "fail") {
      out.push(
        _issue(
          DFMA_LANE_ISSUE_CATEGORIES.LANE_FAILURE,
          "error",
          `Lane "${laneId}" failed${lane.summary ? ` — ${lane.summary}` : ""}.`,
          { ...ctx, laneId, details: { status: lane.status } }
        )
      );
    }
  }

  // Runtime / poll health
  const rt = state.runtime || {};
  if (rt.stale) {
    const reason = safeStr(rt.staleReason);
    const looksLikePollFailure =
      !reason || /poll|fetch|timeout|network|gateway|503|502|500/i.test(reason);
    if (looksLikePollFailure) {
      out.push(
        _issue(
          DFMA_LANE_ISSUE_CATEGORIES.ORCHESTRATOR_POLL_FAILED,
          "error",
          `Orchestrator data is stale (${reason || "no recent successful poll"}).`,
          { ...ctx, details: { staleReason: reason || null, tier: rt.tier || "unknown" } }
        )
      );
    }
  }

  return out;
}

/* -------------------------------------------------------------------------- */
/* Highest-priority gate/warning helper (drives g / Ctrl+G micro-interaction) */
/* -------------------------------------------------------------------------- */

/**
 * Pure helper: given a DFMA coordination state, return the single highest-priority
 * gate or warning the operator should address first. Used by keyboard shortcut (g/Ctrl+G)
 * and any future "jump to blocker" affordances. 100% deterministic, no side effects.
 *
 * Priority:
 *   1. Release gate (when not 'pass', or humanOverrideRequired)
 *   2. First failing important lane, then first warning lane (in canonical order)
 *   3. Wave gate if not 'pass'
 *
 * Returns null when the posture is fully clean (everything 'pass').
 *
 * @param {object|null} state - from kernel.getCurrent() or derive...
 * @returns {{type:'release_gate'|'lane'|'wave_gate', status:string, laneId?:string, label:string, action:{type:'open-ea',label:string}}} | null
 */
export function getHighestPriorityGateOrWarning(state) {
  if (!state || typeof state !== "object") return null;

  const rg = state.releaseGate || {};
  // `unknown` is no evidence, not a gate to jump to.
  if (rg.status && rg.status !== "pass" && rg.status !== "unknown") {
    return {
      type: "release_gate",
      status: rg.status,
      label: `Release gate: ${rg.status}${rg.humanOverrideRequired ? " (human override required)" : ""}`,
      action: { type: "open-manufacturing", label: "Clear FFF WIP on Platform Command" },
    };
  }
  if (rg.humanOverrideRequired) {
    return {
      type: "release_gate",
      status: "warning",
      label: "Human override required for release gate",
      action: { type: "open-manufacturing", label: "Clear FFF WIP on Platform Command" },
    };
  }

  // Important lanes in evaluation order (matches derive + badges)
  const important = ["step_logic_generate", "fabrication_scene_model", "procurement_intelligence", "agent_orchestration"];
  const lanes = state.lanes || {};

  // Failures first
  for (const lid of important) {
    const l = lanes[lid];
    if (l && l.status === "fail") {
      return {
        type: "lane",
        status: "fail",
        laneId: lid,
        label: `Lane ${lid} failed${l.summary ? ` — ${l.summary}` : ""}`,
        action: { type: "open-ea", label: "Open governance" },
      };
    }
  }
  // Then warnings
  for (const lid of important) {
    const l = lanes[lid];
    if (l && l.status === "warning") {
      return {
        type: "lane",
        status: "warning",
        laneId: lid,
        label: `Lane ${lid} warning${l.summary ? ` — ${l.summary}` : ""}`,
        action: { type: "open-ea", label: "Open governance" },
      };
    }
  }

  // Any other lane failure/warning (for completeness)
  for (const [lid, l] of Object.entries(lanes)) {
    if (l && l.status === "fail") {
      return {
        type: "lane",
        status: "fail",
        laneId: lid,
        label: `Lane ${lid} failed`,
        action: { type: "open-ea", label: "Open governance" },
      };
    }
  }
  for (const [lid, l] of Object.entries(lanes)) {
    if (l && l.status === "warning") {
      return {
        type: "lane",
        status: "warning",
        laneId: lid,
        label: `Lane ${lid} warning`,
        action: { type: "open-ea", label: "Open governance" },
      };
    }
  }

  const wg = state.waveGate || {};
  if (wg.status && wg.status !== "pass" && wg.status !== "unknown") {
    return {
      type: "wave_gate",
      status: wg.status,
      label: `Wave gate: ${wg.status}`,
      action: { type: "open-ea", label: "Open governance" },
    };
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/* Reactive holder (tiny, the only mutable piece)                             */
/* -------------------------------------------------------------------------- */

let _current = null;
const _listeners = new Set();
/**
 * Fingerprints of lane issues we have already emitted on the bus for the
 * current run-of-state. Cleared on reset and on transition out of an issue.
 * Keeps the Notification Center and Timeline from receiving duplicate
 * "release_gate_no_go" / "step_quality_below_threshold" events on every poll.
 * @type {Set<string>}
 */
const _emittedIssueFingerprints = new Set();

/**
 * Create a live kernel instance. Call this once from main.js.
 * The returned object is what UI components and the timeline subscribe to.
 */
export function createDfmaKernel(initial = null) {
  if (initial) {
    _current = initial;
  }

  function getCurrent() {
    return _current ? { ..._current } : null;
  }

  function subscribe(handler) {
    if (typeof handler !== "function") return () => {};
    _listeners.add(handler);
    // Immediately deliver current state to new subscriber (common pattern)
    if (_current) {
      try {
        handler(_current, "dfma:coordination_state_updated");
      } catch {
        /* ignore subscriber faults */
      }
    }
    return () => _listeners.delete(handler);
  }

  function _notify(state, changeSummary) {
    _current = { ...state, changeSummary };
    const payload = { state: { ..._current }, changeSummary };
    for (const fn of [..._listeners]) {
      try {
        fn(_current, "dfma:coordination_state_updated");
      } catch {
        /* swallow per-subscriber errors */
      }
    }
    // Also publish on the global bus so the timeline, MCP, and any external
    // driver (including future agents) can react without a direct reference.
    try {
      publish("dfma:coordination_state_updated", payload);
    } catch {
      /* bus is resilient */
    }

    // Lane-level warnings + errors: derive, dedupe by fingerprint, emit only
    // for newly-appearing issues so the Notification Center and Timeline
    // don't get a stream of duplicates on every 15 s poll.
    try {
      const issues = deriveDfmaLaneIssues(_current);
      const currentFingerprints = new Set(issues.map((i) => i.fingerprint));

      // Forget issues that have resolved so they will re-emit if they recur.
      for (const fp of [..._emittedIssueFingerprints]) {
        if (!currentFingerprints.has(fp)) _emittedIssueFingerprints.delete(fp);
      }

      for (const issue of issues) {
        if (_emittedIssueFingerprints.has(issue.fingerprint)) continue;
        _emittedIssueFingerprints.add(issue.fingerprint);
        const topic =
          issue.severity === "error" ? "dfma:lane_error" : "dfma:lane_warning";
        try {
          publish(topic, issue);
        } catch {
          /* bus is resilient */
        }
      }
    } catch {
      /* derivation must never break notify */
    }
  }

  function updateFrom(sources) {
    const derived = deriveDfmaCoordinationState(sources);
    // Keep Metrics-patched SOS across orchestrator polls that omit it.
    if (!derived.sosLadder && _current?.sosLadder) {
      derived.sosLadder = _current.sosLadder;
    }
    const summary = derived.changeSummary || "";
    _notify(derived, summary);
    return getCurrent();
  }

  /** Patch Interior DFMA SOS ladder from readiness rows (ASG signal). */
  function patchSosLadder(sos) {
    const ladder = normalizeSosLadderPatch(
      sos,
      normalizeStatus,
      safeOptionalNum,
      safeStr,
    );
    if (!ladder) return getCurrent();
    const base = _current || {
      version: KERNEL_VERSION,
      releaseGate: { status: "unknown", humanOverrideRequired: false },
      runtime: {},
      lanes: {},
    };
    _notify(
      { ...base, sosLadder: ladder, updatedAt: Date.now() },
      `sos: ${ladder.passCountLabel || ladder.status}`,
    );
    return getCurrent();
  }

  function forceStale(reason = "manual") {
    if (!_current) return;
    const next = {
      ..._current,
      runtime: { ..._current.runtime, stale: true, staleReason: safeStr(reason) },
      updatedAt: Date.now(),
    };
    _notify(next, `stale: ${reason}`);
  }

  function reset() {
    _current = null;
    _listeners.clear();
    _emittedIssueFingerprints.clear();
  }

  return {
    getCurrent,
    subscribe,
    updateFrom,
    patchSosLadder,
    forceStale,
    reset, // test helper only
    __version: KERNEL_VERSION,
  };
}

export default {
  deriveDfmaCoordinationState,
  deriveDfmaLaneIssues,
  getHighestPriorityGateOrWarning,
  DFMA_LANE_ISSUE_CATEGORIES,
  createDfmaKernel,
  formatLastPollRelative,
};
