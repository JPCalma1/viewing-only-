/**
 * FFF depth stages — Feed · Formations · Detail.
 *
 * Depth of Form · Formless · Fix work on this bid. Not a sixth SOS rung,
 * not a fourth modality, not a twin climb. Evidence-only; never invent green.
 */

import { summarizeFormedFormlessStreams, formationsIdentified } from "./formed_formless.js";
import { emptyFabricationInputs } from "./empty_inputs_clearance.js";
import {
  FFF_DEPTH_STAGES,
  FFF_DEPTH_STAGES_FACE,
  FFF_DEPTH_STAGES_BRIDGE,
} from "./sos_doctrine.js";
import { STAGE_COLORS, STAGING_COLOR_FACE } from "./spine_stage_colors.js";

/** @typedef {"cleared"|"owed"|"wait"} StageState */
/** @typedef {"feed"|"formations"|"detail"|"quiet"} DepthActive */

/**
 * Depth hues = spine tab cadence (already on Bring in / Understand / Issue).
 * Not a second Blue / Amber / Purple map. §5.1 go / check / act stays for gates.
 * State overlay: owed = stage hue; wait = grey; cleared = green (evidence).
 */
export const FFF_DEPTH_STAGE_COLORS = Object.freeze({
  feed: Object.freeze({
    id: "feed",
    name: "Teal",
    meaning: "Bring in · Feed",
    hue: STAGE_COLORS.bring_in.accent,
    fg: "#8fe3e3",
    border: STAGE_COLORS.bring_in.accent,
    bg: STAGE_COLORS.bring_in.tint,
  }),
  formations: Object.freeze({
    id: "formations",
    name: "Blue",
    meaning: "Understand · Formations",
    hue: STAGE_COLORS.understand.accent,
    fg: "var(--lux-move-fg, #9bd3ff)",
    border: "var(--lux-move-border, #3d5a78)",
    bg: "var(--lux-move-bg, #2a3544)",
  }),
  detail: Object.freeze({
    id: "detail",
    name: "Orange",
    meaning: "Issue · Detail",
    hue: STAGE_COLORS.issue.accent,
    fg: "#f0c08a",
    border: STAGE_COLORS.issue.accent,
    bg: STAGE_COLORS.issue.tint,
  }),
});

export const FFF_DEPTH_COLOR_FACE = STAGING_COLOR_FACE;

/** @param {string} id */
export function fffDepthStageColor(id) {
  const key = String(id || "").trim();
  return FFF_DEPTH_STAGE_COLORS[key] || null;
}

/**
 * Paint tone for a stage chip / zone / cue.
 * @param {string} stageId
 * @param {StageState|string} [state]
 */
export function fffDepthPaintTone(stageId, state) {
  if (state === "cleared") {
    return {
      fg: "var(--lux-go, #5ec06d)",
      border: "var(--lux-go-border, #2f7a5a)",
      bg: "var(--lux-go-bg, #1f4f3a)",
      opacity: "1",
    };
  }
  if (state === "wait") {
    return {
      fg: "var(--lux-text-muted, #9aa0a6)",
      border: "var(--lux-idle-border, #3a3f48)",
      bg: "transparent",
      opacity: "1",
    };
  }
  const c = fffDepthStageColor(stageId);
  if (!c) {
    return {
      fg: "var(--lux-text-muted, #9aa0a6)",
      border: "var(--lux-border, #3a3f48)",
      bg: "transparent",
      opacity: "1",
    };
  }
  return { fg: c.fg, border: c.border, bg: c.bg, opacity: "1" };
}

const FEED_IDS = Object.freeze([
  "inputs:parts_bank",
  "sos:parts",
]);
const FORMATION_IDS = Object.freeze([
  "fff:pattern_gate",
  "sos:pattern_family",
  "sos:pattern",
  "fff:library_empty",
  "fff:unclassified",
  "fff:formless_gap",
  "fff:fix_absent",
]);
const DETAIL_IDS = Object.freeze([
  "fff:fix_unready",
  "fff:osm_unbound",
  "approve:create_draft",
  "approve:ready",
  "gate:no_go",
  "deliverables:awaiting",
  "inputs:rcd",
  "step:review_pending",
  "step:outputs_ready",
  "decisions",
  "factory",
  "governance",
  "sos:compound_step",
  "sos:production",
  "procurement:draft",
  "evidence:chain",
]);

