/**
 * Platform Command climb clarity — one root Do-this, collapse echoes,
 * and the same focus face on board / Next strip / dock.
 *
 * Until Pattern is green, Approve / gate / factory / PO / deliverables are
 * second-gear noise that make "step 3" feel like an unsolvable wall.
 * After Pattern green, Formations WIP still owns the click — drop Detail
 * stamps (Approve / Withdraw / ONM bind) until Formations is quiet.
 * Then panel-dedupe so two rows never fight for one click.
 */

import { gpsAskLine } from "./resolution_seek.js";
import { formationsIdentified } from "./formed_formless.js";
import { downstreamOnmRcdSatisfied } from "./climb_rank_monotonic.js";
import { bidContext } from "./state/stores.js";
import { bidIsOpened } from "./open_stamps.js";

/** Max actionable rows on the Shared problem board after collapse. */
export const CLIMB_FOCUS_MAX = 3;

/** Day-one / founder face for Platform Command as climb step 3 after Open. */
export const CLIMB_STEP3_FACE = "Step 3 · Platform Command";

/** Honest face while Do this #1 is still Versions Process / Open (not Platform yet). */
export const CLIMB_OPEN_FIRST_FACE = "Open first — then Platform Command";

/** Honest face while Do this #1 is still STEP library mint (parts bank empty). */
export const CLIMB_STEP_LIBRARY_FACE = "STEP library — then Platform Command";

/** After Open, empty extract is Re-Process — never "Open first" again. */
export const CLIMB_REPROCESS_FACE = "Re-Process — extract is empty";

/**
 * Step chrome for board / Next / dock — never stamp "Step 3 · Platform Command"
 * while Do this #1 still pathways to Versions or STEP library (operator loop).
 * @param {string} [panelId]
 * @param {{ rootId?: string, bidOpened?: boolean }} [opts]
 * @returns {string}
 */
export function climbStepFaceForPanel(panelId, opts = {}) {
  const id = String(panelId || "").trim();
  const rootId = String(opts.rootId || "").trim();
  const opened = Boolean(opts.bidOpened);
  if (
    (id === "versions" || id === "bid_upload" || id === "files") &&
    opened &&
    rootId.startsWith("extract:")
  ) {
    return CLIMB_REPROCESS_FACE;
  }
  if (id === "versions" || id === "bid_upload" || id === "files") return CLIMB_OPEN_FIRST_FACE;
  if (id === "components") return CLIMB_STEP_LIBRARY_FACE;
  return CLIMB_STEP3_FACE;
}

/** Upstream ids preferred as the single root cause before Pattern green. */
const UPSTREAM_ROOT_IDS = Object.freeze([
  "extract:part_index",
  "extract:boq_scope",
  "extract:viewer_geometry",
  "extract:dwg_convert",
  "extract:pdf_proposals",
  "inputs:parts_bank",
  "sos:parts",
  "fff:pattern_gate",
  "sos:pattern_family",
  "sos:pattern",
  "fff:library_empty",
  "fff:unclassified",
]);

/** What unlocks after the operator clears Do this #1 (honesty, not a fake green). */
const AFTER_CLEAR_BY_ROOT = Object.freeze({
  "extract:part_index":
    "After part_index has rows: mint types in STEP library, then Pattern.",
  "extract:boq_scope":
    "After boq_lines match scoped trades: continue the climb — costing can count.",
  "extract:viewer_geometry":
    "After the 3D model is back: the canvas can load — already Open is enough; do not Open again.",
  "extract:dwg_convert":
    "After DWG converts or is exported: Request reprocess so geometry can extract.",
  "extract:pdf_proposals":
    "After pdf_boq_proposals exist: review them in Data, then continue the climb.",
  "inputs:parts_bank":
    "After types exist or authored Promote: follow Do this #1 — Loop Monitor when Pattern is the root.",
  "evidence:chain":
    "After the chain verifies and a fresh evidence_pack lands: this bid can face a board.",
  "sos:parts":
    "After Parts: Finish Pattern in Loop Monitor, then return here for FFF WIP.",
  "fff:pattern_gate":
    "After Pattern green: clear Form · Formless · Fix WIP. ONM bind only if a family is owed.",
  "sos:pattern_family":
    "After Pattern green: clear Form · Formless · Fix WIP. ONM bind only if a family is owed.",
  "sos:pattern":
    "After Pattern green: clear Form · Formless · Fix WIP. ONM bind only if a family is owed.",
  "fff:library_empty":
    "After library mints: classify Form / Formless, then Fix / OSM if owed.",
  "fff:unclassified":
    "After families classified: Fix / OSM if owed. ONM only if a family is owed and Pattern stays green.",
  "fff:fix_absent":
    "After Fix lane exists: ONM bind only if a family is owed, then Withdraw Approve.",
  "fff:fix_unready":
    "After Fix ready: ONM bind only if a family is owed, then Withdraw Approve.",
  "fff:formless_gap":
    "After Formless kits: Fix / OSM if owed. ONM only if a family is owed.",
  "fff:osm_unbound":
    "After OSM bound: ONM only if a family is owed, then Withdraw Approve.",
  "sos:rcd_site_instances":
    "After RCD / Fix instances: ONM bind if owed, then Withdraw.",
  "sos:compound_step":
    "After ONM compound bind: Withdraw Approve — silence is not consent.",
  "sos:production":
    "After this production hold: the next owed climb face appears — we never invent green.",
  governance:
    "After the STEP decision: return to Platform Command for the next owed face.",
});

