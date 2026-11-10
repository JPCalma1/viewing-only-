/**
 * OE Co-Pilot action points = sealed stage tabs.
 *
 * Architecture 4.0: Chat is the allied OE voice on the same GPS as yellow
 * What's next. Action / Seek / Never come from STAGE_AREAS (Bring in = Feed ·
 * Understand = Formations · Issue = Detail). Live Seek prefers gpsAskLine
 * from climb focus — never a second ASK_BY_ROOT bank. Decide is the human
 * gate, not a depth.
 */

import { STAGE_AREAS } from "./spine_stage_areas.js";
import { depthColor } from "./spine_stage_colors.js";
import {
  climbFocusBidKey,
  readClimbFocus,
} from "./platform_climb_clarity.js";
import { gpsAskLine, resolutionLaneLabel } from "./resolution_seek.js";
import {
  DETAIL_AFTER_LINE,
  DETAIL_STAY_HERE_LINE,
  FEED_AFTER_LINE,
  FEED_STAY_HERE_LINE,
  FORMATIONS_AFTER_LINE,
  QUIET_YELLOW_LABEL,
} from "./stage_yellow.js";
import { liveCadenceLineForDepth } from "./fff_depth_stages.js";
import { AS_BUILT_RICH_FACE } from "./sos_doctrine.js";

export const OE_STAGING_RAIL = Object.freeze(["Feed", "Formations", "Detail"]);

/** Live cadence words on Chat — same hop as yellow UAT, not a second GPS. */
function _cadenceLine(stage) {
  const s = String(stage || "").trim().toLowerCase();
  if (s === "quiet") return `Cadence: ${QUIET_YELLOW_LABEL}`;
  const live = liveCadenceLineForDepth(s);
  return live ? `Cadence: ${live}` : "";
}

/**
 * @param {string} stage yellowFromStage().stage
 * @returns {"feed"|"formations"|"detail"}
 */
export function oeDepthKey(stage) {
  const s = String(stage || "").trim().toLowerCase();
  if (s === "formations") return "formations";
  if (s === "detail" || s === "quiet") return "detail";
  return "feed";
}

/**
 * @param {string} stage
 * @returns {import("./spine_stage_areas.js").StageArea}
 */
export function oeStageAreaForDepth(stage) {
  const d = oeDepthKey(stage);
  if (d === "formations") return STAGE_AREAS.understand;
  if (d === "detail") return STAGE_AREAS.issue;
  return STAGE_AREAS.bring_in;
}

/**
 * @param {string} stage
 * @returns {string}
 */
export function formatOeStagingRail(stage) {
  const active = oeDepthKey(stage);
  return OE_STAGING_RAIL.map((label) =>
    label.toLowerCase() === active ? `▶ ${label}` : label,
  ).join(" · ");
}

/**
 * @param {string} stage
 * @returns {{ accent: string, tint: string }}
 */
export function oeStagingHue(stage) {
  return depthColor(oeDepthKey(stage)) || depthColor("formations");
}

/**
 * Live board Ask when Platform Command has ranked; else the stage-tab category.
 * Does not read ASK_BY_ROOT — gpsAskLine / STAGE_AREAS.askHere only.
 *
 * @param {string} stage
 * @param {object|null|undefined} bidContext
 * @param {{ climbFocus?: object|null }} [opts]
 * @returns {{ seek: string, rootId: string, lane: string, live: boolean }}
 */
export function oeLiveSeek(stage, bidContext, opts = {}) {
  const area = oeStageAreaForDepth(stage);
  const fallback = {
    seek: `Ask (${area.askCategory}): ${area.askHere}`,
    rootId: "",
    lane: area.depthLabel,
    live: false,
  };
  const focus =
    opts.climbFocus !== undefined ? opts.climbFocus : readClimbFocus();
  const rootId = String(focus?.rootCauseId || "").trim();
  if (!rootId) return fallback;
  const liveKey = climbFocusBidKey(bidContext);
  if (!liveKey) return fallback;
  const focusKey = String(focus?.bidKey || "").trim();
  if (focusKey && focusKey !== liveKey) return fallback;
  const ask = gpsAskLine(rootId);
  if (!ask) return fallback;
  return {
    seek: ask,
    rootId,
    lane: resolutionLaneLabel(rootId) || area.depthLabel,
    live: true,
  };
}