/** @type {null|ReturnType<typeof buildFffDepthStageModel>} */
let _lastDepth = null;

/**
 * Remember last depth model so live cadence / dock share the same face.
 * @param {object|null} model
 */
export function noteFffDepthStage(model) {
  _lastDepth =
    model && typeof model === "object" && String(model.active || "").trim()
      ? model
      : null;
  return _lastDepth;
}

/** @returns {typeof _lastDepth} */
export function readFffDepthStage() {
  return _lastDepth;
}

/** Test seam. */
export function _resetFffDepthStageForTests() {
  _lastDepth = null;
}

/**
 * Map a Shared problem board id onto a depth stage.
 * @param {string} problemId
 * @returns {"feed"|"formations"|"detail"|""}
 */
export function problemDepthStageForId(problemId) {
  const id = String(problemId || "").trim();
  if (!id) return "";
  if (id.startsWith("extract:") || FEED_IDS.includes(id)) return "feed";
  if (FORMATION_IDS.includes(id) || id.includes("pattern") || id.startsWith("modality:")) {
    return "formations";
  }
  if (
    DETAIL_IDS.includes(id) ||
    id.startsWith("approve:") ||
    id.startsWith("sos:rcd") ||
    id.startsWith("step:") ||
    id.startsWith("factory:") ||
    id.startsWith("procurement:") ||
    id === "fixing:fit"
  ) {
    return "detail";
  }
  if (id.startsWith("formless:")) return "formations";
  if (id.startsWith("fff:")) {
    return id === "fff:optimize_second" ? "detail" : "formations";
  }
  return "";
}

/**
 * @param {string} rootId
 * @returns {string}
 */
export function depthAfterClearForRoot(rootId) {
  const stage = problemDepthStageForId(rootId);
  if (stage === "feed") {
    return "After types exist or authored Promote: Formations — classify Form · Formless, Fix lane.";
  }
  if (stage === "formations") {
    return "Formations can hold while Detail is already live on other paths — Fix placement, ONM bind, OSM interface, Approve.";
  }
  if (stage === "detail") {
    return "After this detail gap: the next owed engineering face appears — we never invent green.";
  }
  return "";
}

/**
 * Live cadence line for an active stage (no inventable meters).
 * @param {string} active
 * @returns {string}
 */
export function liveCadenceLineForDepth(active) {
  const id = String(active || "").trim();
  if (id === "feed") return "Live · Feed";
  if (id === "formations") return "Live · Formations";
  if (id === "detail") return "Live · Detail";
  return "";
}

/**
 * @param {object|null|undefined} streams
 */
function streamSnap(streams) {
  if (streams == null || typeof streams !== "object") return null;
  return summarizeFormedFormlessStreams(streams);
}

/**
 * @param {{
 *   partTypes?: number|null,
 *   needsProcess?: boolean,
 *   processWaiting?: boolean,
 *   bidOpened?: boolean,
 *   loopContext?: unknown,
 *   streams?: object|null,
 *   patternGreen?: boolean,
 *   onmEvidence?: boolean,
 *   needDraft?: boolean,
 *   readyForApprove?: boolean,
 *   deliverablesAwaiting?: number|null,
 *   rootCauseId?: string,
 * }} [input]
 */
