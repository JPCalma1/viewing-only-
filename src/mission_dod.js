/**
 * Mission DoD — journeys as data (MISSION_DOD.md, DEFINITION_OF_DONE.md §11).
 * Five named missions, each a path of steps through registered harness
 * surfaces. The companion spec (mission_dod.spec.js) is the teeth: a step
 * whose surface is unregistered, a doubly-silent step (no climb paint, no
 * doctor, no spec — and no named ledger item), or an orphan receipt-gap in
 * HARNESS_OPEN_LEDGER each fails CI.
 *
 * DID = AND(stages) = AND(surfaces) = AND(missions).
 */
import {
  HARNESS_SURFACES,
  HARNESS_OPEN_LEDGER,
} from "./harness_surfaces.js";

/** Sealed: what a mission is — and is not. */
export const MISSION_FACE =
  "Missions are named paths through the same rooms — never a linear lock: OE means you can start anywhere. At every step the DoD asks one question — does the user or the machine know the next move? A step where both are silent fails CI, or names its harness-ledger item so the silence is dirt, never a lie.";

/** Sealed: teamwork means the machine says where it is. */
export const MISSION_TEAMWORK_FACE =
  "Teamwork means the machine says where it is: the climb clock, the last sweep's work, and the one named need are painted where humans command — the platform never looks dead while the co-pilot works, and never pretends work that did not happen.";

/**
 * @typedef {{ id: string, ask: string, surface: string, kind?: "panel"|"doctor"|"hud",
 *   spec?: string, doctor?: string, open?: string }} MissionStep
 * @typedef {{ id: string, label: string, intent: string, steps: ReadonlyArray<MissionStep> }} Mission
 */

/** @type {ReadonlyArray<Mission>} */
export const MISSION_DOD = Object.freeze([
  Object.freeze({
    id: "arrive",
    label: "Arrive",
    intent: "Cold session → a live bid (or an honest door)",
    steps: Object.freeze([
      Object.freeze({
        id: "door",
        ask: "Where am I and what now — before any bid is live?",
        surface: "chat",
        spec: "src/__tests__/unit/classic_runtime_chrome.spec.js",
      }),
      Object.freeze({
        id: "open_bid",
        ask: "Open (or resume) a live bid — continuity is never silent",
        surface: "versions",
        spec: "src/__tests__/unit/resume_notice.spec.js",
      }),
    ]),
  }),
  Object.freeze({
    id: "evidence_in",
    label: "Evidence in",
    intent: "Files land — upload, SharePoint, or the public door — and the climb wakes",
    steps: Object.freeze([
      Object.freeze({
        id: "land",
        ask: "Evidence lands and the machine says it saw it",
        surface: "bid_upload",
      }),
      Object.freeze({
        id: "public_door",
        ask: "A public vendor file is accepted from quarantine — with a receipt the platform can see",
        surface: "vendor_catalog",
        spec: "src/__tests__/unit/vendor_quarantine_ui.spec.js",
      }),
      Object.freeze({
        id: "outputs",
        ask: "What did this bid generate — honestly, never an invented file?",
        surface: "outputs",
        spec: "src/__tests__/unit/outputs_panel.spec.js",
      }),
      Object.freeze({
        id: "scored",
        ask: "Staged ◌ becomes readings — scoring is asked, running, or its blocker is named",
        surface: "manufacturing",
        doctor: "climb",
      }),
    ]),
  }),
  Object.freeze({
    id: "take_shape",
    label: "Take shape",
    intent: "Feed becomes Formations — parts, pattern, RCD (depths, not a lock)",
    steps: Object.freeze([
      Object.freeze({
        id: "parts",
        ask: "STEP parts appear with the bid's climb line beside them",
        surface: "components",
      }),
      Object.freeze({
        id: "pattern",
        ask: "The path ahead is painted — Pattern is a state, not a button",
        surface: "loop_monitor",
      }),
      Object.freeze({
        id: "rcd",
        ask: "RCD rows carry the same climb truth as every other room",
        surface: "rcd",
      }),
    ]),
  }),
  Object.freeze({
    id: "decide",
    label: "Decide",
    intent: "Machine proposals meet the human gate — validate, reject, reopen",
    steps: Object.freeze([
      Object.freeze({
        id: "proposals",
        ask: "Every machine proposal shows interpreter · rationale · confidence",
        surface: "decision_space",
      }),
      Object.freeze({
        id: "vendors",
        ask: "Vendor options carry a pathway and the path doctor answers here",
        surface: "vendor_links",
        doctor: "path",
      }),
      Object.freeze({
        id: "rfq",
        ask: "Decide flows to Purchase Orders with the climb line beside the lanes",
        surface: "procurement",
      }),
    ]),
  }),
  Object.freeze({
    id: "hand_over",
    label: "Hand over",
    intent: "As-built approves and results leave the platform — with receipts",
    steps: Object.freeze([
      Object.freeze({
        id: "approve",
        ask: "Withdraw approves against the honest as-built glance",
        surface: "withdraw",
      }),
      Object.freeze({
        id: "send_back",
        ask: "Send-back to the workspace leaves a server receipt",
        surface: "bid_upload",
        route: "sharepoint",
      }),
      Object.freeze({
        id: "download",
        ask: "Download says it is this device only — not a server receipt",
        surface: "bid_upload",
        route: "sharepoint",
        spec: "src/__tests__/unit/bid_upload_workspace.spec.js",
      }),
    ]),
  }),
]);

