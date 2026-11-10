/**
 * Shared problem board strengtheners — lane chips, how-to-clear,
 * evidence rungs. Honesty only: never invent FIT / Approve / green.
 */

import { hasFffWipOwed } from "./platform_fff_wip.js";
import { afterClearLineForRoot } from "./platform_climb_clarity.js";
import { problemDepthStageForId } from "./fff_depth_stages.js";
import { resolutionQueryForRoot } from "./resolution_seek.js";
import { formationsIdentified } from "./formed_formless.js";
import { problemTrailLine } from "./signal_trail.js";

/** @typedef {"cleared"|"owed"|"wait"} RungState */

/**
 * Climb lane chip for a problem id (operator-facing, not a scorecard).
 * @param {string} problemId
 * @returns {string}
 */
export function problemLaneForId(problemId) {
  const id = String(problemId || "").trim();
  if (!id) return "Climb";
  if (id === "inputs:parts_bank" || id === "sos:parts") return "Parts";
  if (id.startsWith("extract:")) return "Extract";
  if (
    id === "fff:pattern_gate" ||
    id === "sos:pattern_family" ||
    id === "sos:pattern" ||
    id.includes("pattern")
  ) {
    return "Pattern";
  }
  if (
    id === "fff:library_empty" ||
    id === "fff:unclassified" ||
    id === "fff:formless_gap"
  ) {
    return "Form · Formless";
  }
  if (id === "fff:fix_absent" || id === "fff:fix_unready") return "Fix";
  if (id === "fff:osm_unbound") return "OSM";
  if (id.startsWith("fff:")) return "FFF WIP";
  if (
    id.startsWith("approve:") ||
    id === "gate:no_go" ||
    id === "deliverables:awaiting"
  ) {
    return "Approve";
  }
  if (id === "inputs:rcd" || id.startsWith("sos:rcd")) return "RCD";
  if (id.startsWith("evidence:")) return "Evidence";
  if (id.startsWith("sos:")) return "SOS";
  if (id.startsWith("step:")) return "STEP";
  if (id.startsWith("procurement:") || id === "factory" || id.startsWith("factory:")) {
    return "Factory";
  }
  if (id === "decisions" || id === "artefact:decide") return "Decisions";
  if (id.startsWith("artefact:")) return "Artefact";
  if (id === "suggested:next") return "Next";
  if (id.startsWith("modality:")) return "Modality";
  return "Climb";
}

/** How the operator clears Do this #1 (action, not a fake completion). */
const CLEAR_HOW_BY_ROOT = Object.freeze({
  "extract:part_index":
    "How: Request reprocess in Versions so part_index gains rows (empty extract cannot mint types; already Open is not enough).",
  "extract:boq_scope":
    "How: Open Data — inspect scope vs boq_lines, then Request reprocess if the BOQ workbook was in the kit.",
  "extract:viewer_geometry":
    "How: Request reprocess in Versions so the canvas gets its 3D model back (already Open is not enough).",
  "extract:dwg_convert":
    "How: Open Files — export DWG to DXF/IFC/STEP, or ask ops to enable dwg_convert.live.",
  "extract:pdf_proposals":
    "How: Open Data — inspect pdf_table_rows, then Request reprocess so pdf_boq_proposals emit.",
  "inputs:parts_bank":
    "How: Open STEP library — mint types from this open bid. Request reprocess only if the kit had no ID+MEP.",
  "sos:parts":
    "How: Open STEP library — mint types, then return here.",
  "fff:pattern_gate":
    "How: Open Loop Monitor → finish Pattern layouts until Pattern is green.",
  "sos:pattern_family":
    "How: Open Loop Monitor → finish Pattern layouts until Pattern is green.",
  "sos:pattern":
    "How: Open Loop Monitor → finish Pattern layouts until Pattern is green.",
  "fff:library_empty":
    "How: Open Loop Monitor — mint / promote Form · Formless families.",
  "fff:unclassified":
    "How: Open Loop Monitor → classify Form / Formless families.",
  "fff:fix_absent":
    "How: Open RCD / Fix lane — place Fix fittings (not paperwork).",
  "fff:fix_unready":
    "How: Open RCD — finish Fix readiness. ONM bind only if a family is owed.",
  "fff:formless_gap":
    "How: Open Loop Monitor — close the Formless kit path, then Fix / OSM.",
  "fff:osm_unbound":
    "How: Open Data · Scope — bind OSM into Form · Formless · Fix (not a fourth modality).",
  "fff:optimize_second":
    "How: Open ONM — compound / reuse is second gear, not the climb.",
  "sos:rcd_site_instances":
    "How: Open RCD — place Fix / site instances (not paperwork).",
  "sos:compound_step":
    "How: Open ONM — bind the compound STEP, then return here.",
  "sos:production":
    "How: Open Platform Command — clear Do this #1 (production wait, not a Hold).",
  governance:
    "How: Open STEP Decisions — resolve the governance row.",
  "procurement:draft":
    "How: Open Purchase Orders — submit or cancel the draft.",
  decisions:
    "How: Open Decision Space — clear the open decision blocking this climb.",
  "step:review_pending":
    "How: Open STEP Decisions — decide the pending handoff.",
  "step:outputs_ready":
    "How: Open Outputs — inspect or hand off the generated STEP drafts.",
  factory:
    "How: Open Factories — clear the factory hold, then return here.",
  "approve:create_draft":
    "How: Open Withdraw → Create a fabrication pack draft.",
  "approve:ready":
    "How: Open Withdraw → Approve (silence ≠ consent).",
  "evidence:chain":
    "How: Open Withdraw → compose an evidence_pack — its verify receipt names any broken ledger for ops.",
  "gate:no_go":
    "How: Open Withdraw → Approve with override notes if gate ≠ pass.",
  "inputs:rcd":
    "How: Open RCD → capture design intent before fabrication Approve.",
});

