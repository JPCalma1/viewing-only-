/**
 * Day-one / week-two / deeper climb evidence.
 *
 * Fabrication graduation is evidence-based (parts / FFF quiet / Pattern green).
 * Session visit marks remain for Menu soft-collapse only — they do not advance
 * the day-one strip past STEP / Platform Command / Loop.
 */

import * as eventBus from "./event_bus.js";
import { hasFffWipOwed } from "./platform_fff_wip.js";
import { isSosPatternGreen } from "./sos_doctrine.js";

/** Quiet FFF modality streams for tests / fixtures (Pattern gated separately). */
export const QUIET_FFF_STREAMS = Object.freeze({
  library_present: true,
  formed_families: 4,
  formless_kits: 2,
  unclassified: 0,
  fixing_only_present: true,
  fixing_only_ready: 2,
  osm: { present: true, osm_count: 1, unbound_count: 0, bound_count: 1 },
});

const STEP_VISITED_KEY = "luxon.dayOne.stepLibraryVisited.v1";
const PLATFORM_VISITED_KEY = "luxon.dayOne.platformCommandVisited.v1";
const LOOP_VISITED_KEY = "luxon.dayOne.loopMonitorVisited.v1";
const ONM_VISITED_KEY = "luxon.dayOne.onmVisited.v1";

/** Bus topic — day-one strip / Next / Menu re-paint after STEP visit. */
export const DAY_ONE_STEP_VISITED = "day_one:step_library_visited";

/** Bus topic — Menu soft-collapse after Platform Command open. */
export const DAY_ONE_PLATFORM_VISITED = "day_one:platform_command_visited";

/** Bus topic — Menu soft-collapse after Loop Monitor open. */
export const DAY_ONE_LOOP_VISITED = "day_one:loop_monitor_visited";

/** Bus topic — widen Menu after ONM (Withdraw / Governance). */
export const DAY_ONE_ONM_VISITED = "day_one:onm_visited";

/**
 * @param {object|null|undefined} bidContext
 * @returns {string}
 */
export function dayOneBidKey(bidContext) {
  if (!bidContext || typeof bidContext !== "object") return "";
  const project = String(bidContext.project || "").trim();
  const bid = String(bidContext.bid || "").trim();
  if (!project && !bid) return "";
  return `${project}/${bid}`;
}

/**
 * @param {string} storageKey
 * @param {string} topic
 * @param {string|object|null|undefined} bidKeyOrContext
 * @param {Storage|null} [storage]
 */
function markVisited(storageKey, topic, bidKeyOrContext, storage = null) {
  const key =
    typeof bidKeyOrContext === "string"
      ? bidKeyOrContext.trim()
      : dayOneBidKey(bidKeyOrContext);
  if (!key) return;
  try {
    const store = storage || globalThis.sessionStorage;
    store?.setItem?.(storageKey, key);
  } catch {
    /* private mode / SSR */
  }
  try {
    eventBus.publish?.(topic, { bidKey: key });
  } catch {
    /* bus optional */
  }
}

/**
 * @param {string} storageKey
 * @param {string|object|null|undefined} bidKeyOrContext
 * @param {Storage|null} [storage]
 * @returns {boolean}
 */
function readVisited(storageKey, bidKeyOrContext, storage = null) {
  const key =
    typeof bidKeyOrContext === "string"
      ? bidKeyOrContext.trim()
      : dayOneBidKey(bidKeyOrContext);
  if (!key) return false;
  try {
    const store = storage || globalThis.sessionStorage;
    return store?.getItem?.(storageKey) === key;
  } catch {
    return false;
  }
}

/**
 * True when day-one / waiting chip may leave the STEP library tip.
 * Evidence only — visit alone does not graduate (Menu soft only).
 * SOS ① Parts pass counts when the ladder is live.
 * @param {object} [input]
 * @returns {boolean}
 */
export function hasDayOnePartsEvidence(input = {}) {
  // Live count is the only graduation. Unknown (null) and leftover reuse KPI /
  // stale SOS ① pass must not skip mint GPS — that bounced Feed to Issue.
  if (input.partTypes != null && Number.isFinite(Number(input.partTypes))) {
    return Number(input.partTypes) > 0;
  }
  return false;
}

/** @param {string|object|null|undefined} bidKeyOrContext @param {Storage|null} [storage] */
export function markStepLibraryVisited(bidKeyOrContext, storage = null) {
  markVisited(STEP_VISITED_KEY, DAY_ONE_STEP_VISITED, bidKeyOrContext, storage);
}

/** @param {string|object|null|undefined} bidKeyOrContext @param {Storage|null} [storage] */
export function readStepLibraryVisited(bidKeyOrContext, storage = null) {
  return readVisited(STEP_VISITED_KEY, bidKeyOrContext, storage);
}

/** @param {string|object|null|undefined} bidKeyOrContext @param {Storage|null} [storage] */
export function markPlatformCommandVisited(bidKeyOrContext, storage = null) {
  markVisited(
    PLATFORM_VISITED_KEY,
    DAY_ONE_PLATFORM_VISITED,
    bidKeyOrContext,
    storage,
  );
}

/** @param {string|object|null|undefined} bidKeyOrContext @param {Storage|null} [storage] */
export function readPlatformCommandVisited(bidKeyOrContext, storage = null) {
  return readVisited(PLATFORM_VISITED_KEY, bidKeyOrContext, storage);
}