/** @type {null|{
 *   rootCauseId: string,
 *   focusLine: string,
 *   afterClearLine: string,
 *   collapsedLine: string,
 *   stepFace: string,
 *   nextStripLine: string,
 *   doThisTitle: string,
 *   panelId: string,
 *   hiddenByCollapse: number,
 *   bidKey: string,
 * }} */
let _lastClimbFocus = null;

/** @type {Set<(focus: typeof _lastClimbFocus) => void>} */
const _focusListeners = new Set();

/**
 * Stable bid identity so a previous bid's Do this #1 cannot leak onto the GPS.
 * @param {object|null|undefined} bidContext
 * @returns {string}
 */
export function climbFocusBidKey(bidContext) {
  if (!bidContext || typeof bidContext !== "object") return "";
  const prefix = String(
    bidContext.keyPrefix || bidContext.prefix || bidContext.key_prefix || bidContext.spacesKeyPrefix || "",
  ).replace(/\/+$/, "");
  if (prefix) return prefix;
  const project = String(bidContext.project || "").trim();
  const bid = String(bidContext.bid || "").trim();
  if (project && bid) return `${project}/${bid}`;
  return String(bidContext.bid || bidContext.project || "").trim();
}

function emitClimbFocus() {
  for (const fn of _focusListeners) {
    try {
      fn(_lastClimbFocus);
    } catch {
      /* listener is best-effort */
    }
  }
}

/**
 * Remember last board focus so dock / chrome / spine GPS share the same face.
 * @param {object|null} focus
 */
export function noteClimbFocus(focus) {
  _lastClimbFocus =
    focus && typeof focus === "object" && String(focus.rootCauseId || "").trim()
      ? {
          rootCauseId: String(focus.rootCauseId || ""),
          focusLine: String(focus.focusLine || ""),
          afterClearLine: String(focus.afterClearLine || ""),
          collapsedLine: String(focus.collapsedLine || ""),
          stepFace: String(focus.stepFace || CLIMB_STEP3_FACE),
          nextStripLine: String(focus.nextStripLine || ""),
          doThisTitle: String(focus.doThisTitle || ""),
          panelId: String(focus.panelId || ""),
          hiddenByCollapse: Math.max(0, Number(focus.hiddenByCollapse) || 0),
          bidKey: String(focus.bidKey || "").trim(),
        }
      : null;
  emitClimbFocus();
  return _lastClimbFocus;
}

/** @returns {typeof _lastClimbFocus} */
export function readClimbFocus() {
  return _lastClimbFocus;
}

/**
 * Spine / dock re-paint when the board names a new Do this #1.
 * @param {(focus: typeof _lastClimbFocus) => void} fn
 * @returns {() => void}
 */
export function subscribeClimbFocus(fn) {
  if (typeof fn !== "function") return () => {};
  _focusListeners.add(fn);
  return () => {
    _focusListeners.delete(fn);
  };
}

/** Test seam. */
export function _resetClimbFocusForTests() {
  _lastClimbFocus = null;
  emitClimbFocus();
}

/**
 * Waiting-chip projection of the board's Do this #1 (GPS = board, not a bounce).
 * @param {{ bidContext?: object|null, snap?: string }} [input]
 * @returns {null | {
 *   state: "waiting",
 *   label: string,
 *   detail: string,
 *   pathway: { id: string },
 *   shortLine: string,
 *   signal: "climb_focus",
 * }}
 */