/**
 * @param {string} rootId
 * @returns {string}
 */
export function clearHowLineForRoot(rootId) {
  const id = String(rootId || "").trim();
  if (!id) return "";
  if (CLEAR_HOW_BY_ROOT[id]) return CLEAR_HOW_BY_ROOT[id];
  if (id.startsWith("formless:")) return CLEAR_HOW_BY_ROOT["fff:formless_gap"];
  if (id === "fixing:fit") return CLEAR_HOW_BY_ROOT["fff:fix_unready"];
  if (id === "suggested:next") {
    return "How: Follow the yellow What's next click — same face as Do this #1.";
  }
  if (id.startsWith("modality:")) {
    return "How: Open the named pathway — Form · Formless · Fix still owes a formation.";
  }
  if (id.startsWith("factory:")) return CLEAR_HOW_BY_ROOT.factory;
  if (id.startsWith("step:")) return CLEAR_HOW_BY_ROOT["step:review_pending"];
  if (id.startsWith("fff:")) {
    return "How: Clear this FFF WIP row via its pathway — then the next climb face appears.";
  }
  if (id.startsWith("extract:")) {
    return "How: Open the named panel — this is an extraction gap, not a waiting chip.";
  }
  if (id.startsWith("sos:")) {
    return "How: Clear this SOS rung via its pathway — return to Platform Command for FFF WIP.";
  }
  if (id.startsWith("approve:") || id === "deliverables:awaiting") {
    return "How: Open Withdraw — drafts and Approve live there.";
  }
  return "How: Use Do this #1 pathway below — we never invent green.";
}

/**
 * Evidence-only climb rungs for the board header.
 * @param {{
 *   partTypes?: number|null,
 *   patternGreen?: boolean,
 *   streams?: object|null,
 *   onmEvidence?: boolean,
 *   needDraft?: boolean,
 *   readyForApprove?: boolean,
 *   deliverablesAwaiting?: number|null,
 * }} [input]
 * @returns {{ id: string, label: string, state: RungState }[]}
 */
