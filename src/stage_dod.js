/**
 * Modular stage DoD — one lattice, six existing climb stages.
 * Suite label: **staged-automated-testing** (rides every phase payload).
 *
 * Product DID stays the AND of these stages. Automations consume this
 * catalog via `scripts/stage_dod_phase.mjs`. Not a sixth SOS rung, not a
 * twin GPS, not a new dashboard. Spec paths are relative to
 * `app/xeokit-viewer/` (vitest cwd).
 *
 * One living instrument: each stage's phase payload carries its SURFACES
 * from harness_surfaces.js (HARNESS_SURFACE_MAP.md) — the census is the
 * data backbone the DoD reads from, gated by harness_surfaces.spec.js.
 */
import { surfacesByStage } from "./harness_surfaces.js";

/** The name automations reference this suite by. */
export const STAGE_DOD_SUITE = "staged-automated-testing";

/** Same five bars at every stage — granularity, not a new standard. */
export const STAGE_DOD_BARS = Object.freeze([
  Object.freeze({
    id: "gps",
    label: "One GPS",
    ask: "Can the operator answer where am I and what now on this stage?",
  }),
  Object.freeze({
    id: "explain",
    label: "Does / next / basis",
    ask: "Does every gate or honest empty name purpose, next beat, and basis?",
  }),
  Object.freeze({
    id: "pathway",
    label: "No dead end",
    ask: "Does every empty, error, 403, and flag-off name its fix and carry a click?",
  }),
  Object.freeze({
    id: "silent",
    label: "Never silent",
    ask: "Does every auto-resume, bounce, or handoff announce itself with a switch?",
  }),
  Object.freeze({
    id: "i18n",
    label: "Filipino",
    ask: "Does every new user-facing literal have a fil.json entry (CI-gated)?",
  }),
]);

/**
 * Existing climb stages — Feed · Formations · Detail plus arrival, decide,
 * and the ship bar. Not a linear lock; automations pick one or run all.
 */
