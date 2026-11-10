import { isSosPatternGreen } from "./sos_doctrine.js";
import { openGravityWants, gravityWantMeta, pullReadings } from "./fff_gravity.js";
import { onmFamilyOwed } from "./day_one_parts_evidence.js";

/**
 * Next-best-action planner — the runtime "brain" of the Decide-Loop Spine.
 *
 * This is the first slice of Runtime Autonomy: the move from a *user-driven*
 * loop (operator guesses what to do, clicks connect → pull → review → run a
 * lane) to a *runtime-driven* one (the engine computes the loop's next move and
 * routes the operator to the right stage). It answers one question — "given the
 * live posture, what is the single best next action, and which spine stage does
 * it live in?" — and ranks the rest behind it.
 *
 * Doctrine (mirrors `state/signals.js` + `dfma_coordination_kernel.js`):
 *   • PURE + deterministic. No DOM, no fetch, no event bus. The clock is the
 *     only ambient input and it is injectable (`opts.now`) for tests.
 *   • READ-ONLY over existing derived state. It consumes the DFMA kernel
 *     snapshot (`releaseGate`, `lanes`, `laneIssues`, `signals`), the reuse
 *     ratio KPI, the optional session-signals summary, and — when a project
 *     carries one — an optional RCD descriptor. It owns no new source of truth.
 *   • ADVISORY. It proposes; it never applies. Nothing here mutates STEP/IFC,
 *     runs a lane, or accepts a proposal. The human still gates at the stage it
 *     points to. This is why it can drive the loop without a GPU and without
 *     auto-apply.
 *   • ADDITIVE inputs. Every input is optional; missing data shrinks the plan
 *     rather than breaking it. New inputs (RCD, session signals, workspace
 *     depth) light up more actions without changing the contract.
 *
 * The spine reads the plan through a nanostores `computed` (`state/stores.js`)
 * and renders the top action as a "Next" affordance in its chrome — no new
 * shell region or drawer panel (`ui_surface_budget.spec.js` stays green).
 *
 * @typedef {"bring_in"|"understand"|"decide"|"issue"} SpineStage
 * @typedef {"act"|"warn"|"info"|"ready"} ActionSeverity
 *
 * @typedef {object} NextAction
 * @property {string} id           Stable, dedupe-able identifier.
 * @property {SpineStage} stage    The spine stage this action lives in.
 * @property {number} priority     Higher = address sooner (reactive blockers
 *                                 outrank proactive opportunities).
 * @property {ActionSeverity} severity  Drives the spine pill tone.
 * @property {string} title        Short imperative ("Resolve release gate").
 * @property {string} detail       One-line rationale for the hint/tooltip.
 * @property {string|null} command Optional canonical command id to run on
 *                                 activate (e.g. "openManufacturing"); the command
 *                                 itself routes the stage + opens the surface.
 * @property {"dfma"|"funnel"|"reuse"|"runtime"|"rcd"|"workspace"|"loop"|"onm"|"vendor"|"fff"} source
 *
 * @typedef {object} NextActionPlan
 * @property {number} generatedAt
 * @property {NextAction[]} actions  Ranked, highest priority first.
 * @property {NextAction|null} top   `actions[0]` or null when the loop is clean.
 * @property {boolean} clear         true when there is nothing to do next.
 */

/** Canonical loop order — a local mirror of `STAGES` (cross-checked by a test). */
export const PLANNER_LOOP_ORDER = Object.freeze([
  "bring_in",
  "understand",
  "decide",
  "issue",
]);

const STAGE_RANK = Object.freeze(
  PLANNER_LOOP_ORDER.reduce((acc, s, i) => {
    acc[s] = i;
    return acc;
  }, /** @type {Record<string, number>} */ ({})),
);

/** Tunable thresholds; injectable so a project/pilot can retune without a fork. */
export const DEFAULT_THRESHOLDS = Object.freeze({
  // I_s / M_t target — the platform's headline reuse KPI. Below this, the
  // engine nudges toward a consolidation pass. Mirrors the DFMA objective doc.
  reuseRatioTarget: 3,
});

/**
 * Routing + priority for each kernel lane-issue category. Reactive blockers
 * (a failing gate, a failing lane) always outrank proactive opportunities, so
 * their priorities live in the 76–100 band. `command` is a canonical spine
 * command id (registered by `spine_commands.js`) that routes + opens in one go.
 */