export function waitingFromClimbFocus(input = {}) {
  const focus = readClimbFocus();
  const panelId = String(focus?.panelId || "").trim();
  const root = String(focus?.rootCauseId || "").trim();
  const nextStripLine = String(focus?.nextStripLine || "").trim();
  // Procurement is a lane on the rich as-built — not a GPS hop (never unmute Quiet for a PO).
  if (panelId === "procurement" || root.startsWith("procurement:")) return null;
  if (!panelId || !nextStripLine) return null;
  const liveKey = climbFocusBidKey(input.bidContext);
  const focusKey = String(focus.bidKey || "").trim();
  if (focusKey && liveKey && focusKey !== liveKey) return null;
  const suffix = String(input.snap || "");
  const ask = gpsAskLine(focus.rootCauseId);
  const title =
    ask || String(focus.doThisTitle || "").trim() || nextStripLine;
  const detail = [focus.focusLine, focus.afterClearLine]
    .map((s) => String(s || "").trim())
    .filter(Boolean)
    .join(" ");
  return {
    state: "waiting",
    label: title,
    detail: `${detail || nextStripLine}${suffix}`,
    pathway: { id: panelId },
    shortLine: `Next: ${title}${suffix}`,
    signal: "climb_focus",
  };
}

/**
 * One problem per panel — first after rank wins.
 * @param {object[]} problems
 * @returns {object[]}
 */
export function dedupeProblemsByPanel(problems) {
  const rows = Array.isArray(problems) ? problems.slice() : [];
  /** @type {Map<string, object>} */
  const seen = new Map();
  /** @type {object[]} */
  const out = [];
  for (const p of rows) {
    const panel = String(p?.panelId || "").trim();
    if (!panel) {
      out.push(p);
      continue;
    }
    if (seen.has(panel)) {
      // Named extract gaps may share Versions / Data — keep each counted class.
      if (String(p?.id || "").startsWith("extract:")) out.push(p);
      continue;
    }
    seen.set(panel, p);
    out.push(p);
  }
  return out;
}

/**
 * True when the board already has an upstream climb root (Parts / Pattern / FFF).
 * @param {object[]} problems
 */
function hasUpstreamClimbRoot(problems) {
  return (Array.isArray(problems) ? problems : []).some((p) => {
    const id = String(p?.id || "");
    if (id.startsWith("extract:")) return true;
    if (id.startsWith("fff:") && id !== "fff:optimize_second") return true;
    return UPSTREAM_ROOT_IDS.some(
      (root) => id === root || id.startsWith(`${root}`),
    );
  });
}

function isFormationsClimbRoot(id) {
  const key = String(id || "");
  if (key === "fff:pattern_gate" || key === "fff:library_empty") return true;
  if (key === "fff:unclassified" || key === "fff:formless_gap") return true;
  if (key === "fff:fix_absent") return true;
  if (key === "sos:pattern" || key === "sos:pattern_family") return true;
  return false;
}

function hasFormationsClimbRoot(problems) {
  return (Array.isArray(problems) ? problems : []).some((p) =>
    isFormationsClimbRoot(p?.id),
  );
}

function isDetailStampId(id) {
  const key = String(id || "");
  if (key === "gate:no_go") return true;
  if (key.startsWith("approve:")) return true;
  if (key === "deliverables:awaiting") return true;
  if (key === "sos:compound_step") return true;
  if (key === "fff:osm_unbound" || key === "fff:fix_unready") return true;
  if (key === "evidence:chain") return true;
  return false;
}

/**
 * Drop Approve / gate / factory / PO / deliverables while an upstream climb
 * root is still owed — those are not the climb move yet.
 * Approve-only boards (no Parts/Pattern/FFF root) stay intact.
 * After Pattern green, Formations WIP still drops Detail stamps (Approve /
 * Withdraw / ONM bind) so Approve stays the last lane.
 * @param {object[]} problems
 * @param {{ patternGreen?: boolean }} [opts]
 * @returns {object[]}
 */
export function filterPrematureMidClimb(problems, opts = {}) {
  const rows = Array.isArray(problems) ? problems : [];
  if (Boolean(opts.patternGreen)) {
    if (!hasFormationsClimbRoot(rows)) return rows;
    return rows.filter((p) => !isDetailStampId(p?.id));
  }
  if (!hasUpstreamClimbRoot(rows)) return rows;
  return rows.filter((p) => {
    const id = String(p?.id || "");
    if (id === "gate:no_go") return false;
    if (id.startsWith("approve:")) return false;
    if (id === "deliverables:awaiting") return false;
    if (id === "factory" || id.startsWith("factory:")) return false;
    if (id.startsWith("procurement:")) return false;
    if (id === "decisions") return false;
    if (id.startsWith("modality:")) return false;
    return true;
  });
}

