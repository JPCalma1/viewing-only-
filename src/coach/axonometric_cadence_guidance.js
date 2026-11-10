/**
 * Axonometric-cadence guidance — the single source of truth for *how to use*
 * the axonometric (ortho) view as a coordination discipline, in plain language.
 *
 * The cadence itself is measured by `state/axonometric_cadence.js` (the headless
 * accumulator) and surfaced per role on `window.__luxonAxoCadence`. This module
 * is the complementary *human-facing* half: one consistent story, reused across
 * every surface so the cadence reads the same everywhere —
 *
 *   • the Help panel ("how to use it")        -> axoCadenceHelpHtml()
 *   • the LLM chat (so the assistant coaches)  -> axoCadenceLlmLine(state)
 *   • the runtime loop ribbon (at the loop)    -> axoCadenceRibbonLine(state)
 *   • any inline nudge                          -> axoCadenceHint(state)
 *
 * The doctrine in one sentence: the 3D view defaults to PERSPECTIVE (fine for a
 * walkthrough, but edges converge and far parts look smaller); for coordination
 * you switch to ORTHO (axonometric, true-to-scale, parallel edges) at the
 * Understand + Decide beats and verify clearances / alignment BEFORE you accept
 * a gate or proposal. Luxon then scores that "ortho-at-commit" discipline into a
 * per-role grade.
 *
 * This module is PURE except the small, defensive `readLiveCadenceState` reader
 * (which is the one place that touches `window.__luxonAxoCadence`), so the text
 * builders unit-test in isolation.
 */
import { cadenceCardModel } from "../state/axonometric_cadence.js";

export const PROJECTION_PERSPECTIVE = "perspective";
export const PROJECTION_ORTHO = "ortho";

/**
 * The cadence beats, mapped onto the platform's four-beat loop. `ortho:true`
 * marks the beats where the axonometric view is the verification discipline.
 * `cpc:true` is leftover metadata — CPC is retired as a taught stage.
 */
export const AXO_CADENCE_BEATS = Object.freeze([
  Object.freeze({ beat: "Bring in", ortho: false, cpc: false, note: "Upload drawings / BOQ / IFC; publish freezes one version." }),
  Object.freeze({ beat: "Understand", ortho: true, cpc: false, note: "Switch to Ortho — read the model true-to-scale, parallel edges, no perspective distortion." }),
  Object.freeze({ beat: "Decide", ortho: true, cpc: false, note: "In Ortho, verify clearances + alignment before you Accept a gate or proposal. Controlled prototyping is retired as a taught stage — clear open Form · Formless · Fix work on Platform Command." }),
  Object.freeze({ beat: "Issue", ortho: false, cpc: false, note: "Release the approved STEP / fabrication package." }),
]);

function normProjection(p) {
  return String(p || "").toLowerCase().trim() === PROJECTION_ORTHO
    ? PROJECTION_ORTHO
    : PROJECTION_PERSPECTIVE;
}

/**
 * Read the live cadence scorecard (exposed by the probe on
 * `window.__luxonAxoCadence`) and shape it into a small guidance state. Fully
 * defensive: when the probe hasn't mounted, returns a perspective / no-signal
 * state so every caller degrades to plain "how to use" guidance.
 *
 * @param {{ target?: any, roleId?: string }} [opts]
 * @returns {{ projection: string, hasSignal: boolean, grade: string|null, orthoAtCommitPct: number|null, orthoSharePct: number|null }}
 */
export function readLiveCadenceState({ target, roleId } = {}) {
  const base = {
    projection: PROJECTION_PERSPECTIVE,
    hasSignal: false,
    grade: null,
    orthoAtCommitPct: null,
    orthoSharePct: null,
  };
  try {
    const host = target || (typeof window !== "undefined" ? window : null);
    const fn = host ? host.__luxonAxoCadence : null;
    const summary = typeof fn === "function" ? fn() : null;
    if (!summary) return base;
    const model = cadenceCardModel(summary, roleId);
    return {
      projection: normProjection(summary.projection),
      hasSignal: model.hasSignal,
      grade: model.grade,
      orthoAtCommitPct: model.orthoAtCommitPct,
      orthoSharePct: model.orthoSharePct,
    };
  } catch {
    return base;
  }
}

/**
 * A short, actionable nudge from the live state. In perspective it tells the
 * user to switch to ortho before committing; in ortho it reinforces the verify
 * step. Returns `{ text, inOrtho }`.
 *
 * @param {{ projection?: string }} [state]
 */