export function resolveFffDepthSignals(input = {}) {
  const partTypes =
    input.partTypes == null ? null : Number(input.partTypes);
  const partTypesKnown = partTypes != null && Number.isFinite(partTypes);
  const partsEmpty = partTypesKnown && partTypes === 0;
  const partsCleared = partTypesKnown && partTypes > 0;
  const s = streamSnap(input.streams);
  const promoted = formationsIdentified(s);
  // Geometry Form counts are not a types bank. Authored kits identify Formations.
  const typesExist = partsCleared || promoted;
  const leftoverProcess =
    Boolean(input.needsProcess) && !Boolean(input.bidOpened);
  const feedOwed =
    leftoverProcess ||
    Boolean(input.processWaiting) ||
    (partsEmpty && !promoted) ||
    (!promoted && emptyFabricationInputs(input.loopContext));

  const unclassified = s ? Number(s.unclassified) || 0 : 0;
  const libraryEmpty = Boolean(
    s &&
      (!s.libraryPresent || (s.formlessKits === 0 && s.formedFamilies === 0)),
  );
  const formlessGap = Boolean(s && s.formlessKits === 0 && s.formedFamilies > 0);
  const fixAbsent = Boolean(s && !s.fixingOnlyPresent);
  const patternGreen = Boolean(input.patternGreen);
  const formationsOwed =
    typesExist &&
    Boolean(s) &&
    (!patternGreen ||
      libraryEmpty ||
      unclassified > 0 ||
      formlessGap ||
      fixAbsent);

  const osmUnbound = Boolean(
    s &&
      s.osmPresent &&
      (s.osmUnboundCount == null
        ? Number(s.osmCount) > 0
        : Number(s.osmUnboundCount) > 0),
  );
  const fixUnready = Boolean(
    s && s.fixingOnlyPresent && Number(s.fixingOnlyReady) === 0,
  );
  const deliverables =
    input.deliverablesAwaiting == null
      ? 0
      : Math.max(0, Number(input.deliverablesAwaiting) || 0);
  const needDraft = Boolean(input.needDraft);
  const readyForApprove = Boolean(input.readyForApprove);
  const detailOwed =
    typesExist &&
    patternGreen &&
    !formationsOwed &&
    (fixUnready ||
      osmUnbound ||
      !Boolean(input.onmEvidence) ||
      needDraft ||
      readyForApprove ||
      deliverables > 0);

  /** @type {DepthActive} */
  let active = "quiet";
  if (feedOwed || (!typesExist && !promoted)) active = "feed";
  else if (promoted && !partsCleared) active = "formations";
  else if (formationsOwed) active = "formations";
  else if (detailOwed) active = "detail";

  /** @type {StageState} */
  let feedState =
    leftoverProcess ||
    Boolean(input.processWaiting) ||
    partsEmpty ||
    (!promoted && emptyFabricationInputs(input.loopContext))
      ? "owed"
      : partsCleared
        ? "cleared"
        : "wait";
  /** @type {StageState} */
  let formationsState =
    promoted && !partsCleared
      ? "owed"
      : !typesExist
        ? "wait"
        : formationsOwed
          ? "owed"
          : "cleared";
  /** @type {StageState} */
  let detailState =
    promoted && !partsCleared
      ? "wait"
      : !typesExist || formationsOwed
        ? "wait"
        : detailOwed
          ? "owed"
          : "cleared";

  const aligned = alignDepthToDoThis({
    active,
    feedState,
    formationsState,
    detailState,
    feedOwed,
    typesExist,
    partsCleared,
    formationsOwed,
    detailOwed,
    promoted,
  }, input.rootCauseId);
  active = aligned.active;
  feedState = aligned.feedState;
  formationsState = aligned.formationsState;
  detailState = aligned.detailState;

  return {
    partTypesKnown,
    partTypes: partTypesKnown ? partTypes : null,
    typesExist,
    partsCleared,
    feedOwed,
    formationsOwed,
    detailOwed,
    promoted,
    patternGreen,
    unclassified,
    libraryEmpty,
    formlessGap,
    fixAbsent,
    fixUnready,
    osmUnbound,
    onmEvidence: Boolean(input.onmEvidence),
    needDraft,
    readyForApprove,
    deliverables,
    streams: s,
    active,
    feedState,
    formationsState,
    detailState,
    alignedToRoot: aligned.alignedToRoot,
    rootStage: aligned.rootStage,
  };
}

