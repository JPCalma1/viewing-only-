/**
 * One yellow CTA from Feed · Formations · Detail.
 *
 * Unknown types and 0 are Feed — unless authored Promote already identified
 * Formations (pre-Detail). Canvas preview is not a types bank. Geometry Form
 * counts cannot skip Feed. Promote does not open Platform Command.
 */

import { resolveFffDepthSignals } from "./fff_depth_stages.js";
import { formationsIdentified } from "./formed_formless.js";
import { REQUEST_REPROCESS_OPEN_VERSIONS_LABEL } from "./process_vocabulary.js";
import { partsBankPartTypes } from "./state/stores.js";

export const FEED_STAY_LABEL =
  "Stay here — mint types (preview is not a bank) →";
export const FEED_OPEN_LIBRARY_LABEL = "Do this: Open STEP library →";
/** Already on STEP library — mint is this panel, not a new click. */
export const FEED_STAY_HERE_LINE =
  "You're already here — mint types on STEP library (preview is not a bank).";
/** After the types bank has a count — Pattern, not Platform Command. */
export const FEED_AFTER_LINE =
  "After types bank has a count: Loop Monitor — Pattern (Form vs Formless). Platform Command is After Pattern, not after mint.";
export const FORMATIONS_CONTINUE_LABEL = "Continue climb — Loop Monitor →";
export const FORMATIONS_DO_THIS_LABEL = "Do this: Open Loop Monitor →";
/** Already on Loop Monitor — Pattern is this panel, not a new click. */
export const FORMATIONS_STAY_LABEL =
  "Stay here — Pattern: Form vs Formless →";
/** After Pattern holds — not a skip, not the end. */
export const FORMATIONS_AFTER_LINE =
  "After Pattern green: Platform Command — clear FFF WIP (Form · Formless · Fix).";
export const VERSIONS_YELLOW_LABEL = REQUEST_REPROCESS_OPEN_VERSIONS_LABEL;
export const DETAIL_YELLOW_LABEL = "Do this: Open Platform Command →";
/** Already on Platform Command — Do this #1 is this panel, not a re-open. */
export const DETAIL_STAY_LABEL =
  "Stay here — Do this #1 (Form · Formless · Fix WIP) →";
export const DETAIL_STAY_HERE_LINE =
  "You're already here — Do this #1 on Platform Command.";
/** After Detail holds — Quiet, not Versions. */
export const DETAIL_AFTER_LINE =
  "After FFF WIP is honest: That's the end — rich as-built. keep going does not open Versions.";
/** Honest Quiet — GPS mute (not a click). Same copy as Chat OE Seek. */
export const QUIET_YELLOW_LABEL =
  "That's the end: rich as-built (BOQ + scope + procurement). Optimization is not the next phase.";

/**
 * @param {unknown} partTypes
 * @returns {boolean}
 */
export function typesBankCleared(partTypes) {
  if (partTypes == null || partTypes === "") return false;
  const n = Number(partTypes);
  return Number.isFinite(n) && n > 0;
}

/**
 * Explicit `partTypes` wins (including null). Omitted reads the live store.
 * @param {unknown} [explicit]
 * @returns {number|null|string}
 */
export function livePartTypes(explicit) {
  if (explicit !== undefined) return explicit;
  try {
    const n = partsBankPartTypes.get?.();
    return n === undefined ? null : n;
  } catch {
    return null;
  }
}

/**
 * Visible drawer panel id (`loop_monitor_panel.visible` → `loop_monitor`).
 * @param {Document|null|undefined} [doc]
 * @returns {string}
 */
export function visibleClimbPanelId(doc) {
  const root =
    doc || (typeof document !== "undefined" ? document : null);
  if (!root || typeof root.querySelector !== "function") return "";
  const list =
    typeof root.querySelectorAll === "function"
      ? Array.from(root.querySelectorAll("[id$='_panel'].visible"))
      : [root.querySelector("[id$='_panel'].visible")].filter(Boolean);
  const el =
    list.find(
      (node) =>
        !node.classList?.contains("spine-rehosted") &&
        !node.closest?.(".spine-pane"),
    ) || list[0];
  const id = el && el.id ? String(el.id) : "";
  if (!id.endsWith("_panel")) return "";
  return id.slice(0, -"_panel".length);
}

