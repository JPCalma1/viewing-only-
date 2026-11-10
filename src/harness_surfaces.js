/**
 * Harness surface catalog — the census as source code (HARNESS_SURFACE_MAP.md,
 * DEFINITION_OF_DONE.md §10). Every UI surface the platform owns, as data:
 * what kind it is, which stage-DoD stage owns it, how the climb is visible
 * there, and what the machine may do there.
 *
 * The companion spec (harness_surfaces.spec.js) is the TEETH: a drawer panel
 * without a row, a row whose climb claim its source does not actually mount,
 * a doctor without its dispatch marker, or a stage that is not in the
 * stage-DoD lattice — each fails CI. The map can never rot into a snapshot:
 * DID = AND(stages) = AND(surfaces) = AND(missions), enforced (the third
 * term lives in mission_dod.js + the browser walk, MISSION_PROOF.md).
 *
 * climb: "strip"  — mounts attachClimbStrip (climb_strip.js)
 *        "native" — paints climb/GLM presence its own way (via = grep marker)
 *        "none"   — honest: no climb claim (no gate beyond registry parity)
 * glm:   read | propose | steer | none — what the machine does on the surface.
 */

import { SURFACE_SIX_STAGE } from "./layout/stage_map.js";

/** Sealed: what enforcement means. */
export const HARNESS_ENFORCED_FACE =
  "The harness map is a contract, not a snapshot: every surface registers here with checkable verdicts, CI fails on an unregistered panel or an untrue claim, and DID = AND(stages) = AND(surfaces) = AND(missions). Verdicts are facts a machine can check — never taste grades.";

/** @typedef {{ id: string, kind: "panel"|"doctor"|"hud", stage: string, climb: "strip"|"native"|"none", glm: "read"|"propose"|"steer"|"none", file?: string, via?: string, marker?: string }} HarnessSurface */

const panelRow = (id, climb, glm, extra = {}) => ({
  id,
  kind: "panel",
  stage: SURFACE_SIX_STAGE[id] === "apart" ? "arrival" : SURFACE_SIX_STAGE[id],
  climb,
  glm,
  ...extra,
});

