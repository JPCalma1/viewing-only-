/**
 * Headless session-signal accumulator — the "find the signal" layer for the
 * Decide-Loop Spine (follow-up to `app/docs/UI_SDK_ADOPTION_PLAN.md`). It turns
 * the soft claim "the new UI feels better" into numbers along the three axes
 * the product actually cares about:
 *
 *   • usability       — friction per task (command-bar adoption, stage thrash)
 *   • functionality   — work done (ingests, decisions, time-to-decision, reuse)
 *   • understanding   — orientation + loop adherence (do users flow the loop?)
 *
 * This module is PURE: no DOM, no fetch, no event bus, no `Date`. It is a small
 * reducer over a stream of `record(kind, payload)` calls plus a `summary()`
 * projection. The live wiring (event bus + nanostores + command registry ->
 * record(); `window.__luxonSignals`) lives in the thin, impure binding
 * `src/signals_probe.js`, so this core stays unit-testable in isolation and
 * adds ZERO UI surface — no shell region, no drawer panel (so the
 * UI_SURFACE_INVENTORY.md §1/§2 guards are untouched).
 *
 * The clock is injected (`createSignalSession({ now })`) so all timing is
 * deterministic under test.
 */

/**
 * Canonical DFMA loop order. This is a deliberate local mirror of `STAGES` in
 * `state/stores.js`; a unit test cross-checks the two so they can never drift.
 * Keeping it local lets the pure core have no import dependency at all.
 * @type {readonly string[]}
 */
export const LOOP_ORDER = Object.freeze([
  "bring_in",
  "understand",
  "decide",
  "issue",
]);

// Cap the retained stage path so a marathon session can't grow it without
// bound. The aggregate counts (stageChanges, thrash) are tracked separately,
// so capping the path only trims the oldest navigation breadcrumbs.
const MAX_PATH = 1000;

function indexOfStage(order, stage) {
  return order.indexOf(stage);
}

function knownStages(seq, order) {
  return (Array.isArray(seq) ? seq : []).filter((s) => order.includes(s));
}

/**
 * Fraction of stage transitions that move FORWARD through the loop
 * (bring_in -> understand -> decide -> issue). 1 = perfectly on-rails;
 * 0 = every move was a backward jump. Returns null when there are fewer than
 * two known-stage entries to compare. Unknown stages are ignored, and staying
 * on the same stage is not a transition. A fresh loop iteration
 * (issue -> bring_in) counts as backward by design: this measures
 * within-iteration adherence, i.e. how much the user has to wander.
 * @param {string[]} seq
 * @param {readonly string[]} [order]
 * @returns {number|null}
 */
export function loopAdherence(seq, order = LOOP_ORDER) {
  const known = knownStages(seq, order);
  if (known.length < 2) return null;
  let forward = 0;
  let total = 0;
  for (let i = 1; i < known.length; i += 1) {
    const a = indexOfStage(order, known[i - 1]);
    const b = indexOfStage(order, known[i]);
    if (a === b) continue;
    total += 1;
    if (b > a) forward += 1;
  }
  return total === 0 ? null : forward / total;
}

/**
 * Count of backward stage transitions — a proxy for confusion / hunting.
 * @param {string[]} seq
 * @param {readonly string[]} [order]
 * @returns {number}
 */
export function stageThrash(seq, order = LOOP_ORDER) {
  const known = knownStages(seq, order);
  let thrash = 0;
  for (let i = 1; i < known.length; i += 1) {
    if (indexOfStage(order, known[i]) < indexOfStage(order, known[i - 1])) {
      thrash += 1;
    }
  }
  return thrash;
}

/**
 * Pull a release-gate status string out of either a kernel `{ state }` payload
 * or a bare state object. Returns null when no status is present.
 * @param {unknown} payload
 * @returns {string|null}
 */
function gateStatusOf(payload) {
  if (!payload || typeof payload !== "object") return null;
  const p = /** @type {Record<string, any>} */ (payload);
  const state = p.state && typeof p.state === "object" ? p.state : p;
  const status = state && state.releaseGate && state.releaseGate.status;
  return status ? String(status) : null;
}