/**
 * Yellow is still Feed (cold Versions, or Open + no live types and no Promote).
 * @param {{ bidOpened?: boolean, partTypes?: unknown, streams?: object|null }} [input]
 */
export function feedOwnsYellow(input = {}) {
  if (!Boolean(input.bidOpened)) return true;
  if (formationsIdentified(input.streams)) return false;
  return !typesBankCleared(livePartTypes(input.partTypes));
}

/**
 * After Open, Feed still owes mint — Issue / dock must not steal yellow
 * to Platform Command. Authored Promote names Formations on GPS, but
 * empty types remain mint debt (pre-Detail).
 * @param {{ bidOpened?: boolean, partTypes?: unknown, streams?: object|null }} [input]
 */
export function feedOwedAfterOpen(input = {}) {
  return (
    Boolean(input.bidOpened) &&
    !typesBankCleared(livePartTypes(input.partTypes))
  );
}

/**
 * @param {{
 *   bidOpened?: boolean,
 *   partTypes?: unknown,
 *   currentPanelId?: string,
 *   streams?: object|null,
 *   patternGreen?: boolean,
 *   rootPanelId?: string,
 *   loopContext?: object|null,
 *   needsProcess?: boolean,
 *   processWaiting?: boolean,
 * }} [input]
 * @returns {{
 *   stage: "feed"|"formations"|"detail"|"quiet",
 *   panelId: string,
 *   label: string,
 *   next: boolean,
 *   stay: boolean,
 *   feedOwed: boolean,
 * }}
 */
export function yellowFromStage(input = {}) {
  const opened = Boolean(input.bidOpened);
  const current = String(input.currentPanelId || "").trim();
  const partTypes = livePartTypes(input.partTypes);
  const promoted = formationsIdentified(input.streams);

  if (!opened) {
    return {
      stage: "feed",
      panelId: "versions",
      label: VERSIONS_YELLOW_LABEL,
      next: true,
      stay: current === "versions",
      feedOwed: true,
    };
  }

  if (!typesBankCleared(partTypes) && !promoted) {
    const stay = !current || current === "components";
    return {
      stage: "feed",
      panelId: "components",
      label: stay ? FEED_STAY_LABEL : FEED_OPEN_LIBRARY_LABEL,
      next: true,
      stay,
      feedOwed: true,
    };
  }

  const sig = resolveFffDepthSignals({
    ...input,
    bidOpened: true,
    partTypes,
  });

  if (sig.active === "feed") {
    const stay = !current || current === "components";
    return {
      stage: "feed",
      panelId: "components",
      label: stay ? FEED_STAY_LABEL : FEED_OPEN_LIBRARY_LABEL,
      next: true,
      stay,
      feedOwed: true,
    };
  }

  // Types exist; streams unknown → Formations, never fail-open Platform Command.
  if (
    sig.active === "formations" ||
    ((sig.active === "quiet" || sig.active === "detail") && !sig.streams)
  ) {
    const onLoop = current === "loop_monitor";
    const onFormations = onLoop || current === "components";
    return {
      stage: "formations",
      panelId: "loop_monitor",
      label: onLoop
        ? FORMATIONS_STAY_LABEL
        : onFormations
          ? FORMATIONS_CONTINUE_LABEL
          : FORMATIONS_DO_THIS_LABEL,
      next: true,
      stay: onLoop,
      feedOwed: !typesBankCleared(partTypes),
    };
  }

  if (sig.active === "quiet") {
    return {
      stage: "quiet",
      panelId: "",
      label: QUIET_YELLOW_LABEL,
      next: false,
      stay: true,
      feedOwed: false,
    };
  }

  const panelId = String(input.rootPanelId || "").trim() || "manufacturing";
  const onDetail = current === panelId;
  return {
    stage: "detail",
    panelId,
    label: onDetail ? DETAIL_STAY_LABEL : DETAIL_YELLOW_LABEL,
    next: true,
    stay: onDetail,
    feedOwed: false,
  };
}
