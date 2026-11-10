/**
 * Resolution-seeking climb — one Ask per Do this #1.
 *
 * Not a question bank, not a fourth depth, not a twin GPS. The Shared
 * problem board already ranks the next unresolved face; this module names
 * the thinnest question that clears it so Approve stays the last stamp.
 */

import { problemDepthStageForId } from "./fff_depth_stages.js";
import { mintPendingClearHow } from "./owner_step_mint_pending.js";
import { fffWipBoardProblems } from "./platform_fff_wip.js";
import {
  RESOLUTION_LANE_BRIDGE,
  RESOLUTION_LANE_FACE,
  RESOLUTION_LANE_ONE_LINER,
  isSosPatternGreen,
} from "./sos_doctrine.js";

export { RESOLUTION_LANE_BRIDGE, RESOLUTION_LANE_FACE, RESOLUTION_LANE_ONE_LINER };

const ASK_BY_ROOT = Object.freeze({
  "extract:part_index":
    "Ask: Did Process write part_index rows — or is the extract still empty?",
  "extract:boq_scope":
    "Ask: Do scoped trades have boq_lines rows — or is the BOQ still empty?",
  "extract:viewer_geometry":
    "Ask: Can you see the 3D model on the canvas — or is it empty after Process?",
  "extract:dwg_convert":
    "Ask: Is DWG conversion live — or are those files stored without extract?",
  "extract:pdf_proposals":
    "Ask: Did PDF tables emit pdf_boq_proposals — or is that CSV still empty?",
  "inputs:parts_bank":
    "Ask: Are fabrication types minted on this bid — or is this still filenames?",
  "sos:parts": "Ask: Are STEP types in the library for this open bid?",
  "fff:pattern_gate": "Ask: Is Pattern green — Form vs Formless decided?",
  "sos:pattern_family": "Ask: Is Pattern green — Form vs Formless decided?",
  "sos:pattern": "Ask: Is Pattern green — Form vs Formless decided?",
  "fff:library_empty": "Ask: Do Form · Formless families exist in the library yet?",
  "fff:unclassified": "Ask: Which families are still unclassified Form / Formless?",
  "fff:formless_gap":
    "Ask: Is the Formless kit path closed, or only Form objects present?",
  "fff:fix_absent": "Ask: Is the Fix fittings lane present (placement, not paperwork)?",
  "fff:fix_unready": "Ask: Are Fix placements ready — or is ready_count still 0?",
  "fff:osm_unbound": "Ask: Are owner-supplied lines bound into Form · Formless · Fix?",
  "approve:create_draft": "Ask: Is a fabrication pack draft created in Withdraw?",
  "approve:ready": "Ask: Have you Approved in Withdraw — silence is not consent?",
  "evidence:chain":
    "Ask: Do the bid's audit ledgers still verify — and does a fresh evidence_pack cover the approvals?",
  "gate:no_go": "Ask: Is the release gate still No-Go, and is the override note written?",
  "inputs:rcd": "Ask: Is design intent captured in RCD before fabrication Approve?",
  "deliverables:awaiting": "Ask: Are deliverables still awaiting human Approve?",
  "step:review_pending": "Ask: Have pending STEP handoffs been decided?",
  "step:outputs_ready":
    "Ask: Have generated STEP drafts been inspected or handed off?",
  "suggested:next": "Ask: Does the yellow What's next click still clear this face?",
  "fff:optimize_second":
    "Ask: Is Detail quiet — is compound / reuse still second gear, not the climb?",
  decisions: "Ask: Is an open decision still blocking this climb face?",
  "sos:rcd_site_instances":
    "Ask: Are RCD site instances / Fix placements still blocking production?",
  "sos:compound_step": "Ask: Is the ONM compound bind still owed on this bid?",
  "sos:production":
    "Ask: Is a production hold still the unresolved face on Platform Command?",
  governance:
    "Ask: Is a production-governance breach still awaiting a STEP decision?",
  "procurement:draft":
    "Ask: Are draft purchase orders still awaiting submit or cancel?",
});

/**
 * @param {string} rootId
 * @returns {string}
 */