/**
 * Platform Command day-one step done when FFF modality WIP is quiet (streams known).
 * Pattern green stays Loop Monitor graduation — evaluate owed with patternGreen:true
 * so Pattern does not double-block Platform. Visit alone is Menu soft only.
 * @param {object} [input]
 */
export function hasDayOnePlatformEvidence(input = {}) {
  if (input.fffWipCleared === true) return true;
  if (input.fffWipCleared === false) return false;
  if (input.streams != null && typeof input.streams === "object") {
    return !hasFffWipOwed(input.streams, { patternGreen: true });
  }
  return false;
}

/** @param {string|object|null|undefined} bidKeyOrContext @param {Storage|null} [storage] */
export function markLoopMonitorVisited(bidKeyOrContext, storage = null) {
  markVisited(LOOP_VISITED_KEY, DAY_ONE_LOOP_VISITED, bidKeyOrContext, storage);
}

/** @param {string|object|null|undefined} bidKeyOrContext @param {Storage|null} [storage] */
export function readLoopMonitorVisited(bidKeyOrContext, storage = null) {
  return readVisited(LOOP_VISITED_KEY, bidKeyOrContext, storage);
}

/**
 * Loop Monitor day-one step done only when Pattern is green (SOS evidence).
 * @param {object} [input]
 */
export function hasDayOneLoopMonitorEvidence(input = {}) {
  if (input.patternGreen === true) return true;
  if (input.patternGreen === false) return false;
  return isSosPatternGreen(input.sosLadder);
}

/** @param {string|object|null|undefined} bidKeyOrContext @param {Storage|null} [storage] */
export function markOnmVisited(bidKeyOrContext, storage = null) {
  markVisited(ONM_VISITED_KEY, DAY_ONE_ONM_VISITED, bidKeyOrContext, storage);
}

/** @param {string|object|null|undefined} bidKeyOrContext @param {Storage|null} [storage] */
export function readOnmVisited(bidKeyOrContext, storage = null) {
  return readVisited(ONM_VISITED_KEY, bidKeyOrContext, storage);
}

/**
 * Parse compound STEP bind status from ONM bridge notes / status string.
 * @param {string} [notesOrStatus]
 * @returns {boolean}
 */
function compoundBoundFromText(notesOrStatus) {
  const n = String(notesOrStatus || "").toLowerCase();
  if (!n) return false;
  if (n === "bound" || n === "bound_ref") return true;
  if (n.includes("compound=bound_ref")) return true;
  if (n.includes("compound=bound")) return true;
  if (n.includes("compound step bound") && !n.includes("bound_ref")) return true;
  return false;
}

/**
 * ONM day-one / waiting done when compound is bound (SOS / status), not visit.
 * Visit alone is Menu soft-collapse only.
 * @param {object} [input]
 */
export function hasDayOneOnmEvidence(input = {}) {
  if (input.onmCleared === true) return true;
  if (input.onmCleared === false) return false;
  const status = String(
    input.compoundStepStatus || input.compound_step_status || "",
  ).trim();
  if (compoundBoundFromText(status)) return true;
  const rungs =
    input.sosLadder && typeof input.sosLadder === "object"
      ? input.sosLadder.rungs
      : null;
  const rung =
    rungs && typeof rungs === "object" ? rungs.compound_step : null;
  if (rung && typeof rung === "object") {
    const rs = String(rung.status || rung.state || "").trim().toLowerCase();
    if (rs === "pass" || rs === "ok") return true;
    if (compoundBoundFromText(rung.notes)) return true;
    if (compoundBoundFromText(rung.value)) return true;
  }
  return false;
}

/**
 * Family is owed only when ONM work has started or SOS ③ is failing.
 * design / remind / named / empty = not owed — silent is honest.
 * Does not claim SOS ③ pass. Bound still comes from hasDayOneOnmEvidence.
 * @param {object} [input] `{ sosLadder, compoundStepStatus }` or a ladder
 * @returns {boolean}
 */
export function onmFamilyOwed(input = {}) {
  const ladder =
    input.sosLadder && typeof input.sosLadder === "object"
      ? input.sosLadder
      : input && typeof input === "object" && input.rungs
        ? input
        : {};
  const bridge =
    ladder.onmBridge && typeof ladder.onmBridge === "object"
      ? ladder.onmBridge
      : null;
  const val = String(bridge?.value || input.onmBridgeValue || "")
    .trim()
    .toLowerCase();
  if (val === "draft" || val === "filled") return true;
  const notes = String(bridge?.notes || input.onmNotes || "").toLowerCase();
  if (notes.includes("pending_emit")) return true;
  if (compoundBoundFromText(notes)) return true;
  const status = String(
    input.compoundStepStatus || input.compound_step_status || "",
  ).trim();
  if (compoundBoundFromText(status)) return true;
  if (status.toLowerCase().includes("pending_emit")) return true;
  const rungs = ladder.rungs && typeof ladder.rungs === "object" ? ladder.rungs : null;
  const rung = rungs && typeof rungs === "object" ? rungs.compound_step : null;
  if (rung && typeof rung === "object") {
    const rs = String(rung.status || rung.state || "").trim().toLowerCase();
    if (rs === "fail" || rs === "warn" || rs === "warning") return true;
    if (compoundBoundFromText(rung.notes) || compoundBoundFromText(rung.value)) {
      return true;
    }
    const rv = String(rung.value || "").toLowerCase();
    if (rv === "draft" || rv === "filled" || rv.includes("pending_emit")) return true;
  }
  return false;
}