/**
 * Do this #1 owns the active stage. Never invent Feed/Formations cleared.
 * Hard Feed (empty types / Process) still wins over a premature FFF row.
 * Authored Promote identifies Formations (pre-Detail) — do not steal GPS back to Feed.
 * @param {{
 *   active: DepthActive,
 *   feedState: StageState,
 *   formationsState: StageState,
 *   detailState: StageState,
 *   feedOwed: boolean,
 *   typesExist: boolean,
 *   partsCleared?: boolean,
 *   formationsOwed: boolean,
 *   detailOwed: boolean,
 *   promoted?: boolean,
 * }} sig
 * @param {string} [rootCauseId]
 */
export function alignDepthToDoThis(sig, rootCauseId) {
  const rootStage = problemDepthStageForId(rootCauseId);
  const promoted = Boolean(sig.promoted);
  const feedRail = sig.feedState || "wait";
  if (!rootStage) {
    return { ...sig, alignedToRoot: false, rootStage: "" };
  }
  if (sig.feedOwed && rootStage !== "feed" && !promoted) {
    return {
      active: "feed",
      feedState: "owed",
      formationsState: "wait",
      detailState: "wait",
      alignedToRoot: false,
      rootStage,
    };
  }
  // Authored Promote already named Formations (pre-Detail). Keep Feed mint debt.
  if (promoted && !sig.partsCleared) {
    return {
      active: "formations",
      feedState: feedRail,
      formationsState: "owed",
      detailState: "wait",
      alignedToRoot: rootStage === "formations",
      rootStage,
    };
  }
  if (rootStage === "feed") {
    return {
      active: "feed",
      feedState: sig.feedOwed || !sig.typesExist ? "owed" : "owed",
      formationsState: "wait",
      detailState: "wait",
      alignedToRoot: true,
      rootStage,
    };
  }
  if (rootStage === "formations") {
    return {
      active: "formations",
      feedState: feedRail,
      formationsState: "owed",
      detailState: "wait",
      alignedToRoot: true,
      rootStage,
    };
  }
  if (sig.formationsOwed) {
    return {
      active: "formations",
      feedState: feedRail,
      formationsState: "owed",
      detailState: "wait",
      alignedToRoot: true,
      rootStage,
    };
  }
  return {
    active: "detail",
    feedState: feedRail,
    formationsState: sig.typesExist ? "cleared" : "wait",
    detailState: "owed",
    alignedToRoot: true,
    rootStage,
  };
}

/**
 * Evidence line for a stage (honest; never invents a count).
 * @param {string} id
 * @param {ReturnType<typeof resolveFffDepthSignals>} sig
 */
export function depthEvidenceLine(id, sig) {
  if (id === "feed") {
    if (sig.partTypesKnown) {
      return `Parts bank on this reading: part_types = ${sig.partTypes}.`;
    }
    return "Parts bank count is not available on this reading — empty is honest, never invented.";
  }
  if (id === "formations") {
    if (!sig.streams) {
      return "Formation streams are not available on this reading — we do not invent library or Fix counts.";
    }
    const s = sig.streams;
    return `Library ${s.libraryPresent ? "present" : "absent"} · Form ${s.formedFamilies} · Formless ${s.formlessKits} · unclassified ${sig.unclassified} · Fix lane ${s.fixingOnlyPresent ? "present" : "absent"} · Pattern ${sig.patternGreen ? "green" : "not green"}.`;
  }
  if (id === "detail") {
    const onm = sig.onmEvidence ? "ONM evidence present" : "ONM not bound on this reading";
    const fix = sig.streams
      ? sig.fixUnready
        ? "Fix present, ready_count = 0"
        : sig.streams.fixingOnlyPresent
          ? "Fix ready on this reading"
          : "Fix lane waiting on formations"
      : "Fix readiness not available";
    return `${fix} · ${onm} · OSM ${sig.osmUnbound ? "unbound" : "quiet or not present"}.`;
  }
  return "";
}

/**
 * Operator-facing body for a stage (detail, not a verb dump).
 * @param {string} id
 */