export function resolutionQueryForRoot(rootId) {
  const id = String(rootId || "").trim();
  if (!id) return "";
  if (ASK_BY_ROOT[id]) return ASK_BY_ROOT[id];
  if (id.startsWith("step:")) return ASK_BY_ROOT["step:review_pending"];
  if (id.startsWith("formless:")) return ASK_BY_ROOT["fff:formless_gap"];
  if (id === "fixing:fit") return ASK_BY_ROOT["fff:fix_unready"];
  if (id.startsWith("modality:")) {
    return "Ask: Has Form · Formless · Fix taken shape — or is a formation still owed?";
  }
  if (id.startsWith("procurement:")) return ASK_BY_ROOT["procurement:draft"];
  if (id === "factory" || id.startsWith("factory:")) {
    return "Ask: Is a factory hold still the unresolved face?";
  }
  const stage = problemDepthStageForId(id);
  if (stage === "feed") return "Ask: Is ingest / Process / mint still owed on this bid?";
  if (stage === "formations") {
    return "Ask: Has Form · Formless · Fix taken shape — or is a formation still owed?";
  }
  if (stage === "detail") {
    return "Ask: Is this the last clearance before operations can produce?";
  }
  return "Ask: What is the one unresolved face on Do this #1?";
}

/**
 * @param {string} rootId
 * @returns {"Feed"|"Formations"|"Detail"|""}
 */
export function resolutionLaneLabel(rootId) {
  const stage = problemDepthStageForId(rootId);
  if (stage === "feed") return "Feed";
  if (stage === "formations") return "Formations";
  if (stage === "detail") return "Detail";
  return "";
}

/**
 * Yellow GPS / chip face for a board root — the Ask itself, not a PC bounce.
 * @param {string} rootId
 * @returns {string}
 */
export function gpsAskLine(rootId) {
  return String(resolutionQueryForRoot(rootId) || "").trim();
}

/**
 * After types exist or authored Promote, Formations owns GPS until Pattern / FFF take shape.
 * Approve is not this click. Returns null when Formations is quiet (Detail may run).
 *
 * @param {{
 *   sosLadder?: object|null,
 *   streams?: object|null,
 *   snap?: string,
 * }} [input]
 * @returns {null | {
 *   state: "waiting",
 *   label: string,
 *   detail: string,
 *   pathway: { id: string },
 *   shortLine: string,
 *   signal: "formations_ask",
 * }}
 */
export function formationsLaneWaiting(input = {}) {
  const patternGreen = isSosPatternGreen(input.sosLadder);
  const rows = fffWipBoardProblems({
    streams: input.streams,
    patternGreen,
  });
  let top = rows.find((p) => problemDepthStageForId(p?.id) === "formations");
  if (!top && !patternGreen) {
    top = { id: "fff:pattern_gate", panelId: "loop_monitor" };
  }
  if (!top || problemDepthStageForId(top.id) !== "formations") return null;
  const label = gpsAskLine(top.id);
  const pathway = { id: String(top.panelId || "loop_monitor").trim() || "loop_monitor" };
  const snap = String(input.snap || "");
  return {
    state: "waiting",
    label,
    detail: `Formations${snap}. One question — Approve waits until Detail.`,
    pathway,
    shortLine: `Next: ${label}${snap}`,
    signal: "formations_ask",
  };
}

const PRE_SPLIT_HOW =
  "How: Re-Process this bid in Versions (button on the current row) — this snapshot predates the part-split fix and cannot mint types. Open the new snapshot after.";

/**
 * Parts-bank How / Ask must match the honest pathway (wait vs Re-Process).
 * @param {object|null|undefined} problem
 * @param {{ mintPending?: boolean, preSplit?: boolean, opened?: boolean }} [opts]
 */
export function applyPartsBankFaceHonesty(problem, opts = {}) {
  if (!problem || problem.id !== "inputs:parts_bank") return problem;
  if (opts.mintPending) {
    return {
      ...problem,
      clearHow: mintPendingClearHow(),
      resolutionQuery:
        "Ask: Has background mint finished — or is this still waiting?",
    };
  }
  if (opts.opened === false) {
    return {
      ...problem,
      clearHow:
        "How: Request reprocess / Open this bid in Versions first — then mint types.",
      resolutionQuery:
        "Ask: Is this bid Processed and Opened — or still filenames?",
    };
  }
  if (opts.preSplit) {
    return {
      ...problem,
      clearHow: PRE_SPLIT_HOW,
      resolutionQuery:
        "Ask: Has this pre-split snapshot been Re-Processed so types can mint?",
    };
  }
  return problem;
}

export default {
  resolutionQueryForRoot,
  resolutionLaneLabel,
  gpsAskLine,
  formationsLaneWaiting,
  applyPartsBankFaceHonesty,
  RESOLUTION_LANE_FACE,
  RESOLUTION_LANE_ONE_LINER,
  RESOLUTION_LANE_BRIDGE,
};