export function axoCadenceHint(state = {}) {
  const inOrtho = normProjection(state.projection) === PROJECTION_ORTHO;
  return {
    inOrtho,
    text: inOrtho
      ? "Ortho on — verify clearances and alignment, then Accept."
      : "Switch to Ortho to verify true-to-scale before you commit.",
  };
}

/**
 * A compact status line for the current cadence grade. Honest when unmeasured.
 * @param {{ hasSignal?: boolean, grade?: string|null, orthoAtCommitPct?: number|null }} [state]
 */
export function axoCadenceStatusLine(state = {}) {
  if (!state.hasSignal || !state.grade) return "Axonometric coordination: not yet measured.";
  const pct = state.orthoAtCommitPct;
  return `Axonometric coordination: ${state.grade}` + (pct != null ? ` · ${pct}% of commits verified in ortho` : "");
}

/**
 * The one-line line the loop ribbon shows so the cadence is legible right where
 * the loop is driven. Pairs the actionable hint with the current grade.
 * @param {object} [state] readLiveCadenceState() output
 */
export function axoCadenceRibbonLine(state = {}) {
  const hint = axoCadenceHint(state);
  const grade = state.hasSignal && state.grade ? ` · cadence ${state.grade}` : "";
  return `${hint.text}${grade}`;
}

/**
 * CPC leftover check — retired as a taught stage (not the climb).
 * @returns {{ applicable: boolean, sprintId?: string, message?: string }}
 */
export function cpcContextCheck() {
  return {
    applicable: false,
    message: "Controlled prototyping is retired as a taught stage — clear open Form · Formless · Fix work on Platform Command.",
  };
}

/**
 * A compact, model-facing line for the LLM chat context so the assistant can
 * coach the cadence (and notice when the user is about to commit in perspective).
 * @param {object} [state] readLiveCadenceState() output
 */
export function axoCadenceLlmLine(state = {}) {
  const projection = normProjection(state.projection);
  const grade = state.hasSignal && state.grade ? state.grade : "unmeasured";
  const pct = state.orthoAtCommitPct != null ? `${state.orthoAtCommitPct}%` : "n/a";
  return (
    `axonometric_cadence: projection=${projection}; grade=${grade}; ortho_at_commit=${pct}. ` +
    "Doctrine: the axonometric (ortho) view is true-to-scale with parallel edges; perspective is not. " +
    "Coach the user to switch the viewer to Ortho at the Understand/Decide beats and verify clearances/alignment " +
    "before accepting any gate or proposal. If they ask how to coordinate, or are about to accept while in perspective, " +
    "advise switching to Ortho first."
  );
}

/**
 * Help-panel HTML fragment ("how to use the axonometric cadence"). Plain static
 * markup matching the help panel's voice; no live state (the panel is a doctrine
 * surface, the live grade lives in the dashboard + ribbon).
 * @returns {string}
 */
export function axoCadenceHelpHtml() {
  return `
  <section class="help-section help-axo-cadence">
    <h5>Axonometric cadence — verify before you commit</h5>
    <p>
      The 3D view opens in <strong>perspective</strong> — fine for a walkthrough,
      but edges converge and far parts look smaller, so you can't trust scale by
      eye. For coordination, press the <strong>Ortho</strong> toggle in the
      viewer toolbar: it switches to a true-to-scale <em>axonometric</em> view
      where parallel edges stay parallel, so clearances and alignment read true.
    </p>
    <p class="help-rationale">
      The cadence is simple and rides the same loop above: at
      <strong>② Understand</strong> and <strong>③ Decide</strong>, switch to
      Ortho and check the geometry <em>before</em> you Accept a gate or proposal.
      AEP AI measures this — your <em>ortho-at-commit</em> rate becomes a per-role
      coordination grade you can see on the vendor dashboard and the runtime loop
      ribbon.
    </p>
    <h6>Controlled prototyping — retired as a taught stage</h6>
    <p>
      <strong>Controlled Prototyping Cycle</strong> is retired as a taught
      stage — it was stream extraction, not a Form prototype. Clear open
      Form · Formless · Fix work on Platform Command. The old sprint API is
      not the long path.
    </p>
  </section>`;
}

export default {
  AXO_CADENCE_BEATS,
  readLiveCadenceState,
  axoCadenceHint,
  axoCadenceStatusLine,
  axoCadenceRibbonLine,
  axoCadenceLlmLine,
  axoCadenceHelpHtml,
};
