/**
 * FFF WIP face — Platform Command primary cadence (upgrade, not a break).
 *
 * Form · Formless · Fix inchoateness is the real climb WIP. Layers (Loop /
 * ONM / RCD / Data) are pathways to clear it — not competing primaries.
 * Optimization (compound / reuse) stays second gear; never invent %.
 *
 * Evidence-only: reuses summarizeFormedFormlessStreams + nextFormedFormlessAction.
 */

import {
  nextFormedFormlessAction,
  summarizeFormedFormlessStreams,
} from "./formed_formless.js";
import {
  FORMED_FORMLESS_OPT_FACE,
  PLATFORM_COMMAND_FFF_WIP_FACE,
  FFF_WIP_DO_THIS_LABEL,
  FFF_WIP_CONTINUE_LABEL,
  FFF_WIP_OPEN_LABEL,
} from "./sos_doctrine.js";

/** Last Production Command streams — so waiting chips can tip FFF WIP without a store. */
let _cachedStreams = null;
/** @type {boolean|undefined} */
let _cachedPatternGreen = undefined;

/**
 * Remember FFF streams from Platform Command refresh (fail-open elsewhere).
 * @param {object|null|undefined} streams
 * @param {boolean} [patternGreen]
 */
export function noteFffWipStreams(streams, patternGreen) {
  if (streams === null) {
    _cachedStreams = null;
    _cachedPatternGreen = undefined;
    return;
  }
  if (streams != null && typeof streams === "object") {
    _cachedStreams = streams;
  }
  if (patternGreen !== undefined) _cachedPatternGreen = Boolean(patternGreen);
}

/** @returns {{ streams: object|null, patternGreen: boolean|undefined }} */
export function readFffWipStreams() {
  return {
    streams: _cachedStreams,
    patternGreen: _cachedPatternGreen,
  };
}

/** @deprecated Prefer PLATFORM_COMMAND_FFF_WIP_FACE from sos_doctrine.js */
export { PLATFORM_COMMAND_FFF_WIP_FACE };
/**
 * @param {object|null|undefined} streams
 * @param {{ patternGreen?: boolean }} [opts]
 * @returns {boolean}
 */
export function hasFffWipOwed(streams, opts = {}) {
  if (streams == null || typeof streams !== "object") return false;
  const s = summarizeFormedFormlessStreams(streams);
  const patternGreen = Boolean(opts.patternGreen);
  if (!patternGreen) return true;
  if (!s.libraryPresent || (s.formlessKits === 0 && s.formedFamilies === 0)) return true;
  if (s.unclassified > 0) return true;
  if (!s.fixingOnlyPresent) return true;
  if (s.fixingOnlyPresent && s.fixingOnlyReady === 0) return true;
  if (s.formlessKits === 0 && s.formedFamilies > 0) return true;
  if (
    s.osmPresent &&
    (s.osmUnboundCount == null ? Number(s.osmCount) > 0 : Number(s.osmUnboundCount) > 0)
  ) {
    return true;
  }
  return false;
}

/**
 * Ranked FFF inchoateness problems for the Shared problem board.
 * Ids are stable (`fff:*`) so waiting chip / board can promote them.
 *
 * @param {{
 *   streams?: object|null,
 *   patternGreen?: boolean,
 * }} [input]
 * @returns {Array<{
 *   id: string,
 *   priority: "p0"|"p1"|"p2",
 *   title: string,
 *   evidence: string,
 *   panelId: string,
 *   wip: boolean,
 * }>}
 */
