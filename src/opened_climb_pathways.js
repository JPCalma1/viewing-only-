/**
 * Opened-climb pathway rule — do not bounce operators who already Opened
 * a published bid back to Versions as the primary CTA.
 *
 * Journey Clarity: one primary + at most one quiet secondary per phase.
 * Yellow comes from stage_yellow (Feed · Formations · Detail). Canvas
 * preview is not a types bank.
 */

import {
  FEED_STAY_LABEL,
  typesBankCleared,
  yellowFromStage,
} from "./stage_yellow.js";
import { formationsIdentified } from "./formed_formless.js";

/** Seal — Formations owns yellow after live types exist. */
export const OPENED_CLIMB_PRIMARY_PANEL = "loop_monitor";

/** After Open, Versions is Re-Process — never "Open" again. */
export const REPROCESS_IN_VERSIONS_LABEL = "Request reprocess in Versions →";

export { FEED_STAY_LABEL as OPENED_EMPTY_TYPES_STAY_LABEL };

/**
 * Leave STEP library when the types bank has a live count, or when
 * authored Promote already identified Formations (pre-Detail).
 * Unknown (null) is not a bank unless formless kits exist.
 * @param {{ partTypes?: number|null, streams?: object|null }} [opts]
 * @returns {boolean}
 */
export function openedClimbMayLeaveStepLibrary(opts = {}) {
  return (
    typesBankCleared(opts.partTypes) || formationsIdentified(opts.streams)
  );
}

/**
 * @param {{ bidOpened?: boolean }} [opts]
 * @returns {boolean}
 */
export function shouldPrimaryVersions(opts = {}) {
  return !Boolean(opts.bidOpened);
}

/**
 * Pathway items for empty / dead-end climb faces.
 * Callers pass through appendPathwayDepth / pathwayButton.
 *
 * @param {{
 *   bidOpened?: boolean,
 *   partTypes?: number|null,
 *   currentPanelId?: string,
 *   streams?: object|null,
 *   patternGreen?: boolean,
 *   onmEvidence?: boolean,
 *   includeLoop?: boolean,
 *   includeStep?: boolean,
 *   includeFactories?: boolean,
 * }} [opts]
 * @returns {Array<{ label: string, id: string, primary?: boolean, next?: boolean, quiet?: boolean }>}
 */
export function openedClimbPathwayItems(opts = {}) {
  const opened = Boolean(opts.bidOpened);
  const includeLoop = opts.includeLoop !== false;
  const includeStep = opts.includeStep !== false;
  const includeFactories = Boolean(opts.includeFactories);
  const y = yellowFromStage({
    bidOpened: opened,
    partTypes: opts.partTypes,
    currentPanelId: opts.currentPanelId,
    streams: opts.streams,
    patternGreen: opts.patternGreen,
    onmEvidence: opts.onmEvidence,
  });

  if (!opened) {
    return [{ label: y.label, id: y.panelId, primary: true }];
  }

  // Honest Quiet: mute GPS. Do not invent Loop Monitor / Platform Command as a next.
  if (!y.next) {
    return [{ label: y.label, id: y.panelId || "", primary: true, next: false }];
  }

  /** @type {Array<{ label: string, id: string, primary?: boolean, next?: boolean, quiet?: boolean }>} */
  const items = [
    { label: y.label, id: y.panelId, primary: true, next: true },
  ];
  const used = new Set([y.panelId]);
  const pushQuiet = (row) => {
    if (!row || used.has(row.id)) return false;
    items.push({ ...row, quiet: true });
    used.add(row.id);
    return true;
  };

  if (y.feedOwed) {
    pushQuiet({ label: REPROCESS_IN_VERSIONS_LABEL, id: "versions" });
    return items;
  }

  if (includeLoop) {
    pushQuiet({ label: "Open Loop Monitor →", id: "loop_monitor" });
  }
  if (items.length < 2 && y.panelId !== "manufacturing") {
    pushQuiet({ label: "Open Platform Command →", id: "manufacturing" });
  }
  if (items.length < 2 && includeStep) {
    pushQuiet({ label: "Open STEP library →", id: "components" });
  }
  if (items.length < 2 && includeFactories) {
    pushQuiet({ label: "Open Factories →", id: "factories" });
  }
  if (items.length < 2) {
    pushQuiet({ label: REPROCESS_IN_VERSIONS_LABEL, id: "versions" });
  }
  return items;
}

/**
 * Fallback panel id when Suggested next has no pathway — never Versions once opened.
 * @param {{ bidOpened?: boolean, panelId?: string|null, partTypes?: number|null }} [opts]
 * @returns {string}
 */
export function climbSuggestedFallbackPanel(opts = {}) {
  const explicit = String(opts.panelId || "").trim();
  if (explicit) return explicit;
  return yellowFromStage(opts).panelId;
}

/**
 * Primary pathway among a readiness list — first item wins; never hard-code Versions.
 * @param {Array<{ id?: string }>} pathways
 * @returns {string|null}
 */
export function climbPrimaryPathwayId(pathways) {
  const list = Array.isArray(pathways) ? pathways : [];
  const first = list[0];
  return first?.id ? String(first.id) : null;
}
