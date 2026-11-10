/**
 * Mission proof — the walk's pure brain (MISSION_PROOF.md, DID §11).
 * The Playwright walker (e2e/mission-walk.spec.ts) drives the five missions
 * on the built app and feeds OBSERVED facts here; these helpers turn facts
 * into verdicts and compare a walk to the accepted baseline. Pure: no DOM,
 * no fetch, no browser — unit-tested like any other module.
 *
 * Verdicts are observed facts, never taste:
 *   cleared      — the surface painted content AND offers at least one click
 *   honest_block — the surface painted a named state but no click (dirt)
 *   silent       — missing, invisible, blank, or threw — the "looks dead"
 *                  moment; a walk with a silent step FAILS outright
 */

/** Sealed: what the walk proves and what it must never do. */
export const MISSION_PROOF_FACE =
  "After every ship the five missions are walked in a real browser and each step earns an observed verdict — cleared, honestly blocked, or silent. A silent step fails the walk; a verdict below the accepted baseline is a regression and fails the walk; the walk never invents green and never simulates a verdict it did not observe.";

/** Verdict rank — higher is better; regression = rank drops below baseline. */
export const WALK_RANK = Object.freeze({ silent: 0, honest_block: 1, cleared: 2 });

/**
 * Harness surface id → DOM element id, where they differ from the
 * `${id}_panel` convention (checked against index.html by the unit spec).
 */
export const SURFACE_ELEMENT_IDS = Object.freeze({
  bid_upload: "bid_panel",
});

/** @param {string} surfaceId */
export function surfaceElementId(surfaceId) {
  const key = String(surfaceId || "").trim();
  return SURFACE_ELEMENT_IDS[key] || `${key}_panel`;
}

/**
 * One step's verdict from observed facts.
 * `hasAction` must already exclude injected close-chrome (the force-open ×
 * is not a next move — hygiene sweep 2026-08-27 caught it inflating
 * cleared). `namedDirt` = the step carries an `open` ledger tag
 * (HARNESS_OPEN_LEDGER): the walk observes the panel but the named receipt
 * is not driven yet, so the ceiling is honest_block — cleared would be
 * invented green on dirt the harness itself still names.
 * @param {{ found?: boolean, visible?: boolean, textLength?: number,
 *   hasAction?: boolean, pageErrors?: number, namedDirt?: boolean }} obs
 * @returns {"cleared"|"honest_block"|"silent"}
 */
export function stepWalkVerdict(obs) {
  const o = obs && typeof obs === "object" ? obs : {};
  const textLength = Number(o.textLength || 0);
  if (!o.found || !o.visible) return "silent";
  if (Number(o.pageErrors || 0) > 0) return "silent";
  if (textLength < 20) return "silent"; // blank or near-blank = looks dead
  if (o.namedDirt) return "honest_block"; // ledger-tagged ask, receipt unobserved
  return o.hasAction ? "cleared" : "honest_block";
}

/**
 * Assemble the walk report (`mission.walk.v1`).
 * @param {Array<{ mission: string, step: string, surface: string,
 *   verdict: string, ms?: number, note?: string }>} results
 */
export function buildWalkReport(results) {
  const steps = Array.isArray(results) ? results.filter(Boolean) : [];
  const totals = { cleared: 0, honest_block: 0, silent: 0 };
  for (const s of steps) {
    if (s.verdict in totals) totals[s.verdict] += 1;
  }
  return {
    kind: "mission.walk.v1",
    at: new Date().toISOString(),
    steps: steps.map((s) => ({
      key: `${s.mission}/${s.step}`,
      mission: s.mission,
      step: s.step,
      surface: s.surface,
      verdict: s.verdict,
      ms: Number(s.ms || 0),
      note: String(s.note || ""),
    })),
    totals,
  };
}

/**
 * Compare a walk to the accepted baseline.
 * - any silent step fails (regardless of baseline — silence is never accepted)
 * - a step whose rank fell below its baseline rank is a regression (fail)
 * - a step above baseline is a progression (report; accept via --update)
 * - a step absent from the baseline is new (report; accept via --update)
 * @param {{ steps?: Record<string,string> }|null} baseline
 * @param {{ steps: Array<{ key: string, verdict: string }> }} report
 */
export function compareWalkToBaseline(baseline, report) {
  const base =
    baseline && typeof baseline.steps === "object" && baseline.steps
      ? baseline.steps
      : {};
  const silent = [];
  const regressions = [];
  const progressions = [];
  const unbaselined = [];
  for (const s of report && Array.isArray(report.steps) ? report.steps : []) {
    if (s.verdict === "silent") silent.push(s.key);
    const prior = base[s.key];
    if (prior == null) {
      unbaselined.push(s.key);
      continue;
    }
    const now = WALK_RANK[s.verdict] ?? 0;
    const was = WALK_RANK[prior] ?? 0;
    if (now < was) regressions.push({ key: s.key, was: prior, now: s.verdict });
    else if (now > was) progressions.push({ key: s.key, was: prior, now: s.verdict });
  }
  return {
    // ok is the whole verdict: silence, rank drops, AND unbaselined steps
    // all fail — a new step is accepted only by deliberate --update, so a
    // caller reading ok alone can never wave one through.
    ok: silent.length === 0 && regressions.length === 0 && unbaselined.length === 0,
    silent,
    regressions,
    progressions,
    unbaselined,
  };
}

/** Baseline shape from a report — what `--update` writes. */
export function baselineFromReport(report) {
  /** @type {Record<string, string>} */
  const steps = {};
  for (const s of report && Array.isArray(report.steps) ? report.steps : []) {
    steps[s.key] = s.verdict;
  }
  return { kind: "mission.walk.baseline.v1", steps };
}

export default {
  MISSION_PROOF_FACE,
  WALK_RANK,
  SURFACE_ELEMENT_IDS,
  surfaceElementId,
  stepWalkVerdict,
  buildWalkReport,
  compareWalkToBaseline,
  baselineFromReport,
};