export function fffWipBoardProblems(input = {}) {
  const streams = input.streams;
  if (streams == null || typeof streams !== "object") return [];
  const patternGreen = Boolean(input.patternGreen);
  const s = summarizeFormedFormlessStreams(streams);
  const next = nextFormedFormlessAction({
    patternGreen,
    streams,
    showProductionMetrics: true,
  });
  const panelId = String(next?.panelId || "manufacturing").trim() || "manufacturing";
  const action = String(next?.action || "").trim();
  const title = String(next?.title || "").trim();
  /** @type {Array<{ id: string, priority: "p0"|"p1"|"p2", title: string, evidence: string, panelId: string, wip: boolean }>} */
  const out = [];

  if (!patternGreen) {
    out.push({
      id: "fff:pattern_gate",
      priority: "p1",
      title: "FFF WIP — Finish Pattern (gates Form · Formless · Fix)",
      evidence:
        action ||
        "Pattern green gates all three modalities. Open Loop Monitor — clear Parts + Pattern before Scene Distribution.",
      panelId: "loop_monitor",
      wip: true,
    });
    return out;
  }

  if (!s.libraryPresent || (s.formlessKits === 0 && s.formedFamilies === 0)) {
    out.push({
      id: "fff:library_empty",
      priority: "p1",
      title: "FFF WIP — Promote Formless / mint library",
      evidence:
        action ||
        "No Form · Formless families yet — promote area/surface kits in Loop Monitor or finish Process so the library mints.",
      panelId: "loop_monitor",
      wip: true,
    });
  }
  if (s.unclassified > 0) {
    out.push({
      id: "fff:unclassified",
      priority: "p1",
      title: "FFF WIP — unclassified families need Form / Formless",
      evidence:
        action ||
        `${s.unclassified} library famil${s.unclassified === 1 ? "y is" : "ies are"} not yet Form / Formless — Promote kits so authored modality lands.`,
      panelId: "loop_monitor",
      wip: true,
    });
  }
  if (!s.fixingOnlyPresent) {
    out.push({
      id: "fff:fix_absent",
      priority: "p1",
      title: "FFF WIP — Fix lane not available",
      evidence:
        action ||
        "Fix (fittings) is not available — RCD² site instances missing. Empty is honest until RCD authors placement.",
      panelId: "rcd",
      wip: true,
    });
  } else if (s.fixingOnlyReady === 0) {
    out.push({
      id: "fff:fix_unready",
      priority: "p1",
      title: "FFF WIP — Fix present but ready_count is 0",
      evidence:
        action ||
        "RCD² rows exist but no Fix is ready — fill placement / terminations (or na + reason) in RCD.",
      panelId: "rcd",
      wip: true,
    });
  }
  if (s.formlessKits === 0 && s.formedFamilies > 0) {
    out.push({
      id: "fff:formless_gap",
      priority: "p1",
      title: "FFF WIP — Form named; Formless path missing",
      evidence:
        action ||
        "Form object production is named — promote Formless area/surface kits so production ships Form + path under one install pull.",
      panelId: "loop_monitor",
      wip: true,
    });
  }
  if (
    s.osmPresent &&
    (s.osmUnboundCount == null ? Number(s.osmCount) > 0 : Number(s.osmUnboundCount) > 0)
  ) {
    const n = s.osmUnboundCount != null ? s.osmUnboundCount : s.osmCount;
    out.push({
      id: "fff:osm_unbound",
      priority: "p1",
      title: "FFF WIP — OSM lines unbound into Form · Formless · Fix",
      evidence:
        action ||
        `${n} owner-supplied line(s) still unbound — interface into Form · Formless · Fix in Data / Scope (not a fourth modality).`,
      panelId: "data",
      wip: true,
    });
  }

  // Second gear — optimization only when inchoateness is quiet and Approve corridor clear.
  if (
    !out.length &&
    !Boolean(input.approveCorridorOwed) &&
    (s.formedFamilies > 0 || s.formlessKits > 0)
  ) {
    out.push({
      id: "fff:optimize_second",
      priority: "p2",
      title: title || "FFF second gear — compound / reuse when published",
      evidence: FORMED_FORMLESS_OPT_FACE,
      panelId: panelId === "manufacturing" ? "onm" : panelId,
      wip: false,
    });
  }

  return out;
}

/**
 * Explicit Optimization (second gear) face when FFF WIP is quiet and parts exist.
 * Never a P0 — cite sealed FORMED_FORMLESS_OPT_FACE only.
 * @param {{
 *   streams?: object|null,
 *   patternGreen?: boolean,
 *   partTypes?: number|null,
 *   reuseRatio?: number|null,
 * }} [input]
 * @returns {string|null}
 */
export function optimizationSecondGearLine(input = {}) {
  const streams = input.streams;
  if (streams == null || typeof streams !== "object") return null;
  const patternGreen = Boolean(input.patternGreen);
  if (hasFffWipOwed(streams, { patternGreen })) return null;
  // Demote while Pattern → ONM → Create draft / Ready still owns Do this.
  if (input.approveCorridorOwed === true) return null;
  const signal = String(input.waitingSignal || "");
  if (
    signal === "onm_climb" ||
    signal === "create_draft" ||
    signal === "ready_for_approve" ||
    signal === "pattern_climb" ||
    signal === "fff_wip" ||
    signal === "platform_command" ||
    signal === "step_library"
  ) {
    return null;
  }
  const s = summarizeFormedFormlessStreams(streams);
  const partsOk =
    Number(input.partTypes) > 0 ||
    (input.reuseRatio != null && Number.isFinite(Number(input.reuseRatio))) ||
    s.formedFamilies > 0 ||
    s.formlessKits > 0;
  if (!partsOk) return null;
  return FORMED_FORMLESS_OPT_FACE;
}