/** @type {ReadonlyArray<HarnessSurface>} */
export const HARNESS_SURFACES = Object.freeze([
  // --- Drawer panels (registry parity is gated against DRAWER_GROUPS; stage derives from stage_map.js) -----
  panelRow("versions", "strip", "read", { file: "src/versions_panel.js" }),
  panelRow("files", "none", "none"),
  panelRow("bid_upload", "strip", "read", { file: "src/bid_upload.js" }),
  panelRow("vendor_catalog", "strip", "read", { file: "src/vendor_catalog_panel.js" }),
  panelRow("vendor_self_register", "none", "none"),
  panelRow("factories", "none", "none"),
  panelRow("live_board", "none", "none"),
  panelRow("components", "strip", "read", { file: "src/components_panel.js" }),
  panelRow("loop_monitor", "native", "read", { file: "src/loop_monitor.js", via: "buildPathAhead" }),
  panelRow("onm", "none", "none"),
  panelRow("rcd", "strip", "read", { file: "src/rcd_panel.js" }),
  panelRow("data", "none", "none"),
  panelRow("reuse_galaxy", "none", "none"),
  panelRow("docs", "none", "none"),
  panelRow("archive", "none", "none"),
  panelRow("vendor_links", "none", "propose"),
  panelRow("decision_space", "native", "propose", { file: "src/decision_space_detail.js", via: "interpreter" }),
  panelRow("manufacturing", "native", "read", { file: "src/production_command_overview.js", via: "heatCellFace" }),
  panelRow("outputs", "strip", "read", { file: "src/outputs_panel.js" }),
  panelRow("procurement", "strip", "propose", { file: "src/procurement_panel.js" }),
  panelRow("step_decisions", "none", "none"),
  panelRow("withdraw", "strip", "read", { file: "src/withdraw_panel.js" }),
  panelRow("help", "none", "none"),
  panelRow("chat", "native", "propose", { file: "src/chat_local_turn.js", via: "matchClimbAsk" }),
  panelRow("ea", "none", "none"),
  panelRow("cpc_dashboard", "none", "none"),

  // --- Chat dispatch lanes (marker = the match fn in chat_local_turn.js) --
  { id: "here", kind: "doctor", stage: "arrival", climb: "native", glm: "read", marker: "matchLiveStateAsk" },
  { id: "ingest", kind: "doctor", stage: "feed", climb: "none", glm: "read", marker: "matchIngestDoctorAsk" },
  { id: "evidence", kind: "doctor", stage: "detail", climb: "none", glm: "read", marker: "matchEvidenceAsk" },
  { id: "generation", kind: "doctor", stage: "feed", climb: "none", glm: "read", marker: "matchGenerationAsk" },
  { id: "xeokit_runtime", kind: "doctor", stage: "decide", climb: "none", glm: "read", marker: "matchXeokitRuntimeAsk" },
  { id: "event_catch", kind: "doctor", stage: "decide", climb: "none", glm: "read", marker: "matchCatchAsk", file: "src/event_catch_face.js" },
  { id: "circuit_bind", kind: "doctor", stage: "feed", climb: "none", glm: "read", marker: "matchCircuitBindAsk", file: "src/chat_circuit_bind_doctor.js" },
  { id: "ds_zero_write", kind: "doctor", stage: "decide", climb: "none", glm: "read", marker: "matchDecisionZeroWriteAsk", file: "src/decision_space_zero_write_ask.js" },
  { id: "material", kind: "doctor", stage: "formations", climb: "none", glm: "read", marker: "matchMaterialAsk" },
  { id: "precedent", kind: "doctor", stage: "formations", climb: "none", glm: "read", marker: "matchPrecedentAsk" },
  { id: "friction", kind: "doctor", stage: "ship", climb: "none", glm: "read", marker: "matchFrictionAsk" },
  { id: "workspace", kind: "doctor", stage: "feed", climb: "none", glm: "read", marker: "matchWorkspaceAsk" },
  { id: "return_lane", kind: "doctor", stage: "detail", climb: "none", glm: "read", marker: "matchReturnLaneAsk", file: "src/sharepoint_return_ask.js" },
  { id: "path", kind: "doctor", stage: "decide", climb: "native", glm: "read", marker: "matchPathAsk" },
  { id: "climb", kind: "doctor", stage: "decide", climb: "native", glm: "read", marker: "matchClimbAsk" },
  // Verdict glossary — the board's own words (staged/◌/fail, who decided,
  // RCD approved, Tier-1) answered from sealed faces; field 2026-08-27.
  { id: "verdict", kind: "doctor", stage: "decide", climb: "native", glm: "read", marker: "matchVerdictAsk" },
  { id: "command_schedule", kind: "doctor", stage: "decide", climb: "none", glm: "read", marker: "matchCommandScheduleAsk", file: "src/chat_command_schedule_doctor.js" },
  { id: "sos", kind: "doctor", stage: "formations", climb: "none", glm: "none", marker: "matchSosSignalWalk" },
  { id: "oe", kind: "doctor", stage: "decide", climb: "native", glm: "steer", marker: "matchOeCopilot" },
  // RUNTIME_FIRST R1 — Chat one-call POSTs dry-run; keyword never starts a run.
  { id: "dryrun", kind: "doctor", stage: "ship", climb: "none", glm: "none", marker: "matchDryRunAsk" },
  { id: "reprocess", kind: "doctor", stage: "ship", climb: "none", glm: "none", marker: "matchReprocessAsk" },
  { id: "howto", kind: "doctor", stage: "arrival", climb: "none", glm: "none" },
  { id: "nav", kind: "doctor", stage: "arrival", climb: "none", glm: "none" },
  { id: "llm", kind: "doctor", stage: "ship", climb: "none", glm: "propose" },

  // --- Spine / HUD faces ---------------------------------------------------
  { id: "runtime_ribbon", kind: "hud", stage: "decide", climb: "native", glm: "read", file: "src/runtime_loop_ribbon.js", via: "pathAheadLine" },
  { id: "oe_climb_ledger", kind: "hud", stage: "decide", climb: "native", glm: "read", file: "src/oe_climb_ledger.js", via: "buildPathAhead" },
  // Canvas is See (ORG_XEOKIT_SEE_FACE) and a harness eye (propose glance; Accept stays off).
  { id: "scene", kind: "hud", stage: "feed", climb: "native", glm: "propose", file: "src/viewer_climb_propose.js", via: "paintSceneProposalGlance" },
].map(Object.freeze));

export const HARNESS_PANEL_IDS = Object.freeze(
  HARNESS_SURFACES.filter((s) => s.kind === "panel").map((s) => s.id),
);

/**
 * The open ledger as DATA (DID §10 queue #1 — CI-backed, never a drifting
 * markdown table). Every id must appear in HARNESS_SURFACE_MAP.md's Open
 * ledger; closing an item removes it here AND moves it to Closed in the doc
 * in the same commit (the gate holds both directions). Closing a
 * receipt-class (F-id) item also updates the owning mission step's `open`
 * tag in `mission_dod.js` in the same commit (`mission_dod.spec.js` fails
 * on a stale tag).
 */
export const HARNESS_OPEN_LEDGER = Object.freeze([]);

/** @param {string} stage */
export function surfacesByStage(stage) {
  const key = String(stage || "").trim().toLowerCase();
  return HARNESS_SURFACES.filter((s) => s.stage === key);
}

/** Surfaces where the climb is visibly painted (strip or native). */
export function climbVisibleSurfaces() {
  return HARNESS_SURFACES.filter((s) => s.climb !== "none");
}

export default {
  HARNESS_ENFORCED_FACE,
  HARNESS_SURFACES,
  HARNESS_PANEL_IDS,
  HARNESS_OPEN_LEDGER,
  surfacesByStage,
  climbVisibleSurfaces,
};