/**
 * Drop suggested:next when another row already owns that panel.
 * @param {object[]} problems
 */
function dropSuggestedEcho(problems) {
  return problems.filter((p) => {
    if (String(p?.id || "") !== "suggested:next") return true;
    const panel = String(p?.panelId || "");
    return !problems.some(
      (o) =>
        String(o?.id || "") !== "suggested:next" &&
        String(o?.panelId || "") === panel,
    );
  });
}

/**
 * Pick preferred upstream root when Pattern is not green.
 * @param {object[]} problems
 * @returns {object|null}
 */
function pickUpstreamRoot(problems, opts = {}) {
  const skipPartsLock = Boolean(opts.skipPartsLock);
  for (const id of UPSTREAM_ROOT_IDS) {
    if (skipPartsLock && (id === "inputs:parts_bank" || id === "sos:parts")) {
      continue;
    }
    const hit = problems.find(
      (p) => String(p?.id || "") === id || String(p?.id || "").startsWith(`${id}`),
    );
    if (hit) return hit;
  }
  return problems[0] || null;
}

/**
 * @param {string} rootId
 * @returns {string}
 */
export function afterClearLineForRoot(rootId) {
  const id = String(rootId || "").trim();
  if (!id) return "";
  if (AFTER_CLEAR_BY_ROOT[id]) return AFTER_CLEAR_BY_ROOT[id];
  if (id.startsWith("formless:")) return AFTER_CLEAR_BY_ROOT["fff:formless_gap"];
  if (id === "fixing:fit") return AFTER_CLEAR_BY_ROOT["fff:fix_unready"];
  if (id.startsWith("fff:")) {
    return "After this FFF gap: continue the climb (ONM only if a family is owed, then Withdraw).";
  }
  if (id.startsWith("extract:")) {
    return "After this extraction gap: Request reprocess / open the named panel — then the climb can count.";
  }
  if (id.startsWith("sos:")) {
    return "After this SOS rung: return to Platform Command — FFF WIP is the real climb.";
  }
  return "After Do this #1: the next owed climb face appears here — we never invent green.";
}

/**
 * @param {number} hidden
 * @param {boolean} patternGreen
 */
function collapsedLineFor(hidden, patternGreen) {
  const n = Math.max(0, Number(hidden) || 0);
  if (n <= 0) return "";
  // Template keys stay stable for i18n; paint replaces {n}.
  const template = patternGreen
    ? "+{n} quieter — clear Do this #1 first."
    : "+{n} quieter until Pattern is green (Approve / gate / factory wait).";
  return template.replace("{n}", String(n));
}

/**
 * Build the shared focus face used by board, Next strip, and dock.
 * @param {{
 *   rootCauseId?: string,
 *   focusLine?: string,
 *   hiddenByCollapse?: number,
 *   doThisTitle?: string,
 *   panelId?: string,
 *   patternGreen?: boolean,
 *   bidKey?: string,
 *   bidOpened?: boolean,
 * }} [input]
 */
export function buildClimbFocusFace(input = {}) {
  const rootCauseId = String(input.rootCauseId || "").trim();
  const doThisTitle = String(input.doThisTitle || "").trim();
  const panelId = String(input.panelId || "").trim();
  const hiddenByCollapse = Math.max(0, Number(input.hiddenByCollapse) || 0);
  const patternGreen = Boolean(input.patternGreen);
  const focusLine = String(input.focusLine || "").trim();
  const afterClearLine = afterClearLineForRoot(rootCauseId);
  const collapsedLine = collapsedLineFor(hiddenByCollapse, patternGreen);
  const stepFace = climbStepFaceForPanel(panelId, {
    rootId: rootCauseId,
    bidOpened: Boolean(input.bidOpened),
  });
  const nextStripLine = doThisTitle
    ? `${stepFace} — Clear Do this #1: ${doThisTitle}`
    : focusLine
      ? `${stepFace} — ${focusLine}`
      : stepFace;
  return {
    rootCauseId,
    focusLine,
    afterClearLine,
    collapsedLine,
    stepFace,
    nextStripLine,
    doThisTitle,
    panelId,
    hiddenByCollapse,
    bidKey: String(input.bidKey || "").trim(),
  };
}

