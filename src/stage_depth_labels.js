/**
 * Operator chrome labels for Feed · Formations · Detail.
 *
 * Employee tab verbs stay (Bring in / Understand / Issue). Depth sits beside
 * them so “stage 2” cannot mean SOS ②. Unknown/0 types after Open = still Feed
 * unless authored Promote already identified Formations (pre-Detail).
 */

import { typesBankCleared, livePartTypes } from "./stage_yellow.js";
import { formationsIdentified } from "./formed_formless.js";
import { readFffWipStreams } from "./platform_fff_wip.js";
import { bidContext } from "./state/stores.js";
import { bidIsOpened } from "./open_stamps.js";

/** Same Open gate as `bidIsOpened` — alias so tab chrome stays a leaf. */
export const bidLooksOpened = bidIsOpened;

export const TAB_BRING_IN = "Bring in · Feed";
export const TAB_UNDERSTAND_FEED = "Understand · still Feed";
export const TAB_UNDERSTAND_FORMATIONS = "Understand · Formations";
export const TAB_DECIDE = "Decide";
export const TAB_ISSUE = "Issue · Platform Command";

export const STEP_LIBRARY_TITLE = "STEP library";
export const STEP_LIBRARY_FEED_TITLE = "STEP library · still Feed";
export const STEP_LIBRARY_FORMATIONS_TITLE = "STEP library · Formations";

export const LIVE_FEED = "Live · Feed";
export const LIVE_FORMATIONS = "Live · Formations";
export const LIVE_DETAIL = "Live · Detail";

/**
 * @param {boolean} [explicit]
 * @returns {boolean}
 */
export function liveBidOpened(explicit) {
  if (explicit !== undefined) return Boolean(explicit);
  try {
    return bidLooksOpened(bidContext.get?.());
  } catch {
    return false;
  }
}

function liveStreams(explicit) {
  if (explicit !== undefined) return explicit;
  try {
    return readFffWipStreams()?.streams ?? null;
  } catch {
    return null;
  }
}

/**
 * Spine / trail / Start-here door label.
 * @param {string} stageId
 * @param {{ bidOpened?: boolean, partTypes?: unknown, streams?: object|null }} [opts]
 */
export function stageTabLabel(stageId, opts = {}) {
  const id = String(stageId || "").trim();
  if (id === "bring_in") return TAB_BRING_IN;
  if (id === "understand") {
    const opened = liveBidOpened(opts.bidOpened);
    const types = livePartTypes(opts.partTypes);
    if (opened && formationsIdentified(liveStreams(opts.streams))) {
      return TAB_UNDERSTAND_FORMATIONS;
    }
    if (opened && !typesBankCleared(types)) return TAB_UNDERSTAND_FEED;
    return TAB_UNDERSTAND_FORMATIONS;
  }
  if (id === "decide") return TAB_DECIDE;
  if (id === "issue") return TAB_ISSUE;
  return id;
}

/**
 * STEP library panel title — cold stays short; Open + empty types = still Feed.
 * @param {{ bidOpened?: boolean, partTypes?: unknown, streams?: object|null }} [opts]
 */
export function stepLibraryTitle(opts = {}) {
  const opened = liveBidOpened(opts.bidOpened);
  const types = livePartTypes(opts.partTypes);
  if (opened && formationsIdentified(liveStreams(opts.streams))) {
    return STEP_LIBRARY_FORMATIONS_TITLE;
  }
  if (opened && !typesBankCleared(types)) return STEP_LIBRARY_FEED_TITLE;
  if (opened && typesBankCleared(types)) return STEP_LIBRARY_FORMATIONS_TITLE;
  return STEP_LIBRARY_TITLE;
}