export function depthStageBody(id) {
  if (id === "feed") {
    return "Publish ingest and Process sort CAD / BOQ into the parts bank. Filenames stay. The runtime loop feeds part_types — vendor catalogues do not create them. Authored Promote can unlock Formations while this mint continues.";
  }
  if (id === "formations") {
    return "The three take physical shape here. Form is object families from the minted library. Formless is area / surface kits (authored Promote, not a name dictionary). Fix is the fittings lane when RCD² rows exist. Pattern decides Form vs Formless so dimensions and tolerances can be honest.";
  }
  if (id === "detail") {
    return "Last depth: engineered so operations can produce (as-built). Fix placement and readiness (RCD² terminations, not paperwork), ONM compound bind (sizes without flooding STEP files), OSM interface into the three (not a fourth modality), then Withdraw Approve. When this is honest, the climb ends — we do not open a fourth stage. Silence is not consent; we never invent a percent complete or a tolerance meter.";
  }
  return "";
}

/**
 * @param {string} id
 */
export function depthStageAfter(id) {
  if (id === "feed") {
    return "After types exist or authored Promote: Formations can start — classify Form · Formless.";
  }
  if (id === "formations") {
    return "Formations can hold while Detail is already live — placement, bind, Approve.";
  }
  if (id === "detail") {
    return "That's the end: operations produce (as-built). Optimization is not the next phase.";
  }
  return "";
}

/**
 * Pathway for the active stage (same panels the board already uses).
 * @param {string} active
 * @param {{ bidOpened?: boolean, rootPanelId?: string }} [opts]
 */
export function depthStagePanelId(active, opts = {}) {
  const root = String(opts.rootPanelId || "").trim();
  if (root) return root;
  if (active === "feed") return opts.bidOpened ? "components" : "versions";
  if (active === "formations") return "loop_monitor";
  if (active === "detail") return "rcd";
  return "";
}

/**
 * Caption under the rail.
 * @param {ReturnType<typeof resolveFffDepthSignals>} sig
 */
export function depthStageCaption(sig) {
  if (sig.active === "feed") {
    return "Active depth: Feed — ingest / sort / mint. Promote can unlock Formations while Feed mint continues.";
  }
  if (sig.active === "formations") {
    return sig.typesExist
      ? "Active depth: Formations — the three take shape. Detail can be live on other paths; Promote unlocked Formations while Feed mint continues."
      : "Active depth: Formations — same as Do this #1. Feed count is not available (not skipped, not invented).";
  }
  if (sig.active === "detail") {
    return "Active depth: Detail — engineered / as-built path. Finish placement, bind, Approve so operations can produce.";
  }
  return "Detail engineered — operations can produce (as-built). That's the end of this climb.";
}

/**
 * Detail engineering facets — evidence only, never a % meter.
 * @param {ReturnType<typeof resolveFffDepthSignals>} sig
 */
export function buildDetailEngineeringFacets(sig) {
  const s = sig?.streams;
  const fixState = !s
    ? "wait"
    : sig.fixAbsent
      ? "wait"
      : sig.fixUnready
        ? "owed"
        : "cleared";
  const onmState = sig.onmEvidence
    ? "cleared"
    : sig.patternGreen && !sig.formationsOwed
      ? "owed"
      : "wait";
  const osmState = !s
    ? "wait"
    : !s.osmPresent
      ? "cleared"
      : sig.osmUnbound
        ? "owed"
        : "cleared";
  const approveOwed = Boolean(sig.needDraft || sig.readyForApprove || (sig.deliverables || 0) > 0);
  const approveState = approveOwed
    ? "owed"
    : sig.onmEvidence
      ? "cleared"
      : "wait";
  return [
    {
      id: "fix",
      label: "Fix placement",
      state: fixState,
      line:
        fixState === "owed"
          ? "RCD² rows exist but ready_count = 0 — placement / terminations still owe."
          : fixState === "cleared"
            ? "Fix ready on this reading (fittings, not PDFs)."
            : "Fix lane waits on Formations — not skipped.",
    },
    {
      id: "onm",
      label: "ONM bind",
      state: onmState,
      line:
        onmState === "owed"
          ? "Compound bind still owed — sizes from the matrix, not one STEP per room."
          : onmState === "cleared"
            ? "ONM evidence present on this reading."
            : "ONM waits on formation evidence — we never invent bound. Detail can still be live on other paths.",
    },
    {
      id: "osm",
      label: "OSM interface",
      state: osmState,
      line:
        osmState === "owed"
          ? "Owner-supplied lines still unbound into Form · Formless · Fix."
          : s && !s.osmPresent
            ? "No OSM lines on this reading — not a missing modality."
            : osmState === "cleared"
              ? "OSM quiet or bound on this reading."
              : "OSM not available on this reading.",
    },
    {
      id: "approve",
      label: "Approve",
      state: approveState,
      line:
        approveState === "owed"
          ? "Withdraw still owes a human Approve — silence ≠ consent."
          : approveState === "cleared"
            ? "Approve corridor quiet on this reading."
            : "Approve waits on ONM / detail — never auto-Go.",
    },
  ];
}