const ISSUE_ROUTING = Object.freeze({
  // Employee clearance → Platform Command (problem board). Founder sign-off
  // stays on openGovernance via Menu / Decide — not the day-to-day Next CTA.
  release_gate_no_go: { stage: "issue", command: "openManufacturing", bump: 10 },
  human_override_required: { stage: "issue", command: "openManufacturing", bump: 8 },
  lane_failure: { stage: "issue", command: "openManufacturing", bump: 2 },
  step_quality_below_threshold: { stage: "issue", command: "openManufacturing", bump: 0 },
  fabrication_linkage_incomplete: { stage: "issue", command: "openManufacturing", bump: 0 },
  // Catalog/link gaps belong on Vendor Links, not Governance.
  procurement_match_low: { stage: "decide", command: "openVendorLinks", bump: 0 },
  // A stale poll means we can't trust anything downstream — reconnect at the
  // gateway (Settings) before acting on numbers that may be wrong.
  orchestrator_poll_failed: { stage: "bring_in", command: "openSettings", bump: 6 },
});

const DEFAULT_ISSUE_ROUTING = Object.freeze({
  stage: "issue",
  command: "openManufacturing",
  bump: 0,
});

/** SOS ladder bump (near release). Mirrors runtime_advisor._SOS_LADDER_BUMP. */
const SOS_LADDER_BUMP = 9;

/**
 * First-failing-rung routing for live SOS Next. Keys match
 * `sos_doctrine.extractSosFromReadinessRows` rung names.
 */
const SOS_RUNG_ROUTING = Object.freeze([
  { key: "parts", stage: "bring_in", command: "openVersions", label: "SOS ① Parts" },
  {
    key: "pattern_family",
    stage: "understand",
    command: "openLoopMonitor",
    label: "SOS ② Pattern family",
  },
  {
    key: "compound_step",
    stage: "understand",
    command: "openOnm",
    label: "SOS ③ Compound STEP",
  },
  {
    key: "rcd_site_instances",
    stage: "understand",
    command: "openRcd",
    label: "SOS ④ Site instances",
  },
  {
    key: "production",
    stage: "understand",
    command: "openStepLibrary",
    label: "SOS ⑤ Production",
  },
]);

/** Vendor climb rung → spine command (below SOS priority band). */
const VENDOR_RUNG_ROUTING = Object.freeze([
  {
    key: "identity",
    stage: "bring_in",
    command: "openVendorCatalog",
    label: "Vendor ① Identity",
    priority: 55,
  },
  {
    key: "accredited",
    stage: "bring_in",
    command: "openVendorCatalog",
    label: "Vendor ② Accreditation",
    priority: 53,
  },
  {
    key: "catalog_ingested",
    stage: "bring_in",
    command: "openVendorCatalog",
    label: "Vendor ③ Catalog ingest",
    priority: 52,
  },
  {
    key: "product_part_links",
    stage: "decide",
    command: "openVendorLinks",
    label: "Vendor ④ Product↔part links",
    priority: 51,
  },
  {
    key: "priced_ready",
    stage: "issue",
    command: "openProcurement",
    label: "Vendor ⑤ Priced for PO",
    priority: 46,
  },
]);

/**
 * Proactive vendor-climb action from the light catalog probe.
 * Priority stays in the 45–55 band so SOS / release gates outrank it.
 * @param {object|null|undefined} vendorClimb
 * @returns {NextAction|null}
 */
function vendorClimbAction(vendorClimb) {
  if (!vendorClimb || typeof vendorClimb !== "object") return null;
  const status = String(vendorClimb.status || "").trim().toLowerCase();
  if (status !== "fail" && status !== "warning") return null;
  const rungs =
    vendorClimb.rungs && typeof vendorClimb.rungs === "object" ? vendorClimb.rungs : {};

  for (const want of ["fail", "warning"]) {
    for (const route of VENDOR_RUNG_ROUTING) {
      const row = rungs[route.key];
      if (!row || typeof row !== "object") continue;
      const rs = String(row.status || "").trim().toLowerCase();
      if (rs !== want) continue;
      const verb = want === "fail" ? "Resolve" : "Review";
      return {
        id: `vendor:climb:${route.key}`,
        stage: /** @type {any} */ (route.stage),
        priority: route.priority,
        severity: want === "fail" ? "warn" : "info",
        title: `${verb} ${route.label}`,
        detail:
          String(row.notes || "").trim() ||
          String(vendorClimb.notes || "").trim() ||
          `Vendor climb needs attention at ${route.label}.`,
        command: vendorClimb.disabled ? "openSettings" : route.command,
        source: "vendor",
      };
    }
  }
  return null;
}

