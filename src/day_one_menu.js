/**
 * Day-one → deeper Menu collapse — hide the button forest through the climb.
 *
 * Soft gate only: "More panels" reveals everything; pathway/openPanel still
 * reaches any id. Visits graduate the short list: PC → ONM, Loop → RCD,
 * ONM → Governance. Never invents readiness.
 */

import { tr } from "./i18n.js";
import { JOURNEY_PANEL_IDS, journeyModeOn } from "./journey_mode.js";
import { snapshotIsOpen } from "./state/open_snapshot.js";
import {
  DAY_ONE_LOOP_VISITED,
  DAY_ONE_ONM_VISITED,
  DAY_ONE_PLATFORM_VISITED,
  DAY_ONE_STEP_VISITED,
  readLoopMonitorVisited,
  readOnmVisited,
  readPlatformCommandVisited,
} from "./day_one_parts_evidence.js";
import * as eventBus from "./event_bus.js";
import {
  bidContext as _bidContext,
  reuseRatio as _reuseRatio,
} from "./state/stores.js";

/** Core climb surfaces before Open. */
export const DAY_ONE_MENU_COLD = Object.freeze([
  "bid_upload",
  "versions",
  "files",
  "help",
  "chat",
]);

/**
 * After Open — STEP + climb exits, and the two doors open bids wait at (still not the full forest).
 * PHASE_40 2.1: Decision Space and Deliverables are always listed once a bid or review is open — the
 * server sends deciding bids to Decision Space, and they were reachable only under More panels.
 */
export const DAY_ONE_MENU_OPEN = Object.freeze([
  ...DAY_ONE_MENU_COLD,
  "components",
  "loop_monitor",
  "manufacturing",
  "decision_space",
  "withdraw",
]);

/** After Platform Command visit — week-two deeper climb (still soft / collapsed). */
export const DAY_ONE_MENU_AFTER_PC = Object.freeze([
  ...DAY_ONE_MENU_OPEN,
  "onm",
]);

/** After Loop Monitor visit — add RCD for Pattern / intent. */
export const DAY_ONE_MENU_AFTER_LOOP = Object.freeze([
  ...DAY_ONE_MENU_AFTER_PC,
  "rcd",
]);

/** After ONM visit — Governance without the full forest (Deliverables is already listed after Open). */
export const DAY_ONE_MENU_AFTER_ONM = Object.freeze([
  ...DAY_ONE_MENU_AFTER_LOOP,
  "ea",
]);

const MORE_ID = "luxon-day-one-more-panels";
const EXPANDED_KEY = "luxon.dayOne.menuExpanded.v1";

/**
 * @param {object} [input]
 * @returns {ReadonlySet<string>|null} null = show full menu
 */
export function dayOneMenuVisibleIds(input = {}) {
  if (input.menuExpanded === true) return null;
  // Guided journey mode (off by default): the short list is the six-step path,
  // Decide and Return included from the start; "More panels" still reveals the rest.
  const journey = input.journeyMode ?? journeyModeOn();
  if (journey) return new Set(JOURNEY_PANEL_IDS);
  // An unapproved review counts as open (PHASE_40 §4): the open list, not the cold one.
  if (!snapshotIsOpen(input.bidContext)) {
    return new Set(DAY_ONE_MENU_COLD);
  }
  // Menu soft-collapse uses session visits — fabrication evidence graduates
  // the day-one strip / waiting chip, not the Menu short list.
  const onmVisited =
    input.onmVisited === true ||
    (input.onmVisited !== false && readOnmVisited(input.bidContext));
  if (onmVisited) {
    return new Set(DAY_ONE_MENU_AFTER_ONM);
  }
  const loopVisited =
    input.loopMonitorVisited === true ||
    (input.loopMonitorVisited !== false &&
      readLoopMonitorVisited(input.bidContext));
  if (loopVisited) {
    return new Set(DAY_ONE_MENU_AFTER_LOOP);
  }
  const platformVisited =
    input.platformCommandVisited === true ||
    (input.platformCommandVisited !== false &&
      readPlatformCommandVisited(input.bidContext));
  if (platformVisited) {
    return new Set(DAY_ONE_MENU_AFTER_PC);
  }
  return new Set(DAY_ONE_MENU_OPEN);
}

function _panelIdFromToggle(btn) {
  const id = String(btn?.id || "");
  return id.startsWith("toggle_") ? id.slice("toggle_".length) : "";
}

function _readExpanded(storage) {
  try {
    return storage?.getItem?.(EXPANDED_KEY) === "1";
  } catch {
    return false;
  }
}

