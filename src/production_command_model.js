/**
 * SOS Production Command Center — pure client read model.
 *
 * The gateway returns evidence. This module decides what can be shown and
 * ranks deterministic bottlenecks. An LLM may explain these findings later,
 * but it may never declare a gate green or invent a metric.
 *
 * After Pattern green, Scene Distribution defines Form · Formless · Fix —
 * component behaviors that satisfy Design Intent.
 */

import {
  nextFormedFormlessAction,
  summarizeFormedFormlessStreams,
} from "./formed_formless.js";
import {
  climbHoldsAtBoqEnding,
  honorSosFirstBlocker,
} from "./climb_rank_monotonic.js";
import {
  executionCountLine,
  issuedExecutionLine,
  runtimePlanState,
  summarizeScheduleExecution,
} from "./production_command_execution_state.js";
import { doorHasWork } from "./door_has_work.js";

export const COMMAND_SOS_RUNGS = Object.freeze([
  Object.freeze({ id: "parts", label: "① Parts", panelId: "components" }),
  Object.freeze({ id: "pattern_family", label: "② Pattern", panelId: "loop_monitor" }),
  Object.freeze({ id: "compound_step", label: "③ Compound", panelId: "onm" }),
  Object.freeze({ id: "rcd_site_instances", label: "④ RCD²", panelId: "rcd" }),
  Object.freeze({ id: "production", label: "⑤ Production", panelId: "manufacturing" }),
]);

const PRIORITY = Object.freeze({ p0: 0, p1: 1, p2: 2 });