function severityToTone(severity) {
  return severity === "error" ? "act" : "warn";
}

function num(v) {
  // Treat absent values as null, not 0 — `Number(null)` is 0, which would
  // otherwise fire "below target" opportunities on a fresh (unset) KPI.
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function hasBidContext(ctx) {
  if (!ctx || typeof ctx !== "object") return false;
  return Boolean(String(ctx.project || "").trim() || String(ctx.bid || "").trim());
}

/**
 * Parse compound STEP status from ONM bridge notes.
 * `bound_ref` before `bound` — substring trap.
 * @param {string} notes
 * @returns {"bound_ref"|"bound"|"pending_emit"|""}
 */
function compoundStatusFromNotes(notes) {
  const n = String(notes || "").toLowerCase();
  if (n.includes("compound=bound_ref")) return "bound_ref";
  if (n.includes("compound=bound")) return "bound";
  if (n.includes("compound step bound") && !n.includes("bound_ref")) return "bound";
  if (n.includes("compound=pending_emit")) return "pending_emit";
  return "";
}

/**
 * Reactive SOS ladder blocker from dfma.sosLadder (live Next parity with
 * runtime_advisor._sos_ladder_action).
 * @param {object|null|undefined} sosLadder
 * @returns {NextAction|null}
 */
function sosLadderAction(sosLadder) {
  if (!sosLadder || typeof sosLadder !== "object") return null;
  const status = String(sosLadder.status || "").trim().toLowerCase();
  if (status !== "fail" && status !== "warning") return null;
  const isError = status === "fail";
  const base = isError ? 90 : 76;
  const verb = isError ? "Resolve" : "Review";
  const detail =
    String(sosLadder.notes || "").trim() || `SOS ladder is ${status}.`;
  const rungs =
    sosLadder.rungs && typeof sosLadder.rungs === "object" ? sosLadder.rungs : {};

  for (const want of ["fail", "warning"]) {
    for (const route of SOS_RUNG_ROUTING) {
      const row = rungs[route.key];
      if (!row || typeof row !== "object") continue;
      const rs = String(row.status || "").trim().toLowerCase();
      if (rs !== want) continue;
      return {
        id: "gate:sos:sos_ladder_status",
        stage: route.stage,
        priority: base + SOS_LADDER_BUMP,
        severity: isError ? "act" : "warn",
        title: `${verb} ${route.label}`,
        detail: String(row.notes || "").trim() || detail,
        command: route.command,
        source: "dfma",
      };
    }
  }

  // No rung evidence — stay upstream (Versions), never jump to ONM.
  return {
    id: "gate:sos:sos_ladder_status",
    stage: "bring_in",
    priority: base + SOS_LADDER_BUMP,
    severity: isError ? "act" : "warn",
    title: `${verb} SOS ladder`,
    detail,
    command: "openVersions",
    source: "dfma",
  };
}

/**
 * Build the reactive action set from the kernel's already-derived lane issues.
 * We consume `dfma.laneIssues` (the kernel attaches it to every snapshot) so we
 * inherit its dedupe/threshold vocabulary instead of re-deriving it here.
 * @param {object|null} dfma
 * @returns {NextAction[]}
 */
function reactiveActions(dfma) {
  const issues = dfma && Array.isArray(dfma.laneIssues) ? dfma.laneIssues : [];
  const out = [];
  for (const issue of issues) {
    if (!issue || typeof issue !== "object") continue;
    const category = String(issue.category || "").trim();
    const severity = issue.severity === "error" ? "error" : "warning";
    const routing = ISSUE_ROUTING[category] || DEFAULT_ISSUE_ROUTING;
    const base = severity === "error" ? 90 : 76;
    const laneId = issue.laneId ? String(issue.laneId) : "";
    out.push({
      id: `dfma:${category || "lane"}:${laneId || "_"}`,
      stage: routing.stage,
      priority: base + routing.bump,
      severity: severityToTone(severity),
      title: titleForIssue(category, severity),
      detail: String(issue.message || titleForIssue(category, severity)),
      command: routing.command,
      source: "dfma",
    });
  }
  const sosAct = sosLadderAction(dfma?.sosLadder);
  if (sosAct) out.push(sosAct);
  return out;
}

function titleForIssue(category, severity) {
  switch (category) {
    case "release_gate_no_go":
      return "Clear release gate — Approve in Withdraw";
    case "human_override_required":
      return "Clear release gate — Approve in Withdraw";
    case "step_quality_below_threshold":
      return severity === "error" ? "Fix STEP linkage (critical)" : "Review STEP linkage";
    case "fabrication_linkage_incomplete":
      return "Complete fabrication linkage";
    case "procurement_match_low":
      return "Improve procurement matching";
    case "orchestrator_poll_failed":
      return "Reconnect the orchestrator";
    case "lane_failure":
      return "Investigate the failing lane";
    default:
      return severity === "error" ? "Resolve a blocking issue" : "Review a warning";
  }
}

/**
 * Build the proactive opportunity set — the moves that advance the loop even
 * when nothing is failing. These sit below reactive blockers (priority < 76).
 * @param {object} input
 * @param {object} thresholds
 * @returns {NextAction[]}
 */
function proactiveActions(
  {
    dfma,
    reuseRatio,
    signals,
    bidContext,
    rcd,
    canApprove: canApproveFlag,
    vendorClimb,
    fffStreams,
    fffPatternGreen,
  },
  thresholds,
) {
  const out = [];
  const loaded = Boolean(dfma) || hasBidContext(bidContext);

  // Vendor climb waits until a bid is open. A dfma snapshot with no bid is still cold.
  if (hasBidContext(bidContext)) {
    const vAct = vendorClimbAction(vendorClimb);
    if (vAct) out.push(vAct);
  }

  // Cold start (nothing loaded): planner stays empty. runtime_waiting_on
  // owns the one yellow GPS to Versions — do not also emit funnel:start.

  // A bid is open but nothing has been ingested this session → push toward the
  // first ingest. Driven by the optional session-signals summary; dormant (and
  // harmless) until signals are wired into the live recompute.
  const ingest = num(signals?.functionality?.ingest);
  if (loaded && ingest === 0) {
    out.push({
      id: "funnel:ingest",
      stage: "bring_in",
      priority: 64,
      severity: "info",
      title: "Add your drawings & BOQ",
      detail: "A bid is open but nothing is ingested yet — bring files into the loop.",
      command: "addData",
      source: "funnel",
    });
  }

  // RCD baseline (optional, doctrine-aware): only fires when a caller supplies
  // an RCD descriptor. Keeps RCD as opt-in until the per-project baseline ships.
  if (rcd && typeof rcd === "object") {
    const status = String(rcd.approvalStatus || "").trim().toLowerCase();
    if (status && status !== "approved") {
      // canApprove here means "can author SOS RCD" (operator+ after demotion).
      const canAuthor = canApproveFlag !== false;
      out.push({
        id: "rcd:approve",
        stage: "understand",
        priority: canAuthor ? 60 : 55,
        severity: canAuthor ? "warn" : "info",
        title: canAuthor
          ? "Author / approve the project RCD"
          : "Open RCD (operator must author)",
        detail: canAuthor
          ? "Runtime authorship — set the baseline; audit keeps the actor trail."
          : "You can review the RCD — an operator must author or approve it.",
        command: "openRcd",
        source: "rcd",
      });
    }
    const unreviewed = num(rcd.unreviewedAssumptions);
    if (unreviewed && unreviewed > 0) {
      out.push({
        id: "rcd:assumptions",
        stage: "understand",
        priority: 45,
        severity: "info",
        title: `Review ${unreviewed} RCD assumption${unreviewed === 1 ? "" : "s"}`,
        detail: "Non-typical conditions are awaiting a recommended-reference sign-off.",
        command: "openRcd",
        source: "rcd",
      });
    }
  }

  // Pending fabrication artifacts → generate/relink STEP logic. Read from the
  // kernel snapshot's signals so it works off live posture alone. Detail
  // clearance — Platform Command, not leftover Governance.
  const stepPending = num(dfma?.signals?.stepArtifactsPending);
  if (stepPending && stepPending > 0) {
    out.push({
      id: "funnel:step_pending",
      stage: "issue",
      priority: 54,
      severity: "info",
      title: `Generate fabrication logic (${stepPending} pending)`,
      detail: `${stepPending} component${stepPending === 1 ? "" : "s"} await a STEP handoff.`,
      command: "openManufacturing",
      source: "funnel",
    });
  }

  // FFF gravity (FFF_GRAVITY.md): the strongest attractor want, one
  // proactive move. Pattern gate is skipped here — the SOS lanes already
  // own that voice (one Do this, never a duplicate). Counts, never a %.
  // ADDITIVE input (planner stays pure): the caller passes the cached
  // formed_formless streams; missing input shrinks the plan.
  if (fffStreams != null && typeof fffStreams === "object") {
    const fffPg =
      fffPatternGreen != null
        ? Boolean(fffPatternGreen)
        : isSosPatternGreen(dfma?.sosLadder);
    const g = pullReadings(fffStreams, { patternGreen: fffPg });
    // Pattern gate is skipped — SOS already owns that voice (one Do this).
    // The next strongest want still speaks so Fix/Formless vacuum is not muted.
    const strongestId = openGravityWants(fffStreams, { patternGreen: fffPg }).find(
      (id) => id !== "fff:pattern_gate",
    );
    const strongest = strongestId ? gravityWantMeta(strongestId) : null;
    if (strongest) {
      const gCommand =
        strongest.panelId === "rcd"
          ? "openRcd"
          : strongest.panelId === "data"
            ? "openManufacturing"
            : "openLoopMonitor";
      out.push({
        id: `gravity:${strongest.id}`,
        stage: "understand",
        priority: 48,
        severity: "info",
        title: `FFF pull — ${strongest.label}`,
        detail: `Gravity: Form ${g.form.count} · Formless ${g.formless.count} · Fix ${g.fix.count} open want(s) — strongest first, fill it and the pull drops.`,
        command: gCommand,
        source: "fff",
      });
    }
  }

  // Reuse I_s/M_t is a manufacturing + climb *reading* (crystallization /
  // EA). It is not GPS — Pattern green is Loop Monitor state. Do not emit
  // reuse:raise as What's next / PATH AHEAD.

  // ONM bridge (SOS ②→③) — only after pattern family is green. Absolute upstream:
  // never nudge ONM/compound while ①/② are still open.
  const onm = dfma?.sosLadder?.onmBridge;
  const onmVal = String(onm?.value || "").trim().toLowerCase();
  const onmNotesRaw = String(onm?.notes || "").trim();
  const onmNotes = onmNotesRaw.toLowerCase();
  const patternGreen = isSosPatternGreen(dfma?.sosLadder);
  if (onmNotes.includes("pending_publish") || onmNotes.includes("part_index")) {
    out.push({
      id: "onm:publish_parts",
      stage: "bring_in",
      priority: 49,
      severity: "info",
      title: "Publish so part_index feeds ONM Y tags",
      detail:
        onmNotesRaw ||
        "ONM Y-tag assign needs published part_type_id values — open Versions and publish this bid first.",
      command: "openVersions",
      source: "onm",
    });
  }
  // Silent unless a family is owed (draft / filled / SOS ③ fail).
  // design / remind = advisory only — not a yellow hop.
  if (patternGreen && onmVal === "draft" && onmFamilyOwed({ sosLadder: dfma?.sosLadder })) {
    out.push({
      id: "onm:design",
      stage: "understand",
      priority: 48,
      severity: "info",
      title: "Family draft open — Bind once when owed",
      detail:
        onmNotesRaw ||
        "A family draft is open. Bind once if the same kit repeats; skip if parts are one-offs.",
      command: "openOnm",
      source: "onm",
    });
  } else if (patternGreen && onmVal === "filled") {
    const cstat = compoundStatusFromNotes(onmNotesRaw);
    if (cstat === "bound_ref") {
      out.push({
        id: "onm:publish_preview",
        stage: "bring_in",
        priority: 47,
        severity: "info",
        title: "Publish so family STEP previews land",
        detail:
          onmNotesRaw ||
          "Compound STEP is a published-part alias (bound_ref) — publish so STEP→glTF previews land, then place RCD².",
        command: "openVersions",
        source: "onm",
      });
    } else if (cstat === "bound") {
      const si = rcd?.siteInstances;
      const authored =
        si && typeof si === "object"
          ? Boolean(si.authored) || (num(si.count) || 0) > 0
          : false;
      // China pilot: when ready_count is present, raw authored rows must not greenwash.
      const readyRaw =
        si && typeof si === "object" ? si.ready_count ?? si.readyCount : null;
      const readyReported = readyRaw != null && readyRaw !== "";
      const readyN = readyReported ? num(readyRaw) || 0 : null;
      if (!authored) {
        out.push({
          id: "onm:place",
          stage: "understand",
          priority: 47,
          severity: "info",
          title: "Place family STEP (RCD²) after compound bind",
          detail:
            onmNotesRaw ||
            "Compound STEP bound — Understand → RCD for site instances / terminations.",
          command: "openRcd",
          source: "onm",
        });
      } else if (readyN === 0) {
        out.push({
          id: "onm:place",
          stage: "understand",
          priority: 47,
          severity: "info",
          title: "Finish RCD² terminations (ready count is 0)",
          detail:
            onmNotesRaw ||
            "RCD² rows exist but are not ready — fill family/layout/repetition/terminations (or na + reason).",
          command: "openRcd",
          source: "onm",
        });
      }
    } else {
      out.push({
        id: "onm:emit",
        stage: "understand",
        priority: 47,
        severity: "info",
        title: "Bind compound STEP path on the filled ONM",
        detail:
          onmNotesRaw ||
          "ONM cells are filled — Bind compound STEP path (reuse a published part STEP; no invented geometry).",
        command: "openOnm",
        source: "onm",
      });
    }
  }

  // Workspace round-trip: files were pulled in but nothing has gone back out.
  // Optional (session-signals driven); dormant until signals are wired.
  const ws = signals?.workspace;
  if (ws && typeof ws === "object") {
    const pulled = num(ws.filesPulled) || 0;
    const pushed = num(ws.filesPushed) || 0;
    const downloads = num(ws.downloads) || 0;
    if (pulled > 0 && pushed === 0 && downloads === 0) {
      out.push({
        id: "workspace:send_back",
        stage: "issue",
        priority: 30,
        severity: "info",
        title: "Send results back to the workspace",
        detail: "Pulled files have been processed but nothing has been issued back yet.",
        command: "openDeliverables",
        source: "workspace",
      });
    }
  }

  return out;
}

/**
 * Compute the ranked next-action plan from the live runtime posture.
 *
 * @param {object} [input]
 * @param {object|null} [input.dfma]        DFMA kernel snapshot (`getCurrent()`).
 * @param {number|null} [input.reuseRatio]  Reuse KPI (I_s / M_t).
 * @param {object|null} [input.signals]     Session-signals `summary()` (optional).
 * @param {object|null} [input.bidContext]  `{ project, bid }` (optional).
 * @param {object|null} [input.rcd]         RCD descriptor (optional, doctrine).
 * @param {boolean} [input.canApprove]      When false, RCD author copy is
 *                                         honest for viewers (operators author).
 * @param {object|null} [input.vendorClimb] Vendor climb probe snapshot (optional).
 * @param {object} [opts]
 * @param {() => number} [opts.now]         Injectable clock.
 * @param {object} [opts.thresholds]        Threshold overrides.
 * @returns {NextActionPlan}
 */
export function planNextActions(input = {}, opts = {}) {
  const now = typeof opts.now === "function" ? opts.now : () => Date.now();
  const thresholds = { ...DEFAULT_THRESHOLDS, ...(opts.thresholds || {}) };

  const reactive = reactiveActions(input.dfma);
  const proactive = proactiveActions(
    { ...input, canApprove: input.canApprove !== false },
    thresholds,
  );

  // Merge + dedupe by id (first writer wins; reactive is built first).
  const byId = new Map();
  for (const a of [...reactive, ...proactive]) {
    if (a && a.id && !byId.has(a.id)) byId.set(a.id, a);
  }
  const actions = [...byId.values()].sort(compareActions);

  return {
    generatedAt: now(),
    actions,
    top: actions.length ? actions[0] : null,
    clear: actions.length === 0,
  };
}

/**
 * Deterministic ranking: priority desc, then loop-order (earlier stage first
 * on ties so the operator is pulled toward the front of the loop), then id.
 *
 * FP-5: the server advisor (`runtime_advisor.plan_next_actions`) ranks by
 * (priority desc, id) — it omits this stage-order tie-break because its ids are
 * gate-scoped. Shared invariants (routing, priority bands) are parity-tested
 * in `test_fp5_next_action_parity.py`. reuse:raise is not GPS.
 * @param {NextAction} a
 * @param {NextAction} b
 */
export function compareActions(a, b) {
  if (b.priority !== a.priority) return b.priority - a.priority;
  const ra = STAGE_RANK[a.stage] ?? 99;
  const rb = STAGE_RANK[b.stage] ?? 99;
  if (ra !== rb) return ra - rb;
  return String(a.id).localeCompare(String(b.id));
}