export const MISSION_IDS = Object.freeze(MISSION_DOD.map((m) => m.id));

/** Harness row a step points at (kind defaults to panel). */
export function stepSurfaceRow(step) {
  const kind = String(step?.kind || "panel");
  const id = String(step?.surface || "");
  return HARNESS_SURFACES.find((s) => s.kind === kind && s.id === id) || null;
}

/**
 * The voices a step has — the facts that answer "does anyone know the next
 * move here?". Empty array = silent.
 * @param {MissionStep} step
 * @returns {Array<{ kind: "climb"|"doctor"|"spec", ref: string }>}
 */
export function stepVoices(step) {
  const voices = [];
  const row = stepSurfaceRow(step);
  if (row && row.climb !== "none") voices.push({ kind: "climb", ref: row.id });
  if (step?.doctor) {
    const doc = HARNESS_SURFACES.find(
      (s) => s.kind === "doctor" && s.id === step.doctor,
    );
    if (doc) voices.push({ kind: "doctor", ref: doc.id });
  }
  if (step?.spec) voices.push({ kind: "spec", ref: String(step.spec) });
  return voices;
}

/**
 * Doubly-silent steps: no voice AND no named ledger item. The gate fails on
 * any entry here — this list must stay empty (or the step gains `open`).
 */
export function doublySilentSteps() {
  const out = [];
  for (const m of MISSION_DOD) {
    for (const step of m.steps) {
      if (!stepVoices(step).length && !step.open) {
        out.push({ mission: m.id, step: step.id });
      }
    }
  }
  return out;
}

/**
 * Which mission steps own each open-ledger id — the ledger is places on a
 * journey where the record goes quiet, never an orphan list.
 * @returns {Record<string, Array<{ mission: string, step: string }>>}
 */
export function ledgerOwners() {
  /** @type {Record<string, Array<{ mission: string, step: string }>>} */
  const owners = {};
  for (const item of HARNESS_OPEN_LEDGER) owners[item.id] = [];
  for (const m of MISSION_DOD) {
    for (const step of m.steps) {
      if (step.open && owners[step.open]) {
        owners[step.open].push({ mission: m.id, step: step.id });
      }
    }
  }
  return owners;
}

export default {
  MISSION_FACE,
  MISSION_TEAMWORK_FACE,
  MISSION_DOD,
  MISSION_IDS,
  stepSurfaceRow,
  stepVoices,
  doublySilentSteps,
  ledgerOwners,
};