function _writeExpanded(on, storage) {
  try {
    if (on) storage?.setItem?.(EXPANDED_KEY, "1");
    else storage?.removeItem?.(EXPANDED_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Apply hide/show on an existing flyout (does not require drawer.js edits).
 * @param {HTMLElement|null} flyout
 * @param {object} [input]
 * @param {{ document?: Document, storage?: Storage|null }} [opts]
 */
export function applyDayOneMenuFilter(flyout, input = {}, opts = {}) {
  if (!flyout || typeof flyout.querySelectorAll !== "function") return;
  const doc = opts.document || flyout.ownerDocument || document;
  const storage =
    opts.storage !== undefined
      ? opts.storage
      : typeof sessionStorage !== "undefined"
        ? sessionStorage
        : null;
  const expanded = input.menuExpanded === true || _readExpanded(storage);
  const visible = dayOneMenuVisibleIds({ ...input, menuExpanded: expanded });
  const collapsed = visible != null;

  for (const btn of flyout.querySelectorAll("button[id^='toggle_']")) {
    const panelId = _panelIdFromToggle(btn);
    if (!panelId) continue;
    const show = !collapsed || visible.has(panelId);
    btn.hidden = !show;
    btn.style.display = show ? "" : "none";
  }

  // Hide group headers with no visible toggles after them until next header.
  const menuItems = flyout.querySelector(".luxon-drawer-items") || flyout;
  const children = [...menuItems.children];
  for (let i = 0; i < children.length; i++) {
    const node = children[i];
    if (!node.classList?.contains("luxon-drawer-group")) continue;
    let any = false;
    for (let j = i + 1; j < children.length; j++) {
      const n = children[j];
      if (n.classList?.contains("luxon-drawer-group")) break;
      if (n.tagName === "BUTTON" && n.id?.startsWith("toggle_") && !n.hidden) {
        any = true;
        break;
      }
    }
    node.hidden = collapsed && !any;
    node.style.display = collapsed && !any ? "none" : "";
  }

  let more = flyout.querySelector(`#${MORE_ID}`);
  if (collapsed) {
    if (!more) {
      more = doc.createElement("button");
      more.type = "button";
      more.id = MORE_ID;
      more.className = "luxon-pathway-btn luxon-pathway-btn--quiet";
      more.style.cssText = "margin:8px 6px 4px;width:calc(100% - 12px)";
      more.addEventListener("click", () => {
        _writeExpanded(true, storage);
        applyDayOneMenuFilter(flyout, { ...input, menuExpanded: true }, opts);
      });
      menuItems.appendChild(more);
    }
    more.hidden = false;
    more.style.display = "";
    more.textContent = tr("More panels (advanced) →");
  } else if (more) {
    more.hidden = true;
    more.style.display = "none";
  }
}

/**
 * Keep Menu + day-one chrome in sync with Open / STEP visit.
 * @param {{ getFlyout?: () => HTMLElement|null, bidContext?: object, reuseRatio?: object, document?: Document }} [opts]
 * @returns {() => void} dispose
 */
export function mountDayOneMenuChrome(opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  const bidStore = opts.bidContext || _bidContext;
  const reuseStore = opts.reuseRatio || _reuseRatio;
  const getFlyout =
    opts.getFlyout ||
    (() => doc?.querySelector?.(".luxon-drawer-flyout") || null);

  const paint = () => {
    applyDayOneMenuFilter(getFlyout(), {
      bidContext: bidStore?.get?.() || null,
      reuseRatio: reuseStore?.get?.() ?? null,
    }, { document: doc });
  };

  paint();
  const unsubs = [];
  if (bidStore?.subscribe) unsubs.push(bidStore.subscribe(() => paint()));
  if (reuseStore?.subscribe) unsubs.push(reuseStore.subscribe(() => paint()));
  try {
    unsubs.push(eventBus.subscribe("bid:context_changed", () => paint()));
    unsubs.push(eventBus.subscribe(DAY_ONE_STEP_VISITED, () => paint()));
    unsubs.push(eventBus.subscribe(DAY_ONE_PLATFORM_VISITED, () => paint()));
    unsubs.push(eventBus.subscribe(DAY_ONE_LOOP_VISITED, () => paint()));
    unsubs.push(eventBus.subscribe(DAY_ONE_ONM_VISITED, () => paint()));
  } catch {
    /* optional */
  }

  return () => {
    for (const u of unsubs) {
      try {
        u?.();
      } catch {
        /* ignore */
      }
    }
  };
}