export const STAGE_DOD = Object.freeze([
  Object.freeze({
    id: "arrival",
    n: 0,
    label: "Arrival",
    role: "Cold session → signed-in → a live bid (or an honest door)",
    bars: Object.freeze({
      gps: "Cold yellow chip: Open a bid — Versions →",
      explain: "One orientation door (Guided run + Workspace tour = maps)",
      pathway: "Public door vs ops; domain fail names another account",
      silent: "Auto-resume paints Switch in Versions → (never silent)",
      i18n: "Resume + orientation strings in fil.json",
    }),
    specs: Object.freeze([
      "src/__tests__/unit/classic_runtime_chrome.spec.js",
      "src/__tests__/unit/resume_notice.spec.js",
      "src/__tests__/unit/first_run_guide.spec.js",
      "src/__tests__/unit/public_landing.spec.js",
    ]),
  }),
  Object.freeze({
    id: "feed",
    n: 1,
    label: "Feed",
    role: "Ingest · Process · Open · honest Outputs",
    bars: Object.freeze({
      gps: "Ingest honesty + Versions wait own the next click",
      explain: "Catalogued stuck moments say the recipe (never Chat settings for ACL)",
      pathway: "Versions / ingest / Outputs empties carry pathwayButton",
      silent: "Process-in-flight is visible; success names Open",
      i18n: "ui_audit on any new Feed literal",
    }),
    specs: Object.freeze([
      "src/__tests__/unit/next_steps.spec.js",
      "src/__tests__/unit/dead_end_closures.spec.js",
      // File generation quality — Outputs reads what actually landed;
      // the mint glance never invents files (document vs geometry honesty).
      "src/__tests__/unit/outputs_panel.spec.js",
      "src/__tests__/unit/chat_generation_doctor.spec.js",
      // Integration truth (JB-1/JB-2, ARTIFACT_JAILBREAKS.md) — SharePoint
      // failures name their disease; type filters speak their skips.
      "src/__tests__/unit/workspace_truth.spec.js",
      "src/__tests__/unit/chat_workspace_doctor.spec.js",
      "src/__tests__/unit/image_bank.spec.js",
      // Pull highway (JB-4) — bounded pool, byte hydration, skip honesty.
      "src/__tests__/unit/workspace_pull_pool.spec.js",
      // Arrivals tray (ARRIVALS_TRAY.md) — proposals, quarantine fence, JB-5.
      "src/__tests__/unit/arrivals_tray.spec.js",
    ]),
  }),
  Object.freeze({
    id: "formations",
    n: 2,
    label: "Formations",
    role: "Form · Formless · Fix take shape — Pattern is a state, not a button",
    bars: Object.freeze({
      gps: "Yellow / Do this #1 never pathways Loop Monitor to itself",
      explain: "Promote / ONM Seed·Bind·Save have does/next/basis",
      pathway: "Pattern card hands to RCD¹ + STEP parts",
      silent: "Promote success note survives its own refresh",
      i18n: "Pattern / Promote / ONM new strings in fil.json",
    }),
    specs: Object.freeze([
      "src/__tests__/unit/loop_monitor_pathways.spec.js",
      "src/__tests__/unit/pattern_climb_handoff.spec.js",
      "src/__tests__/unit/action_explain.spec.js",
    ]),
  }),
  Object.freeze({
    id: "detail",
    n: 3,
    label: "Detail",
    role: "RCD² · Withdraw · as-built (provisional until rich)",
    bars: Object.freeze({
      gps: "Quiet only when Detail is rich — never on a provisional register",
      explain: "Withdraw Approve / Create draft / RCD² Save say does/next/basis",
      pathway: "ONM bind success carries Open RCD²; as-built glance is honest",
      silent: "Thicken = committed evidence lands; never a background writer",
      i18n: "As-built + Withdraw new strings in fil.json",
    }),
    specs: Object.freeze([
      "src/__tests__/unit/sos_doctrine.spec.js",
      "src/__tests__/unit/chat_evidence_doctor.spec.js",
      "src/__tests__/unit/action_explain.spec.js",
    ]),
  }),
  Object.freeze({
    id: "decide",
    n: 4,
    label: "Decide",
    role: "Vendor Links · Decision Space · loop preview — two gates, named apart",
    bars: Object.freeze({
      gps: "Decide is Accept / Defer; Approve stays Withdraw",
      explain: "Validate / Reject / loop Accept have does/next/basis",
      pathway: "Draft RFQ names Purchase Orders; loop Accept is preview-only",
      silent: "Failed loop Accept reports; entry pills only move on Validate",
      i18n: "decision_explain + Decide Help title in fil.json",
    }),
    specs: Object.freeze([
      "src/__tests__/unit/decision_explain.spec.js",
      "src/__tests__/unit/action_explain.spec.js",
      // Visible climb (VISIBLE_CLIMB.md) — the co-pilot's path is painted;
      // humans catch it at the gates this stage owns.
      "src/__tests__/unit/visible_climb.spec.js",
    ]),
  }),
  Object.freeze({
    id: "ship",
    n: 5,
    label: "Ship",
    role: "The house bar — CI, not policy",
    bars: Object.freeze({
      gps: "Architecture + DID contracts stay locked",
      explain: "Friction glance + capability flags stay look-only",
      pathway: "Dead-end closures + i18n audit still gate the suite",
      silent: "Push = production; verify /readyz",
      i18n: "ui_audit.spec.js is the Filipino bar",
    }),
    specs: Object.freeze([
      "src/__tests__/unit/architecture_contract.spec.js",
      "src/__tests__/unit/definition_of_done_contract.spec.js",
      "src/__tests__/unit/stage_dod.spec.js",
      "src/__tests__/unit/ui_audit.spec.js",
      "src/__tests__/unit/dead_end_closures.spec.js",
      "src/__tests__/unit/friction_evidence.spec.js",
      // Harness surface gates (HARNESS_SURFACE_MAP.md) — every surface
      // registers with checkable verdicts; the DID's AND(surfaces) term.
      "src/__tests__/unit/harness_surfaces.spec.js",
      // Mission gates (MISSION_DOD.md) — journeys prove the paths; a
      // doubly-silent step fails; DID gains AND(missions).
      "src/__tests__/unit/mission_dod.spec.js",
      // Mission proof parity (MISSION_PROOF.md) — the walk's pure brain,
      // baseline↔canon parity, and the CI workflow stay locked. The browser
      // walk itself runs post-ship (mission-proof.yml), not here.
      "src/__tests__/unit/mission_proof.spec.js",
    ]),
  }),
]);