/**
 * Create a session accumulator. Feed it with `record(kind, payload)`; read it
 * with `summary()` (the three-axis scorecard) or `raw()` (the underlying
 * tallies). `reset()` returns to a clean session.
 *
 * Recognised kinds: `command`, `stage`, `ingest`, `decision`, `dfma_state`,
 * `bid_context`, `params_saved`, `open_panel`, `reuse`, `reuse_explored`,
 * `coach_step`,
 * `coach_journey`, `workspace_open`, `workspace_connect`,
 * `workspace_files_pulled`, `workspace_files_pushed`,
 * `workspace_files_downloaded`, `workspace_revision_flagged`,
 * `workspace_reuse_surfaced`, `workspace_conflict_resolved`, `rcd_seen`.
 * Unknown kinds are
 * counted in the event total but otherwise ignored.
 *
 * @param {{ now?: () => number, order?: readonly string[] }} [opts]
 */
export function createSignalSession({ now, order = LOOP_ORDER } = {}) {
  const clock = typeof now === "function" ? now : () => Date.now();

  let startedAt;
  /** @type {Record<string, number>} */
  let counts;
  /** @type {Map<string, number>} */
  let commandsById;
  /** @type {string[]} */
  let stagePath;
  /** @type {Record<string, number|null>} */
  let marks;
  let reuseFirst;
  let reuseLast;
  let gateLast;
  let coachCompleted;
  let rcdIngested;
  let rcdStatus;
  let rcdTotalParams;

  function reset() {
    startedAt = clock();
    counts = {
      events: 0,
      commands: 0,
      commandFails: 0,
      ingest: 0,
      decision: 0,
      dfmaState: 0,
      bidContext: 0,
      paramsSaved: 0,
      openPanel: 0,
      reuseSamples: 0,
      reuseExplored: 0,
      stageChanges: 0,
      gateChanges: 0,
      coachSteps: 0,
      coachJourneys: 0,
      workspaceSessions: 0,
      workspaceConnects: 0,
      workspaceFilesPulled: 0,
      workspaceFilesPushed: 0,
      workspaceDownloads: 0,
      workspaceRevisionsFlagged: 0,
      workspaceReuseHits: 0,
      workspaceStepReuse: 0,
      workspaceConflictsResolved: 0,
      autonomyProposed: 0,
      autonomyAccepted: 0,
      autonomySteered: 0,
      rcdSeen: 0,
    };
    commandsById = new Map();
    stagePath = [];
    marks = {
      firstAction: null,
      firstDecision: null,
      firstStageChange: null,
      firstIngest: null,
      firstCoachStep: null,
      firstWorkspaceOpen: null,
      firstAutonomyProposal: null,
      firstRcdSeen: null,
    };
    reuseFirst = null;
    reuseLast = null;
    gateLast = null;
    coachCompleted = false;
    rcdIngested = false;
    rcdStatus = "";
    rcdTotalParams = 0;
  }
  reset();

  function markAction(at) {
    if (marks.firstAction == null) marks.firstAction = at;
  }

  function record(kind, payload) {
    const k = String(kind == null ? "" : kind).trim();
    if (!k) return;
    const at = clock();
    counts.events += 1;
    switch (k) {
      case "command": {
        counts.commands += 1;
        const id =
          payload && payload.id != null ? String(payload.id) : "(unknown)";
        commandsById.set(id, (commandsById.get(id) || 0) + 1);
        if (payload && payload.ok === false) counts.commandFails += 1;
        markAction(at);
        break;
      }
      case "stage": {
        const stage =
          payload && payload.stage != null ? String(payload.stage) : "";
        if (!stage) break;
        const last = stagePath.length ? stagePath[stagePath.length - 1] : null;
        if (last == null) {
          // First observation is the loop origin, not a navigation.
          stagePath.push(stage);
        } else if (stage !== last) {
          stagePath.push(stage);
          if (stagePath.length > MAX_PATH) stagePath.shift();
          counts.stageChanges += 1;
          if (marks.firstStageChange == null) marks.firstStageChange = at;
          markAction(at);
        }
        break;
      }
      case "ingest": {
        counts.ingest += 1;
        if (marks.firstIngest == null) marks.firstIngest = at;
        markAction(at);
        break;
      }
      case "decision": {
        counts.decision += 1;
        if (marks.firstDecision == null) marks.firstDecision = at;
        markAction(at);
        break;
      }
      case "dfma_state": {
        counts.dfmaState += 1;
        const status = gateStatusOf(payload);
        if (status && status !== gateLast) counts.gateChanges += 1;
        if (status) gateLast = status;
        break;
      }
      case "bid_context":
        counts.bidContext += 1;
        break;
      // First-run coach (one topic per kind, so the payload shape is irrelevant).
      // A completed coach step is the operator engaging with the loop, so it
      // counts as a real orientation action.
      case "coach_step": {
        counts.coachSteps += 1;
        if (marks.firstCoachStep == null) marks.firstCoachStep = at;
        markAction(at);
        break;
      }
      case "coach_journey": {
        counts.coachJourneys += 1;
        if (payload && payload.aborted === false) coachCompleted = true;
        break;
      }
      // Integration workspace (Workspace journey). One topic per kind; for file
      // moves the payload's `count` (default 1) tallies how much actually moved.
      // Opening/connecting a workspace and pulling files are real actions.
      case "workspace_open": {
        counts.workspaceSessions += 1;
        if (marks.firstWorkspaceOpen == null) marks.firstWorkspaceOpen = at;
        markAction(at);
        break;
      }
      case "workspace_connect": {
        counts.workspaceConnects += 1;
        markAction(at);
        break;
      }
      case "workspace_files_pulled": {
        const n = Number(payload && payload.count);
        counts.workspaceFilesPulled += Number.isFinite(n) && n > 0 ? n : 1;
        markAction(at);
        break;
      }
      case "workspace_files_pushed": {
        const n = Number(payload && payload.count);
        counts.workspaceFilesPushed += Number.isFinite(n) && n > 0 ? n : 1;
        markAction(at);
        break;
      }
      case "workspace_files_downloaded": {
        const n = Number(payload && payload.count);
        counts.workspaceDownloads += Number.isFinite(n) && n > 0 ? n : 1;
        markAction(at);
        break;
      }
      // Document-control depth (Alt A): revision awareness, parts-bank reuse,
      // and conflict resolution on write-back. These prove the deeper lineage
      // orchestration ran, not just that bytes moved.
      case "workspace_revision_flagged": {
        const n = Number(payload && payload.count);
        counts.workspaceRevisionsFlagged += Number.isFinite(n) && n > 0 ? n : 1;
        break;
      }
      case "workspace_reuse_surfaced": {
        const n = Number(payload && payload.count);
        counts.workspaceReuseHits += Number.isFinite(n) && n > 0 ? n : 1;
        // STEP-ready reuse: pulled parts that already have a fabrication STEP
        // on file (the parts bank aiding STEP creation by avoiding a rebuild).
        const s = Number(payload && payload.stepReady);
        if (Number.isFinite(s) && s > 0) counts.workspaceStepReuse += s;
        break;
      }
      case "workspace_conflict_resolved": {
        counts.workspaceConflictsResolved += 1;
        markAction(at);
        break;
      }
      // Runtime Autonomy: the engine proposing a next-best action, and the
      // operator accepting it. The proposed/accepted ratio is the headline
      // "is the loop runtime-driven?" signal. A proposal is the engine's move,
      // not the operator's, so it does NOT mark a user action; accepting one
      // does.
      case "autonomy_proposed": {
        counts.autonomyProposed += 1;
        if (marks.firstAutonomyProposal == null) marks.firstAutonomyProposal = at;
        break;
      }
      case "autonomy_accepted": {
        counts.autonomyAccepted += 1;
        markAction(at);
        break;
      }
      case "autonomy_steered": {
        // Navigate auto-steer — engine opened a surface; not a human accept.
        counts.autonomySteered += 1;
        break;
      }
      // RCD baseline: the publish advertised a real project baseline
      // (`readRcd().present`). Proves the runtime loop is grounded in ingested RCD.
      case "rcd_seen": {
        counts.rcdSeen += 1;
        if (marks.firstRcdSeen == null) marks.firstRcdSeen = at;
        if (!rcdIngested) {
          rcdIngested = true;
          if (payload && typeof payload === "object") {
            rcdStatus = payload.status != null ? String(payload.status) : "";
            const tp = Number(payload.totalParams);
            rcdTotalParams = Number.isFinite(tp) && tp >= 0 ? tp : 0;
          }
        }
        break;
      }
      case "params_saved":
        counts.paramsSaved += 1;
        break;
      case "open_panel":
        counts.openPanel += 1;
        markAction(at);
        break;
      case "reuse": {
        const v = Number(payload && payload.value);
        if (Number.isFinite(v)) {
          counts.reuseSamples += 1;
          if (reuseFirst == null) reuseFirst = v;
          reuseLast = v;
        }
        break;
      }
      // Reuse-galaxy engagement: the operator deliberately inspected a
      // manufacturable type. A real "understand the reuse landscape" action,
      // so it marks an action and counts toward functionality engagement.
      case "reuse_explored": {
        counts.reuseExplored += 1;
        markAction(at);
        break;
      }
      default:
        break;
    }
  }

  function topCommands(n = 5) {
    return [...commandsById.entries()]
      .map(([id, count]) => ({ id, count }))
      .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
      .slice(0, n);
  }

  function rel(mark) {
    return mark == null ? null : Math.max(0, mark - startedAt);
  }

  function summary() {
    const reuseDelta =
      reuseFirst != null && reuseLast != null ? reuseLast - reuseFirst : null;
    return {
      startedAt,
      durationMs: Math.max(0, clock() - startedAt),
      events: counts.events,
      usability: {
        commandRuns: counts.commands,
        commandFails: counts.commandFails,
        topCommands: topCommands(),
        stageChanges: counts.stageChanges,
        stageThrash: stageThrash(stagePath, order),
      },
      functionality: {
        ingest: counts.ingest,
        decisions: counts.decision,
        // Snapshots opened (bid:context_changed) — the "open the model + cost
        // table" beat of the loop, surfaced so the journey scorecard can prove
        // a real snapshot was opened, not just files staged.
        bidContextOpens: counts.bidContext,
        timeToFirstDecisionMs: rel(marks.firstDecision),
        reuseRatio: {
          first: reuseFirst,
          last: reuseLast,
          delta: reuseDelta,
          samples: counts.reuseSamples,
        },
        // Reuse-galaxy types the operator inspected this session (engagement
        // with the M_t-reduction landscape), distinct from the reuse KPI above.
        reuseExplored: counts.reuseExplored,
        gate: gateLast,
        gateChanges: counts.gateChanges,
      },
      understanding: {
        orientationMs: rel(marks.firstAction),
        timeToFirstStageChangeMs: rel(marks.firstStageChange),
        loopAdherence: loopAdherence(stagePath, order),
        // Coached onboarding: how far the guided run got, and how fast it
        // engaged. With the journey driving the real loop topics, comparing a
        // summary before vs after a coached run shows the funnel move.
        coachSteps: counts.coachSteps,
        coachJourneys: counts.coachJourneys,
        coachCompleted,
        timeToFirstCoachStepMs: rel(marks.firstCoachStep),
        // Last 40 breadcrumbs keep the console line readable; raw() has all.
        stagePath: stagePath.slice(-40),
      },
      // Workspace integration coverage — proves the SharePoint -> Luxon path
      // actually moved bytes both ways, alongside the three classic axes. The
      // end-of-journey scorecard reads these to grade the orchestration.
      workspace: {
        sessionOpens: counts.workspaceSessions,
        connected: counts.workspaceConnects > 0,
        connects: counts.workspaceConnects,
        filesPulled: counts.workspaceFilesPulled,
        filesPushed: counts.workspaceFilesPushed,
        downloads: counts.workspaceDownloads,
        timeToFirstWorkspaceMs: rel(marks.firstWorkspaceOpen),
        // Document-control depth: stale revisions caught, parts-bank reuse
        // surfaced, and send-back conflicts resolved.
        revisionsFlagged: counts.workspaceRevisionsFlagged,
        reuseHits: counts.workspaceReuseHits,
        stepReuseReady: counts.workspaceStepReuse,
        conflictsResolved: counts.workspaceConflictsResolved,
      },
      // Runtime Autonomy — how runtime-driven the session was: how often the
      // engine proposed a next-best action and how often the operator acted on
      // it. `acceptanceRate` is null until the engine has proposed at least
      // once (avoids a misleading 0/0 = 0).
      autonomy: {
        proposed: counts.autonomyProposed,
        accepted: counts.autonomyAccepted,
        steered: counts.autonomySteered,
        acceptanceRate:
          counts.autonomyProposed > 0
            ? counts.autonomyAccepted / counts.autonomyProposed
            : null,
        timeToFirstProposalMs: rel(marks.firstAutonomyProposal),
      },
      // RCD baseline — whether a real project baseline was ingested so the
      // runtime loop is grounded in official reference-condition data.
      rcd: {
        ingested: rcdIngested,
        status: rcdStatus,
        totalParams: rcdTotalParams,
        timeToFirstIngestMs: rel(marks.firstRcdSeen),
      },
    };
  }

  function raw() {
    return {
      startedAt,
      counts: { ...counts },
      commandsById: Object.fromEntries(commandsById),
      stagePath: stagePath.slice(),
      marks: { ...marks },
      reuse: { first: reuseFirst, last: reuseLast },
      gate: gateLast,
      coachCompleted,
      rcdIngested,
      rcdStatus,
      rcdTotalParams,
    };
  }

  return { record, summary, raw, reset, order };
}