/**
 * Collapse the Shared problem board to a climbable stack.
 *
 * @param {object[]} problems  already priority-sorted
 * @param {{ patternGreen?: boolean, bidKey?: string, streams?: object|null, sosLadder?: object|null, bidOpened?: boolean }} [opts]
 * @returns {{
 *   problems: object[],
 *   hiddenByCollapse: number,
 *   rootCauseId: string,
 *   focusLine: string,
 *   afterClearLine: string,
 *   collapsedLine: string,
 *   stepFace: string,
 *   nextStripLine: string,
 *   doThisTitle: string,
 *   panelId: string,
 *   bidKey: string,
 * }}
 */
export function collapseClimbEchoes(problems, opts = {}) {
  const bidKey = String(opts.bidKey || "").trim();
  const emptyFace = buildClimbFocusFace({ bidKey });
  const incoming = Array.isArray(problems) ? problems.slice() : [];
  if (!incoming.length) {
    return {
      problems: [],
      hiddenByCollapse: 0,
      ...emptyFace,
    };
  }

  const patternGreen = Boolean(opts.patternGreen);
  const promoted = formationsIdentified(opts.streams);
  const skipPartsLock = promoted || Boolean(opts.skipPartsLock);
  const downstreamDone = downstreamOnmRcdSatisfied(opts.sosLadder);
  // Preserve caller order — buildSharedProblemBoard already ranked + promoted Do this #1.
  let working = filterPrematureMidClimb(incoming, { patternGreen });
  working = dedupeProblemsByPanel(working);
  working = dropSuggestedEcho(working);
  if (downstreamDone || Boolean(opts.skipPartsLock)) {
    working = working.filter((p) => String(p?.id || "") !== "inputs:parts_bank");
  }

  /** @param {object[]} focused @param {string} focusLine */
  const pack = (focused, focusLine) => {
    const top = focused[0] || null;
    const hiddenByCollapse = Math.max(0, incoming.length - focused.length);
    const face = buildClimbFocusFace({
      rootCauseId: String(top?.id || ""),
      focusLine,
      hiddenByCollapse,
      doThisTitle: String(top?.title || "").trim(),
      panelId: String(top?.panelId || "").trim(),
      patternGreen,
      bidKey,
      bidOpened:
        opts.bidOpened !== undefined
          ? Boolean(opts.bidOpened)
          : bidIsOpened(bidContext.get?.() || null),
    });
    noteClimbFocus(face);
    return {
      problems: focused,
      hiddenByCollapse,
      ...face,
    };
  };

  // Empty parts bank owns the board unless Promote already unlocked Formations
  // or ONM → RCD² already completed (do not restart STEP library).
  const extractPartIndex = working.find(
    (p) => String(p?.id || "") === "extract:part_index",
  );
  if (extractPartIndex && !skipPartsLock && !downstreamDone) {
    const extracts = working.filter((p) =>
      String(p?.id || "").startsWith("extract:"),
    );
    return pack(
      extracts,
      "One climb move — name the extraction gap (part_index empty). Other FFF stays off until extract has rows.",
    );
  }
  const partsBank = working.find((p) => String(p?.id || "") === "inputs:parts_bank");
  if (partsBank && !skipPartsLock && !downstreamDone) {
    const recons = working.filter((p) => String(p?.id || "").startsWith("recon:"));
    return pack(
      [partsBank, ...recons].slice(0, CLIMB_FOCUS_MAX),
      "One climb move — clear Do this #1 (parts bank). Other FFF issues stay off until types exist or authored Promote.",
    );
  }

  if (!patternGreen) {
    const root = pickUpstreamRoot(working, { skipPartsLock });
    if (root) {
      const rest = working.filter(
        (p) =>
          String(p?.id || "") !== String(root.id || "") &&
          String(p?.panelId || "") !== String(root.panelId || ""),
      );
      const focused = [root, ...dedupeProblemsByPanel(rest)].slice(
        0,
        CLIMB_FOCUS_MAX,
      );
      return pack(
        focused,
        focused.length > 1
          ? "One climb move — clear Do this #1 first. Echoes collapsed until Pattern is green."
          : "One climb move — clear Do this #1 to leave Platform Command.",
      );
    }
  }

  const focused = working.slice(0, CLIMB_FOCUS_MAX);
  return pack(
    focused,
    focused.length > 1
      ? "One climb move — clear Do this #1 first; later rows wait."
      : focused.length === 1
        ? "One climb move — clear Do this #1 to keep climbing."
        : "",
  );
}