export const STAGE_DOD_IDS = Object.freeze(STAGE_DOD.map((s) => s.id));

/**
 * @param {string} id
 * @returns {typeof STAGE_DOD[number] | null}
 */
export function stageDodById(id) {
  const key = String(id || "").trim().toLowerCase();
  return STAGE_DOD.find((s) => s.id === key) || null;
}

/**
 * Machine phase for automations — one stage, five bars, named specs.
 * @param {string} id
 * @returns {{
 *   kind: "stage.dod.phase.v1",
 *   stage: string,
 *   label: string,
 *   role: string,
 *   bars: { id: string, label: string, ask: string, on_stage: string }[],
 *   specs: string[],
 *   run: string,
 * } | null}
 */
export function stageDodPhase(id) {
  const stage = stageDodById(id);
  if (!stage) return null;
  return {
    kind: "stage.dod.phase.v1",
    suite: STAGE_DOD_SUITE,
    stage: stage.id,
    label: stage.label,
    role: stage.role,
    bars: STAGE_DOD_BARS.map((bar) => ({
      id: bar.id,
      label: bar.label,
      ask: bar.ask,
      on_stage: stage.bars[bar.id],
    })),
    // One living instrument: the stage's SURFACES ride the same payload the
    // automation consumes (harness_surfaces.js — verdicts, not taste).
    surfaces: surfacesByStage(stage.id).map((s) => ({
      id: s.id,
      kind: s.kind,
      climb: s.climb,
      glm: s.glm,
    })),
    specs: [...stage.specs],
    run: `node scripts/stage_dod_phase.mjs --stage ${stage.id} --run`,
  };
}

export function allStageDodPhases() {
  return STAGE_DOD.map((s) => stageDodPhase(s.id));
}

/**
 * Paste-ready phase for Cursor / CI automations. Same content as `--prompt`.
 * @param {string} id
 * @returns {string | null}
 */
export function stageDodPrompt(id) {
  const phase = stageDodPhase(id);
  if (!phase) return null;
  const bars = phase.bars
    .map((b) => `- **${b.label}** (\`${b.id}\`): ${b.ask}\n  On this stage: ${b.on_stage}`)
    .join("\n");
  const specs = phase.specs.map((s) => `- \`${s}\``).join("\n");
  const surfaces = phase.surfaces
    .map((s) => `- \`${s.id}\` (${s.kind}) — climb: ${s.climb} · machine: ${s.glm}`)
    .join("\n");
  return [
    `# Stage DoD — ${phase.label}`,
    "",
    `Role: ${phase.role}`,
    "",
    "## Bars (same five — do not add a sixth)",
    bars,
    "",
    "## Surfaces this stage owns (harness verdicts — facts, not taste)",
    surfaces,
    "",
    "## Specs that hold the bars",
    specs,
    "",
    "## Gate",
    "```",
    phase.run,
    "```",
    "",
    "Fence: not a sixth SOS rung, not a twin GPS, not a new dashboard. AND of stages = product DID. Ship to main still requires the full house bar.",
  ].join("\n");
}

export default {
  STAGE_DOD_SUITE,
  STAGE_DOD_BARS,
  STAGE_DOD,
  STAGE_DOD_IDS,
  stageDodById,
  stageDodPhase,
  allStageDodPhases,
  stageDodPrompt,
};