/**
 * One-line WIP face for Platform Command chrome (honest empty when quiet).
 * @param {object|null|undefined} streams
 * @param {{ patternGreen?: boolean }} [opts]
 * @returns {string}
 */
export function fffWipFaceLine(streams, opts = {}) {
  const owed = hasFffWipOwed(streams, opts);
  if (!owed) {
    return "FFF WIP quiet — Detail engineered (as-built). Operations can produce. That's the end.";
  }
  const rows = fffWipBoardProblems({ streams, patternGreen: Boolean(opts.patternGreen) });
  const top = rows.find((r) => r.wip) || rows[0];
  if (!top) return PLATFORM_COMMAND_FFF_WIP_FACE;
  return `FFF WIP · ${top.title}`;
}

/**
 * Waiting-chip tip when FFF WIP still owes after STEP / PC visit.
 * @param {{
 *   streams?: object|null,
 *   patternGreen?: boolean,
 *   snap?: string,
 * }} [input]
 * @returns {null | {
 *   state: "waiting",
 *   label: string,
 *   detail: string,
 *   pathway: { id: string },
 *   shortLine: string,
 *   signal: "fff_wip",
 * }}
 */
export function fffWipWaitingTip(input = {}) {
  if (!hasFffWipOwed(input.streams, { patternGreen: Boolean(input.patternGreen) })) {
    return null;
  }
  const rows = fffWipBoardProblems({
    streams: input.streams,
    patternGreen: Boolean(input.patternGreen),
  });
  const top = rows.find((r) => r.wip) || rows[0];
  const snap = String(input.snap || "");
  const pathway = { id: "manufacturing" };
  const label = "FFF WIP — Platform Command";
  const detail = top
    ? `${top.title}${snap}. Clear on Platform Command Shared problem board (Do this #1). Layers are pathways — not a twin climb.`
    : `Form · Formless · Fix still inchoate${snap}. Open Platform Command — FFF WIP is the real climb.`;
  return {
    state: "waiting",
    label,
    detail,
    pathway,
    shortLine: `Next: ${label} →`,
    signal: "fff_wip",
  };
}

// Sealed CTA labels live in sos_doctrine.js; re-exported for climb surfaces.
export { FFF_WIP_DO_THIS_LABEL, FFF_WIP_CONTINUE_LABEL, FFF_WIP_OPEN_LABEL };

/**
 * Whether cached Production streams still show FFF inchoateness.
 * Unknown cache → false (do not invent WIP for glance/stability).
 * @returns {boolean}
 */
export function fffWipStillOwedFromCache() {
  const { streams, patternGreen } = readFffWipStreams();
  if (streams == null) return false;
  return hasFffWipOwed(streams, { patternGreen: Boolean(patternGreen) });
}

/**
 * Pathway label for Platform Command — FFF WIP when owed/unknown; quiet → open PC.
 * @param {{ continue?: boolean }} [opts]
 * @returns {string}
 */
export function fffWipPrimaryPathwayLabel(opts = {}) {
  const { streams, patternGreen } = readFffWipStreams();
  if (
    streams != null &&
    !hasFffWipOwed(streams, { patternGreen: Boolean(patternGreen) })
  ) {
    return opts.continue
      ? "Continue climb — Platform Command →"
      : "Do this: Open Platform Command →";
  }
  return opts.continue ? FFF_WIP_CONTINUE_LABEL : FFF_WIP_DO_THIS_LABEL;
}

/**
 * Empty-state / layer-panel pathway back to Platform Command FFF WIP.
 * Advertises when unknown or owed; null when modalities known quiet.
 * @returns {{ label: string, payload: { id: string }, why: string } | null}
 */
export function fffWipEmptyPathwayHint() {
  const { streams, patternGreen } = readFffWipStreams();
  if (
    streams != null &&
    !hasFffWipOwed(streams, { patternGreen: Boolean(patternGreen) })
  ) {
    return null;
  }
  return {
    label: FFF_WIP_OPEN_LABEL,
    payload: { id: "manufacturing" },
    why:
      streams != null
        ? fffWipFaceLine(streams, { patternGreen: Boolean(patternGreen) })
        : PLATFORM_COMMAND_FFF_WIP_FACE,
  };
}