/**
 * Architecture "Never" column — short, stage-honest.
 * @param {string} stage
 * @param {string} intent
 * @returns {string}
 */
export function oeNeverLine(stage, intent) {
  if (intent === "refuse_trade") {
    return "Never: trade-wall split. Pack ID + MEP together. RCD constrains.";
  }
  if (intent === "refuse_skip") {
    return "Never: silent Approve · skip to Detail · invent FIT. Silence ≠ consent.";
  }
  const d = oeDepthKey(stage);
  if (d === "feed") {
    return "Never: Chat ingest · canvas-as-types · Approve · skip Feed.";
  }
  if (d === "formations") {
    return "Never: skip Pattern · invent FIT · canvas-as-types. After Pattern is Platform Command FFF — not a skip.";
  }
  return "Never: auto-Approve · empty package · looking ≠ releasing.";
}

/**
 * @param {string} stage
 * @param {{
 *   liveAsk?: string,
 *   yellowLabel?: string,
 *   promoted?: boolean,
 *   intent?: string,
 *   stay?: boolean,
 * }} [extra]
 * @returns {{
 *   area: import("./spine_stage_areas.js").StageArea,
 *   depth: "feed"|"formations"|"detail",
 *   lines: string[],
 * }}
 */
export function formatOeActionBlock(stage, extra = {}) {
  const area = oeStageAreaForDepth(stage);
  const depth = oeDepthKey(stage);
  const yellowDo = String(extra.yellowLabel || "").trim();
  const liveAsk = String(extra.liveAsk || "").trim();
  const lines = [
    `Staging: ${formatOeStagingRail(stage)}`,
    _cadenceLine(stage),
    String(stage || "").trim().toLowerCase() === "quiet"
      ? "Now: That's the end — rich as-built"
      : depth === "formations"
        ? "Now: Pattern on Loop Monitor — Shape"
        : `Now: ${area.depthLabel} (${area.title}) — ${area.askCategory}`,
    `Action: ${area.doHere}`,
    liveAsk || `Ask (${area.askCategory}): ${area.askHere}`,
    yellowDo ? `GPS: ${yellowDo}` : `Clicks: ${area.click}`,
    extra.stay && depth === "formations"
      ? "You're already here — Pattern: Form vs Formless on this panel."
      : extra.stay && String(stage || "").trim().toLowerCase() === "feed"
        ? FEED_STAY_HERE_LINE
        : extra.stay && String(stage || "").trim().toLowerCase() === "detail"
          ? DETAIL_STAY_HERE_LINE
          : "",
    depth === "formations"
      ? FORMATIONS_AFTER_LINE
      : String(stage || "").trim().toLowerCase() === "feed"
        ? FEED_AFTER_LINE
        : String(stage || "").trim().toLowerCase() === "detail"
          ? DETAIL_AFTER_LINE
          : "",
    String(stage || "").trim().toLowerCase() === "quiet" ? AS_BUILT_RICH_FACE : "",
    "Decide: human gate — Decision Space Accept / Reject what holds this bid, with one reason. Vendor Links is in Menu after types exist. Approve is Withdraw when ready.",
    oeNeverLine(stage, extra.intent),
  ].filter(Boolean);
  if (extra.promoted && depth === "formations") {
    lines.splice(
      2,
      0,
      "Honesty: authored Promote identified Formations (pre-Detail) — Loop Monitor, not Platform Command.",
    );
  }
  if (extra.promoted && depth === "feed") {
    lines.splice(
      2,
      0,
      "Honesty: Feed still owes types — authored Promote already named Formations (pre-Detail).",
    );
  }
  return { area, depth, lines };
}

export default {
  OE_STAGING_RAIL,
  oeDepthKey,
  oeStageAreaForDepth,
  formatOeStagingRail,
  oeStagingHue,
  oeLiveSeek,
  oeNeverLine,
  formatOeActionBlock,
};
