/**
 * K3 (JOURNEY_PIPES.md) — one next step on every surface. Founder 2026-10-20: the MAI
 * sequence (Bind → Pull → FCD → Process → Decide → Issue → Return → Price → Source →
 * Hand-off → Learn) names it. The rail, the middle strip, Decide, Waiting for you, Chat
 * and Platform Command all read `journeyNextStep`. With no MAI reading for the open bid
 * it is null and each surface keeps what it said before (the rail its own six-cell order).
 */
import { tr } from "./i18n.js";
import {
  maiStepsStore,
  nextSequentialMaiStep,
  openMaiStepDoor,
  panelForMaiStep,
  readCachedMaiStepsForChat,
} from "./mai_step_read.js";
import { selectBidPrefix } from "./state/prefix_selector.js";

/** MAI steps that have a rail cell. FCD, Issue, Price, Source, Hand-off and Learn do not. */
const RAIL_CELL = Object.freeze({
  bind: "bind",
  pull: "pull",
  process: "process",
  decide: "decide",
  return: "return",
});
const RAIL_DONE = new Set(["bound", "ready"]);

export const JOURNEY_NEXT_ATTR = "data-journey-next-step";

export function openBidPrefix() {
  return selectBidPrefix();
}

/**
 * The one next step for this bid, from its MAI reading. Null when the bid has no reading
 * or every step is unread. `step` is "" when every step is reached.
 * @param {string} [prefix]
 * @returns {{ step: string, label: string, door: object|null, railCell: string }|null}
 */
export function journeyNextStep(prefix = openBidPrefix()) {
  const want = String(prefix || "").trim();
  if (!want) return null;
  const steps = readCachedMaiStepsForChat(want);
  if (!steps.length || steps.every((s) => s.state === "unread")) return null;
  const step = nextSequentialMaiStep(steps);
  const door = step ? panelForMaiStep(step) : null;
  const label = door ? door.label.replace(/\s*→\s*$/, "") : step;
  return { step, label, door, railCell: RAIL_CELL[step] || "" };
}

/** The server's next step for one prefix, when a journey read carried `next_record`. */
let _serverNext = null;

export function rememberServerNext(prefix, record) {
  const clean = String(prefix || record?.prefix || "").trim();
  const step = record?.next_record?.step;
  if (!clean || typeof step !== "string" || !step) {
    if (!_serverNext || !clean || _serverNext.prefix === clean) _serverNext = null;
    return;
  }
  _serverNext = { prefix: clean, step };
}

/** One line for Waiting for you, Chat and Platform Command. "" when there is no reading. */
export function journeyNextLine(prefix = openBidPrefix()) {
  const want = String(prefix || "").trim();
  if (_serverNext && _serverNext.prefix === want && _serverNext.step) {
    return `${tr("Next journey step")}: ${tr(_serverNext.step)}`;
  }
  const next = journeyNextStep(prefix);
  if (!next) return "";
  if (!next.step) return tr("Next journey step: every step reached");
  return `${tr("Next journey step")}: ${tr(next.label)}`;
}

function clearRailStamps(rail) {
  rail.querySelector("[data-rail-journey-next]")?.remove();
  for (const cell of rail.querySelectorAll("[data-tuesday-step]")) {
    cell.removeAttribute("data-next-step");
    cell.removeAttribute("data-luxon-highlight");
  }
}

/**
 * Point the rail at the journey's next step. A step with a cell stamps that cell; a step
 * without one gets a single pointer that opens its door. A reading that points at a cell
 * the rail already shows done is stale, so the rail keeps its own pointer.
 * @param {HTMLElement|null} rail
 * @param {string} [prefix]
 */
export function applyJourneyNextToRail(rail, prefix = openBidPrefix()) {
  if (!rail || !rail.querySelector("[data-tuesday-step]")) return null;
  const next = journeyNextStep(prefix);
  if (!next || !next.step) return null;
  const cell = next.railCell ? rail.querySelector(`[data-tuesday-step="${next.railCell}"]`) : null;
  if (cell && RAIL_DONE.has(cell.getAttribute("data-state"))) return null;
  clearRailStamps(rail);
  rail.setAttribute("data-next-step", next.step);
  rail.setAttribute("data-next-source", "mai");
  if (cell) {
    cell.setAttribute("data-next-step", "1");
    cell.setAttribute("data-luxon-highlight", "1");
    return next;
  }
  const doc = rail.ownerDocument;
  const pointer = doc.createElement("button");
  pointer.type = "button";
  pointer.dataset.railJourneyNext = next.step;
  pointer.setAttribute("data-next-step", "1");
  pointer.setAttribute("data-luxon-highlight", "1");
  pointer.textContent = tr(next.door?.label || next.step);
  pointer.addEventListener("click", () => {
    openMaiStepDoor(next.step, (topic, payload) => window.eventBus?.publish?.(topic, payload));
  });
  const last = rail.querySelector('[data-tuesday-step="return"]');
  (last?.parentElement || rail).appendChild(pointer);
  return next;
}

let _watching = false;

/** Re-point the painted rail when a MAI reading arrives after it. Wired once. */
export function watchJourneyNextForRail(doc, railId) {
  if (_watching || !doc) return;
  _watching = true;
  maiStepsStore.listen(() => applyJourneyNextToRail(doc.getElementById(railId)));
}