/**
 * One progress line for One Move — replaces SOS "Rung x of 5" when depth exists.
 * @param {object|null|undefined} depth
 */
function depthRowModality(input) {
  const row = input?.row && typeof input.row === "object" ? input.row : null;
  const payload = row?.payload && typeof row.payload === "object" ? row.payload : {};
  const tokens = [input?.dfma_modality, row?.dfma_modality, payload.dfma_modality]
    .map((value) => String(value ?? "").trim().toLowerCase())
    .filter(Boolean);
  if (!tokens.length) return null;
  const authored = tokens.find((token) => token === "form" || token === "formless" || token === "fix");
  if (authored) {
    const label = authored === "formless" ? "Formless" : authored === "fix" ? "Fix" : "Form";
    return { f: authored, source: "authored", label };
  }
  return { f: "", source: "unknown", label: "not set", firstMove: "Author the modality" };
}

export function oneMoveDepthLine(depth) {
  if (!depth || typeof depth !== "object") return "";
  if (depth.rowModality?.source === "unknown") return "not set — Author the modality";
  if (depth.active === "quiet") return "Engineered · as-built · end";
  const stages = Array.isArray(depth.stages) ? depth.stages : [];
  const idx = stages.findIndex((s) => s?.id === depth.active);
  if (idx < 0) return "";
  return `${stages[idx].short}`;
}

/**
 * Pure depth model for board / One Move / cadence / zones.
 * @param {Parameters<typeof resolveFffDepthSignals>[0]} [input]
 */
export function buildFffDepthStageModel(input = {}) {
  const sig = resolveFffDepthSignals(input);
  const stages = FFF_DEPTH_STAGES.map((meta) => {
    const state =
      meta.id === "feed"
        ? sig.feedState
        : meta.id === "formations"
          ? sig.formationsState
          : sig.detailState;
    return {
      id: meta.id,
      n: meta.n,
      short: meta.short,
      label: meta.label,
      role: meta.role,
      state,
      color: fffDepthStageColor(meta.id),
      body: depthStageBody(meta.id),
      evidence: depthEvidenceLine(meta.id, sig),
      after: depthStageAfter(meta.id),
      active: sig.active === meta.id,
      facets:
        meta.id === "detail" ? buildDetailEngineeringFacets(sig) : [],
    };
  });
  const activeMeta = stages.find((s) => s.active) || null;
  const model = {
    face: FFF_DEPTH_STAGES_FACE,
    bridge: FFF_DEPTH_STAGES_BRIDGE,
    colorFace: FFF_DEPTH_COLOR_FACE,
    active: sig.active,
    activeColor: fffDepthStageColor(sig.active),
    caption: depthStageCaption(sig),
    liveLine: liveCadenceLineForDepth(sig.active),
    panelId: depthStagePanelId(sig.active, {
      bidOpened: Boolean(input.bidOpened),
      rootPanelId: "",
    }),
    stages,
    activeLabel: activeMeta ? activeMeta.label : "Detail engineered — produce",
    signals: sig,
  };
  const rowModality = depthRowModality(input);
  if (rowModality) model.rowModality = rowModality;
  noteFffDepthStage(model);
  return model;
}
