/**
 * Headless axonometric-cadence accumulator — the measurable answer to
 * "how do you measure axonometric coordination capability in teams here?".
 *
 * Before this module the ortho (axonometric) toggle was an *unmeasured*
 * viewing preference: it flipped the camera and wrote resume-state, but
 * published nothing and scored nothing. This core turns the axonometric view
 * from a preference into a measurable CADENCE — the discipline of verifying in
 * a true-to-scale, parallel-projection view *before* committing a decision or
 * moving a release gate.
 *
 * It separates the three things that were previously conflated:
 *
 *   • behaviour     — do teams actually enter ortho? (toggles, dwell, share)
 *   • outcome-link  — were decisions / gate movements made WHILE in ortho?
 *                     (the "ortho-at-commit" discipline ratio)
 *   • cadence       — a single 0..1 strength + letter grade per role, so the
 *                     soft claim "this team coordinates well in axonometric"
 *                     becomes a defensible number.
 *
 * This module is PURE: no DOM, no fetch, no event bus, no `Date`. It is a small
 * reducer over a stream of `record(kind, payload)` calls plus a `summary()`
 * projection, in the exact spirit of `state/signals.js`. The live wiring (event
 * bus -> record(); `window.__luxonAxoCadence`) lives in the thin, impure
 * binding `src/axonometric_cadence_probe.js`, so this core stays fully
 * unit-testable in isolation and adds ZERO UI surface (no shell region, no
 * drawer panel — the UI_SURFACE_INVENTORY.md guards are untouched).
 *
 * The clock is injected (`createAxonometricCadence({ now })`) so all timing is
 * deterministic under test.
 */

export const PERSPECTIVE = "perspective";
export const ORTHO = "ortho";

/** Default role bucket when the caller can't resolve a role. */
const UNKNOWN_ROLE = "unknown";

function normProjection(p) {
  return String(p || "").toLowerCase().trim() === ORTHO ? ORTHO : PERSPECTIVE;
}

function normRole(r) {
  const v = String(r == null ? "" : r).trim();
  return v || UNKNOWN_ROLE;
}

/**
 * Map a cadence-strength scalar (0..1, or null) to a stable letter grade.
 * Null in -> null out (no signal yet), so callers never render a fake "F".
 * @param {number|null} strength
 * @returns {"A"|"B"|"C"|"D"|"F"|null}
 */
export function cadenceGrade(strength) {
  if (strength == null || !Number.isFinite(strength)) return null;
  if (strength >= 0.8) return "A";
  if (strength >= 0.6) return "B";
  if (strength >= 0.4) return "C";
  if (strength >= 0.2) return "D";
  return "F";
}

/**
 * Pure cadence-strength derivation. Combines the discipline ratio
 * (ortho-at-commit) with raw ortho time-share. When at least one commit
 * (decision or gate movement) exists, discipline dominates (0.7) because the
 * cadence is about verifying *at the moment of commitment*, not idle dwell.
 * With no commits yet, strength falls back to time-share alone, and is null
 * when there is no time signal at all.
 *
 * @param {{orthoAtCommit: number|null, orthoShare: number|null}} parts
 * @returns {number|null}
 */
export function cadenceStrength({ orthoAtCommit, orthoShare }) {
  const hasCommit = orthoAtCommit != null && Number.isFinite(orthoAtCommit);
  const hasShare = orthoShare != null && Number.isFinite(orthoShare);
  if (hasCommit && hasShare) return 0.7 * orthoAtCommit + 0.3 * orthoShare;
  if (hasCommit) return orthoAtCommit;
  if (hasShare) return orthoShare;
  return null;
}

function ratio(part, total) {
  return total > 0 ? part / total : null;
}

/**
 * Shape a cadence summary into a small, render-ready display model for a single
 * role (falling back to the overall session when no role is given or the role
 * has no bucket yet). Pure — so any surface (the vendor dashboard, a future
 * readiness board) can consume the cadence without re-deriving it, and it's
 * unit-testable in isolation.
 *
 * @param {object|null} summary - output of createAxonometricCadence().summary()
 * @param {string} [roleId]
 * @returns {{
 *   hasSignal: boolean,
 *   grade: string|null,
 *   cadenceStrength: number|null,
 *   orthoAtCommitPct: number|null,
 *   orthoSharePct: number|null,
 * }}
 */
export function cadenceCardModel(summary, roleId) {
  const blank = {
    hasSignal: false,
    grade: null,
    cadenceStrength: null,
    orthoAtCommitPct: null,
    orthoSharePct: null,
  };
  const s = summary && typeof summary === "object" ? summary : null;
  if (!s) return blank;

  const pct = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 100));
  const orthoSharePct = pct(s.behaviour ? s.behaviour.orthoShare : null);

  // A specific role is requested: report THAT role strictly. Don't borrow the
  // overall session — that would misattribute another role's activity to this
  // partner. No bucket yet => honest "not measured" (but keep the session-wide
  // ortho share for context).
  const wantRole = roleId != null && String(roleId).trim() !== "";
  if (wantRole) {
    const per = s.perRole ? s.perRole[normRole(roleId)] : null;
    if (!per) return { ...blank, orthoSharePct };
    return {
      hasSignal: per.grade != null,
      grade: per.grade ?? null,
      cadenceStrength: per.cadenceStrength == null ? null : per.cadenceStrength,
      orthoAtCommitPct: pct(per.orthoAtCommit),
      orthoSharePct,
    };
  }

  // No role given: the overall session cadence.
  return {
    hasSignal: s.grade != null,
    grade: s.grade ?? null,
    cadenceStrength: s.cadenceStrength == null ? null : s.cadenceStrength,
    orthoAtCommitPct: pct(s.discipline ? s.discipline.orthoAtCommit : null),
    orthoSharePct,
  };
}