export function buildClimbEvidenceRungs(input = {}) {
  const partTypes =
    input.partTypes == null ? null : Number(input.partTypes);
  const partsCleared = partTypes != null && partTypes > 0;
  const partsOwed = partTypes != null && partTypes === 0;
  const promoted = formationsIdentified(input.streams);
  const patternUnlocked = partsCleared || promoted;
  const patternGreen = Boolean(input.patternGreen);
  const fffOwed = hasFffWipOwed(input.streams, {
    patternGreen: true,
  });
  const onmCleared = Boolean(input.onmEvidence);
  const approveReady = Boolean(input.readyForApprove);
  const needDraft = Boolean(input.needDraft);
  const deliverables =
    input.deliverablesAwaiting == null
      ? 0
      : Math.max(0, Number(input.deliverablesAwaiting) || 0);

  /** @type {{ id: string, label: string, state: RungState }[]} */
  const rungs = [
    {
      id: "parts",
      label: "Parts",
      state: partsCleared ? "cleared" : partsOwed ? "owed" : "wait",
    },
    {
      id: "pattern",
      label: "Pattern",
      state: !patternUnlocked
        ? "wait"
        : patternGreen
          ? "cleared"
          : "owed",
    },
    {
      id: "fff",
      label: "FFF WIP",
      state: !patternUnlocked || !patternGreen
        ? "wait"
        : fffOwed
          ? "owed"
          : "cleared",
    },
    {
      id: "onm",
      label: "ONM",
      state: !patternGreen || fffOwed
        ? "wait"
        : onmCleared
          ? "cleared"
          : "owed",
    },
    {
      id: "approve",
      label: "Approve",
      state: !onmCleared
        ? "wait"
        : approveReady || needDraft || deliverables > 0
          ? "owed"
          : "cleared",
    },
  ];
  return rungs;
}

/**
 * One-line caption for the evidence strip (honest).
 * @param {{ id: string, label: string, state: RungState }[]} rungs
 * @returns {string}
 */
export function climbEvidenceCaption(rungs) {
  const rows = Array.isArray(rungs) ? rungs : [];
  // Promote unlocks Pattern while Feed mint can continue — do not let Parts steal next.
  const patternOwed = rows.find((r) => r.id === "pattern" && r.state === "owed");
  const owed = patternOwed || rows.find((r) => r.state === "owed");
  if (owed) {
    return `Evidence climb: clear ${owed.label} next — greys are waiting, not skipped.`;
  }
  if (rows.every((r) => r.state === "cleared")) {
    return "Evidence climb: Parts → Pattern → FFF → ONM → Approve reading is clear on this bid.";
  }
  return "Evidence climb: grey = waiting on upstream evidence (we never invent green).";
}

/**
 * Attach lane + how-to-clear onto ranked problems.
 * @param {object[]} problems
 * @returns {object[]}
 */
export function enrichProblemsForBoard(problems) {
  return (Array.isArray(problems) ? problems : []).map((p, index) => ({
    ...p,
    lane: problemLaneForId(p?.id),
    depthStage: problemDepthStageForId(p?.id),
    // Traceability: humans assist the signal — root id + depth as readable
    // text, appended to evidence so the sealed board renderer shows it as-is.
    trail: problemTrailLine(p?.id),
    evidence: [p?.evidence, problemTrailLine(p?.id)].filter(Boolean).join(" · "),
    clearHow:
      index === 0
        ? clearHowLineForRoot(p?.id)
        : "",
    resolutionQuery: index === 0 ? resolutionQueryForRoot(p?.id) : "",
    afterClearHint:
      index === 0 ? afterClearLineForRoot(p?.id) : "",
    role: index === 0 ? "do_this" : "later",
  }));
}

/**
 * Localize +N quieter lines (stable i18n templates).
 * @param {string} collapsedLine
 * @param {number} hiddenCount
 * @param {(s: string) => string} trFn
 */
export function formatCollapsedEchoesLine(collapsedLine, hiddenCount, trFn) {
  const raw = String(collapsedLine || "").trim();
  if (!raw) return "";
  const translate = typeof trFn === "function" ? trFn : (s) => s;
  const template = raw.includes("— clear Do this #1 first.")
    ? "+{n} quieter — clear Do this #1 first."
    : "+{n} quieter until Pattern is green (Approve / gate / factory wait).";
  const n =
    hiddenCount != null && Number(hiddenCount) >= 0
      ? String(Number(hiddenCount))
      : raw.match(/^\+(\d+)\s/)?.[1] || "0";
  return translate(template).replace("{n}", n);
}