function text(value) {
  return String(value == null ? "" : value).trim();
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function sosState(bid, rungId) {
  const row = bid?.sos?.rungs?.[rungId];
  const state = text(row?.state).toLowerCase();
  return ["pass", "warning", "fail", "unknown"].includes(state) ? state : "unknown";
}

/** Parts + Pattern are the absolute upstream production gate. */
export function isCommandPatternGreen(bid) {
  return sosState(bid, "parts") === "pass" && sosState(bid, "pattern_family") === "pass";
}

/**
 * @param {object|null|undefined} payload
 * @param {{ activeBid?: string, orders?: object|null, decisions?: object|null }} [extras]
 */
export function buildProductionCommandModel(payload, extras = {}) {
  const bids = asArray(payload?.bids);
  const activeBidId = text(extras.activeBid);
  const activeBid = bids.find((bid) => text(bid?.bid_id) === activeBidId) || bids[0] || null;
  const summary = payload?.summary && typeof payload.summary === "object" ? payload.summary : {};
  const capabilities =
    payload?.capabilities && typeof payload.capabilities === "object" ? payload.capabilities : {};
  const orders = extras.orders && typeof extras.orders === "object" ? extras.orders : null;
  const decisions =
    extras.decisions && typeof extras.decisions === "object" ? extras.decisions : null;
  const patternGreen = isCommandPatternGreen(activeBid);

  const model = {
    project: text(payload?.project),
    generatedAt: text(payload?.generated_at),
    bids,
    activeBid,
    activeBidId: text(activeBid?.bid_id),
    summary: {
      totalBids: Number(summary.total_bids) || 0,
      zeroHoldPointBids: Number(summary.zero_hold_point_bids) || 0,
      bidsWithProductionData: Number(summary.bids_with_production_data) || 0,
      totalProductionItems: Number(summary.total_production_items) || 0,
      totalBatches: Number(summary.total_batches) || 0,
      totalAlignedFactories: Number(summary.total_aligned_factories) || 0,
      totalFormedFamilies: Number(summary.total_formed_families) || 0,
      totalFormlessKits: Number(summary.total_formless_kits) || 0,
      totalFixingOnlyReady:
        summary.total_fixing_only_ready == null
          ? null
          : Number(summary.total_fixing_only_ready) || 0,
      bidsWithFixingOnly: Number(summary.bids_with_fixing_only) || 0,
    },
    patternGreen,
    showProductionMetrics: Boolean(patternGreen && Number(summary.bids_with_production_data) > 0),
    streams: summarizeFormedFormlessStreams(activeBid?.formed_formless),
    extraction:
      activeBid?.extraction && typeof activeBid.extraction === "object"
        ? activeBid.extraction
        : null,
    // Project-scoped net FFF ledger (all bids) — Platform Command hero coverage.
    assemblyMasterlist:
      payload?.assembly_masterlist && typeof payload.assembly_masterlist === "object"
        ? payload.assembly_masterlist
        : null,
    capabilities: {
      sequence: capabilities.master_production_sequence !== false,
      formedFormless: capabilities.formed_formless_streams !== false,
      assemblyMasterlist: capabilities.assembly_masterlist !== false,
      dependencyGraph: true,
      gapReports: true,
      calendarGantt: Boolean(capabilities.calendar_gantt),
      manpower: Boolean(capabilities.manpower_planning),
      logistics: Boolean(capabilities.live_logistics_progress),
      portfolio: Boolean(capabilities.multi_project_portfolio),
      eventStream: Boolean(capabilities.continuous_event_stream),
      constraintSolver: Boolean(capabilities.resource_constraint_solver),
    },
    procurement: orders,
    decisions,
    risks: rankProductionRisks({
      bids,
      activeBid,
      patternGreen,
      orders,
      decisions,
      streams: summarizeFormedFormlessStreams(activeBid?.formed_formless),
    }),
  };
  model.runtimePlan = buildRuntimeExecutionPlan(model);
  return model;
}

/**
 * Deterministic, evidence-backed risk list.
 * @param {{ bids: object[], activeBid: object|null, patternGreen: boolean, orders: object|null, decisions: object|null, streams?: object }} input
 */
export function rankProductionRisks(input) {
  const risks = [];
  const active = input.activeBid;
  if (!active) return risks;

  const blocker = active?.sos?.first_blocker;
  if (honorSosFirstBlocker(blocker, active?.sos)) {
    const rungId = text(blocker.rung_id) || "parts";
    const rung = COMMAND_SOS_RUNGS.find((item) => item.id === rungId) || COMMAND_SOS_RUNGS[0];
    risks.push({
      id: `sos:${rungId}`,
      priority: "p0",
      title: `${rung.label} blocks production`,
      evidence: text(blocker.notes) || `SOS ${rungId} is ${text(blocker.state) || "not pass"}.`,
      recommendation: `Open ${rung.label} and close its named evidence gap.`,
      panelId: rung.panelId,
    });
  }

  if (input.patternGreen) {
    const manufacturing = active?.manufacturing || {};
    const items = Number(manufacturing.total_production_items) || 0;
    const factories = Number(manufacturing.aligned_factories) || 0;
    const governance = text(manufacturing.governance_status).toLowerCase();
    if (governance === "breach" || governance === "warning") {
      risks.push({
        id: "governance",
        priority: governance === "breach" ? "p0" : "p1",
        title: governance === "breach" ? "Production governance breach" : "Production governance warning",
        evidence: `production_governance.json reports ${governance}.`,
        recommendation: "Open STEP Decisions and disposition the production finding.",
        panelId: "step_decisions",
      });
    }
    if (items > 0 && factories === 0) {
      risks.push({
        id: "factory",
        priority: "p1",
        title: "Production has no confirmed factory",
        evidence: `${items} production item(s); 0 confirmed alignments.`,
        recommendation: "Open Factories and confirm an eligible alignment.",
        panelId: "factories",
      });
    }
    const streams = summarizeFormedFormlessStreams(active?.formed_formless);
    if (!streams.libraryPresent || (streams.formlessKits === 0 && streams.formedFamilies === 0)) {
      risks.push({
        id: "formless:gaps",
        priority: "p1",
        title: "Formless gap kits not promoted",
        evidence: streams.libraryPresent
          ? "Module library has no formed families or formless kits yet."
          : "No Form library reading for this bid.",
        recommendation:
          "Open Loop Monitor and promote Formless CAD kits on typical construction paths.",
        panelId: "loop_monitor",
      });
    } else if (streams.formlessKits === 0 && streams.formedFamilies > 0) {
      risks.push({
        id: "formless:residual",
        priority: "p2",
        title: "Formless CAD residual may be missing",
        evidence: `${streams.formedFamilies} formed STEP family(ies); 0 formless CAD kits.`,
        recommendation:
          "Check Loop Monitor for gap kits that the forms do not enclose before release.",
        panelId: "loop_monitor",
      });
    }
    const modality = summarizeFormedFormlessStreams(
      input.streams || active?.formed_formless,
    );
    if (modality.fixingOnlyPresent && modality.fixingOnlyReady === 0) {
      risks.push({
        id: "fixing:fit",
        priority: "p1",
        title: "Fix (FIT) placement not ready",
        evidence: `RCD² present with ready_count=${modality.fixingOnlyReady}.`,
        recommendation: "Open RCD and author ceiling/wall/floor rules (or na + reason).",
        panelId: "rcd",
      });
    }
  }

  if (input.orders && input.orders.disabled === false) {
    const orders = asArray(input.orders.orders);
    const draft = orders.filter((order) => text(order?.status).toLowerCase() === "draft").length;
    if (draft > 0) {
      risks.push({
        id: "procurement:draft",
        priority: "p1",
        title: "Draft purchase orders need action",
        evidence: `${draft} draft order(s) on the active bid.`,
        recommendation: "Open Purchase Orders and submit or cancel each draft.",
        panelId: "procurement",
      });
    }
  }

  const openCount = Number(input.decisions?.open_count) || 0;
  if (openCount > 0) {
    risks.push({
      id: "decisions",
      priority: "p1",
      title: "Open decisions constrain release",
      evidence: `${openCount} open decision(s) across the active bid.`,
      recommendation: "Open Decision Space and resolve the highest-impact item.",
      panelId: "decision_space",
    });
  }

  return risks.sort(
    (a, b) => (PRIORITY[a.priority] ?? 9) - (PRIORITY[b.priority] ?? 9) || a.id.localeCompare(b.id),
  );
}

export function commandCapabilityRows(capabilities) {
  return [
    {
      id: "sequence",
      label: "Master Production Sequence",
      available: Boolean(capabilities?.sequence),
      detail: "Batch and install-pull order from production_schedule.csv.",
    },
    {
      id: "streams",
      label: "Formed / Formless Streams",
      available: Boolean(capabilities?.formedFormless),
      detail: "Form (STEP · fewer files) · Formless (uncertain dims) · Fix (placement).",
    },
    {
      id: "calendar",
      label: "Calendar dates",
      available: Boolean(capabilities?.calendarGantt),
      detail: "Calendar dates and dependencies are not tracked yet.",
    },
    {
      id: "manpower",
      label: "Manpower Planning",
      available: Boolean(capabilities?.manpower),
      detail: "Trades, crew hours, and shifts are not tracked yet.",
    },
    {
      id: "logistics",
      label: "Live Logistics",
      available: Boolean(capabilities?.logistics),
      detail: "Delivery, staging, and hoist progress are not tracked yet.",
    },
    {
      id: "dependencies",
      label: "SOS Dependency Graph",
      available: Boolean(capabilities?.dependencyGraph),
      detail: "Derived from the ordered SOS evidence chain.",
    },
    {
      id: "reports",
      label: "Fast Gap Reports",
      available: Boolean(capabilities?.gapReports),
      detail: "Generated locally from the current command evidence revision.",
    },
    {
      id: "portfolio",
      label: "Cross-project Reallocation",
      available: Boolean(capabilities?.portfolio),
      detail: "A combined view across your projects is not available yet.",
    },
    {
      id: "events",
      label: "Continuous Event Stream",
      available: Boolean(capabilities?.eventStream),
      detail: "The plan recalculates on refresh; no authoritative event stream exists yet.",
    },
    {
      id: "solver",
      label: "Resource Constraint Solver",
      available: Boolean(capabilities?.constraintSolver),
      detail: "Dated dependencies, crew capacity, factory calendars, and logistics events are required.",
    },
  ];
}

/**
 * Deterministic runtime plan recalculated whenever the command endpoint refreshes.
 * It orders known constraints; it does not claim calendar/resource optimization.
 */
export function buildRuntimeExecutionPlan(model) {
  const active = model?.activeBid || null;
  const risks = asArray(model?.risks);
  const dependencies = COMMAND_SOS_RUNGS.map((rung, index) => {
    const state = active ? sosState(active, rung.id) : "unknown";
    const upstream = index > 0 ? COMMAND_SOS_RUNGS[index - 1] : null;
    const upstreamState = upstream && active ? sosState(active, upstream.id) : "pass";
    return {
      id: rung.id,
      label: rung.label,
      panelId: rung.panelId,
      state,
      blockedBy: upstreamState === "pass" ? "" : upstream?.id || "",
    };
  });
  const capabilityConstraints = commandCapabilityRows(model?.capabilities)
    .filter((row) => !row.available)
    .map((row) => ({
      id: `capability:${row.id}`,
      kind: "capability_gap",
      evidence: row.detail,
    }));
  const evidenceConstraints = risks.map((risk) => ({
    id: risk.id,
    kind: "execution_hold",
    priority: risk.priority,
    evidence: risk.evidence,
    panelId: risk.panelId,
  }));
  const nextActions = risks.slice(0, 3).map((risk, index) => ({
    order: index + 1,
    id: risk.id,
    title: risk.title,
    action: risk.recommendation,
    evidence: risk.evidence,
    panelId: doorHasWork(risk.panelId) ? risk.panelId : "bid_upload",
  }));
  if (!nextActions.length && active) {
    if (
      climbHoldsAtBoqEnding({
        sos: active?.sos,
        boqLinesPresent: model?.boqLinesPresent,
      })
    ) {
      nextActions.push({
        order: 1,
        id: "climb:boq_withdraw",
        title: "That's the end — Withdraw / BOQ files",
        action:
          "ONM and RCD² are green. Open Withdraw for the BOQ files — that is the climb ending.",
        evidence: "Downstream ONM + RCD² pass; unknown/na parts must not restart STEP library.",
        panelId: doorHasWork("withdraw") ? "withdraw" : "bid_upload",
      });
    } else {
      const streamAction = nextFormedFormlessAction({
        patternGreen: Boolean(model?.patternGreen),
        streams: model?.streams,
        showProductionMetrics: Boolean(model?.showProductionMetrics),
      });
      nextActions.push({
        order: 1,
        id: streamAction.id,
        title: streamAction.title,
        action: streamAction.action,
        evidence: model?.showProductionMetrics
          ? "No ranked execution hold is visible."
          : "SOS gates pass; formed/formless streams still need attention.",
        panelId: doorHasWork(streamAction.panelId) ? streamAction.panelId : "bid_upload",
      });
    }
  }

  const streams = summarizeFormedFormlessStreams(model?.streams);
  const execution = summarizeScheduleExecution(active?.master_production_sequence);
  const state = runtimePlanState({
    hasActiveBid: Boolean(active),
    blocked: risks.some((risk) => risk.priority === "p0"),
    execution,
  });
  return {
    revision: text(model?.generatedAt) || "unversioned",
    recalculationMode: "on_refresh",
    state,
    honesty: issuedExecutionLine(execution),
    execution,
    dependencies,
    streams,
    constraints: [...evidenceConstraints, ...capabilityConstraints],
    nextActions,
    coverage: {
      projectCount: model?.project ? 1 : 0,
      bidCount: asArray(model?.bids).length,
      knownExecutionHolds: evidenceConstraints.length,
      unavailableCapabilities: capabilityConstraints.length,
      formedFamilies: streams.formedFamilies,
      formlessKits: streams.formlessKits,
    },
  };
}

function reportValue(value) {
  const output = text(value);
  return output || "not available";
}

/** Build a portable Markdown execution brief without calling an LLM. */
export function buildProductionGapReport(model) {
  const plan = model?.runtimePlan || buildRuntimeExecutionPlan(model || {});
  const summary = model?.summary || {};
  const lines = [
    "# SOS Runtime Production Execution Brief",
    "",
    `- Project: ${reportValue(model?.project)}`,
    `- Active bid: ${reportValue(model?.activeBidId)}`,
    `- Evidence revision: ${reportValue(plan.revision)}`,
    `- Plan state: ${reportValue(plan.state)}`,
    `- Execution: ${plan.honesty || issuedExecutionLine(plan.execution)}`,
    `- Schedule statuses: ${executionCountLine(plan.execution)}`,
    `- Recalculation: on refresh (not continuous event streaming)`,
    "",
    "## Executive metrics",
    "",
    `- Zero Hold Points: ${Number(summary.zeroHoldPointBids) || 0}/${Number(summary.totalBids) || 0}`,
    `- Bids with released production: ${Number(summary.bidsWithProductionData) || 0}/${Number(summary.totalBids) || 0}`,
    `- Production items: ${model?.showProductionMetrics ? Number(summary.totalProductionItems) || 0 : "not released"}`,
    `- Batches: ${model?.showProductionMetrics ? Number(summary.totalBatches) || 0 : "not released"}`,
    `- Confirmed factory alignments: ${
      model?.showProductionMetrics ? Number(summary.totalAlignedFactories) || 0 : "not released"
    }`,
    "",
    "## Formed vs formless",
    "",
    "- Patterns mint forms; gaps of those forms mint formless kits.",
    `- Formed families (active bid): ${Number(plan.coverage?.formedFamilies) || 0}`,
    `- Formless kits (active bid): ${Number(plan.coverage?.formlessKits) || 0}`,
    `- Portfolio formed families: ${Number(summary.totalFormedFamilies) || 0}`,
    `- Portfolio formless kits: ${Number(summary.totalFormlessKits) || 0}`,
    "",
    "## Next best actions",
    "",
  ];
  if (plan.nextActions.length) {
    for (const item of plan.nextActions) {
      lines.push(
        `${item.order}. ${item.title} — ${item.action}`,
        `   Evidence: ${item.evidence}`,
      );
    }
  } else {
    lines.push("- No evidence-backed action is available yet.");
  }
  lines.push("", "## SOS dependency chain", "");
  for (const dep of plan.dependencies) {
    lines.push(
      `- ${dep.label}: ${dep.state}${dep.blockedBy ? ` (blocked by ${dep.blockedBy})` : ""}`,
    );
  }
  lines.push("", "## Capability gaps", "");
  const capabilityGaps = plan.constraints.filter((item) => item.kind === "capability_gap");
  if (!capabilityGaps.length) {
    lines.push("- None reported.");
  } else {
    for (const gap of capabilityGaps) lines.push(`- ${gap.evidence}`);
  }
  lines.push(
    "",
    "## Runtime honesty",
    "",
    "- This brief ranks deterministic evidence. AI may explain it but cannot turn a gate green.",
    "- Cross-project resource reallocation requires an ACL-safe portfolio feed.",
    "- Calendar optimization requires dated dependencies; manpower optimization requires crew/shift capacity.",
    "- Logistics optimization requires authoritative delivery, staging, and site-progress events.",
    "",
  );
  return lines.join("\n");
}