/**
 * Create a cadence accumulator. Feed it with `record(kind, payload)`; read it
 * with `summary()` (the per-role + overall cadence scorecard) or `raw()`.
 * `reset()` returns to a clean session.
 *
 * Recognised kinds:
 *   • `projection_changed` — { projection: "perspective"|"ortho", roleId? }
 *   • `decision`           — { roleId? }   (a committed decision; decision:row_added)
 *   • `gate_changed`       — { status, roleId? } (release-gate transition; deduped)
 *   • `verify_task`        — { passed: boolean, roleId? } (OPTIONAL future hook for a
 *                            graded ortho clash-catch task; lets the cadence absorb a
 *                            real *skill* signal when one exists, without faking it now)
 * Unknown kinds are counted in the event total but otherwise ignored.
 *
 * The session opens in perspective (xeokit's camera default) at `startedAt`.
 *
 * @param {{ now?: () => number, initialProjection?: string, roleId?: string }} [opts]
 */
export function createAxonometricCadence({ now, initialProjection, roleId } = {}) {
  const clock = typeof now === "function" ? now : () => Date.now();

  let startedAt;
  let current; // current projection
  let lastChangeAt; // when `current` began
  let roleCurrent; // role active during the current dwell
  let toggles;
  /** committed dwell per projection (ms) */
  let dwell;
  /** committed ortho dwell per role (ms) */
  let roleOrthoDwell;
  /** per-role commit tallies */
  let roleStats; // Map roleId -> { decisions, decisionsInOrtho, gates, gatesInOrtho, verifyPassed, verifyTotal }
  let decisions;
  let decisionsInOrtho;
  let gates;
  let gatesInOrtho;
  let verifyPassed;
  let verifyTotal;
  let lastGateStatus;
  let events;

  function blankRole() {
    return {
      decisions: 0,
      decisionsInOrtho: 0,
      gates: 0,
      gatesInOrtho: 0,
      verifyPassed: 0,
      verifyTotal: 0,
    };
  }

  function roleBucket(r) {
    const key = normRole(r);
    let b = roleStats.get(key);
    if (!b) {
      b = blankRole();
      roleStats.set(key, b);
    }
    return b;
  }

  function reset() {
    startedAt = clock();
    current = normProjection(initialProjection);
    lastChangeAt = startedAt;
    roleCurrent = normRole(roleId);
    toggles = 0;
    dwell = { perspective: 0, ortho: 0 };
    roleOrthoDwell = new Map();
    roleStats = new Map();
    decisions = 0;
    decisionsInOrtho = 0;
    gates = 0;
    gatesInOrtho = 0;
    verifyPassed = 0;
    verifyTotal = 0;
    lastGateStatus = null;
    events = 0;
  }
  reset();

  // Commit the dwell tail [lastChangeAt, at] to the current projection and (when
  // ortho) to the role that held it. Advances lastChangeAt so this is idempotent.
  function commitTail(at) {
    const delta = Math.max(0, at - lastChangeAt);
    if (delta > 0) {
      dwell[current] += delta;
      if (current === ORTHO) {
        roleOrthoDwell.set(roleCurrent, (roleOrthoDwell.get(roleCurrent) || 0) + delta);
      }
    }
    lastChangeAt = at;
  }

  function record(kind, payload) {
    const k = String(kind == null ? "" : kind).trim();
    if (!k) return;
    const at = clock();
    events += 1;
    switch (k) {
      case "projection_changed": {
        commitTail(at);
        const next = normProjection(payload && payload.projection);
        // A role can ride along with the projection event; if present it
        // becomes the role credited with the *upcoming* dwell + commits.
        if (payload && payload.roleId != null) roleCurrent = normRole(payload.roleId);
        if (next !== current) {
          current = next;
          toggles += 1;
        }
        break;
      }
      case "decision": {
        const r = payload && payload.roleId != null ? normRole(payload.roleId) : roleCurrent;
        const b = roleBucket(r);
        decisions += 1;
        b.decisions += 1;
        if (current === ORTHO) {
          decisionsInOrtho += 1;
          b.decisionsInOrtho += 1;
        }
        break;
      }
      case "gate_changed": {
        // Only count a real transition — the kernel re-publishes its state on
        // every 15s poll, so dedupe by status to avoid inflating the count.
        const status = payload && payload.status != null ? String(payload.status) : "";
        if (!status || status === lastGateStatus) {
          lastGateStatus = status || lastGateStatus;
          break;
        }
        lastGateStatus = status;
        const r = payload && payload.roleId != null ? normRole(payload.roleId) : roleCurrent;
        const b = roleBucket(r);
        gates += 1;
        b.gates += 1;
        if (current === ORTHO) {
          gatesInOrtho += 1;
          b.gatesInOrtho += 1;
        }
        break;
      }
      case "verify_task": {
        // Optional, future-facing: a graded ortho verification task (e.g. a
        // clash-catch challenge). Counts toward a *skill* sub-signal without
        // pretending we measure skill until such a task ships.
        const r = payload && payload.roleId != null ? normRole(payload.roleId) : roleCurrent;
        const b = roleBucket(r);
        verifyTotal += 1;
        b.verifyTotal += 1;
        if (payload && payload.passed) {
          verifyPassed += 1;
          b.verifyPassed += 1;
        }
        break;
      }
      default:
        break;
    }
  }

  // Read-only dwell snapshot at time `t` (does not mutate the accumulators).
  function dwellSnapshot(t) {
    const tail = Math.max(0, t - lastChangeAt);
    const ortho = dwell.ortho + (current === ORTHO ? tail : 0);
    const perspective = dwell.perspective + (current === PERSPECTIVE ? tail : 0);
    const roleOrtho = new Map(roleOrthoDwell);
    if (current === ORTHO && tail > 0) {
      roleOrtho.set(roleCurrent, (roleOrtho.get(roleCurrent) || 0) + tail);
    }
    return { ortho, perspective, roleOrtho };
  }

  function roleSummary(t) {
    const snap = dwellSnapshot(t);
    const out = {};
    // Union of roles that appear in either dwell or commit stats.
    const keys = new Set([...roleStats.keys(), ...snap.roleOrtho.keys()]);
    for (const key of keys) {
      const b = roleStats.get(key) || blankRole();
      const commits = b.decisions + b.gates;
      const commitsInOrtho = b.decisionsInOrtho + b.gatesInOrtho;
      const orthoAtCommit = ratio(commitsInOrtho, commits);
      const orthoDwellMs = snap.roleOrtho.get(key) || 0;
      // Per-role ortho share uses that role's ortho dwell over total session
      // dwell observed so far (a coarse but honest denominator).
      const totalDwell = snap.ortho + snap.perspective;
      const orthoShare = totalDwell > 0 ? orthoDwellMs / totalDwell : null;
      const strength = cadenceStrength({ orthoAtCommit, orthoShare });
      out[key] = {
        orthoDwellMs,
        decisions: b.decisions,
        decisionsInOrtho: b.decisionsInOrtho,
        gates: b.gates,
        gatesInOrtho: b.gatesInOrtho,
        orthoAtCommit,
        verifyPassRate: ratio(b.verifyPassed, b.verifyTotal),
        cadenceStrength: strength,
        grade: cadenceGrade(strength),
      };
    }
    return out;
  }

  function summary() {
    const t = clock();
    const snap = dwellSnapshot(t);
    const totalDwell = snap.ortho + snap.perspective;
    const orthoShare = totalDwell > 0 ? snap.ortho / totalDwell : null;

    const commits = decisions + gates;
    const commitsInOrtho = decisionsInOrtho + gatesInOrtho;
    const orthoAtCommit = ratio(commitsInOrtho, commits);
    const strength = cadenceStrength({ orthoAtCommit, orthoShare });

    return {
      startedAt,
      durationMs: Math.max(0, t - startedAt),
      events,
      projection: current,
      // behaviour — do teams enter the true-to-scale view at all?
      behaviour: {
        toggles,
        orthoDwellMs: snap.ortho,
        perspectiveDwellMs: snap.perspective,
        orthoShare,
      },
      // outcome-link — were commitments made while verifying in ortho?
      discipline: {
        decisions,
        decisionsInOrtho,
        orthoAtDecision: ratio(decisionsInOrtho, decisions),
        gateMovements: gates,
        gateMovementsInOrtho: gatesInOrtho,
        orthoAtGate: ratio(gatesInOrtho, gates),
        orthoAtCommit,
      },
      // skill — only populated once a graded ortho task is recorded; null until then.
      skill: {
        verifyTotal,
        verifyPassed,
        verifyPassRate: ratio(verifyPassed, verifyTotal),
      },
      // the single defensible number + grade, overall and per role.
      cadenceStrength: strength,
      grade: cadenceGrade(strength),
      perRole: roleSummary(t),
    };
  }

  function raw() {
    return {
      startedAt,
      current,
      lastChangeAt,
      roleCurrent,
      toggles,
      dwell: { ...dwell },
      roleOrthoDwell: Object.fromEntries(roleOrthoDwell),
      roleStats: Object.fromEntries([...roleStats].map(([k, v]) => [k, { ...v }])),
      decisions,
      decisionsInOrtho,
      gates,
      gatesInOrtho,
      verifyPassed,
      verifyTotal,
      lastGateStatus,
      events,
    };
  }

  return { record, summary, raw, reset };
}

export default Object.assign(createAxonometricCadence, {
  createAxonometricCadence,
  cadenceCardModel,
  cadenceGrade,
  cadenceStrength,
});
