/**
 * Platform Command live cadence face — engine-running UX while the panel is open.
 *
 * Evidence-only: Live + FFF WIP owed/quiet + age. Never invents % or scores.
 * Kept out of manufacturing_dashboard_panel.js (line budget).
 */

import { tr } from "./i18n.js";
import { formatUpdatedAge } from "./platform_command_live.js";
import { fffWipStillOwedFromCache } from "./platform_fff_wip.js";
import {
  liveCadenceLineForDepth,
  readFffDepthStage,
} from "./fff_depth_stages.js";
import { PLATFORM_COMMAND_LIVE_CADENCE_FACE } from "./sos_doctrine.js";

export { PLATFORM_COMMAND_LIVE_CADENCE_FACE };

/**
 * @param {{ liveArmed?: boolean, fffWipOwed?: boolean, depthStage?: string }} [input]
 * @returns {string}
 */
export function formatLiveCadenceCue(input = {}) {
  if (!input.liveArmed) return "";
  const staged = liveCadenceLineForDepth(input.depthStage);
  if (staged === "Live · Feed") return tr("Live · Feed");
  if (staged === "Live · Formations") return tr("Live · Formations");
  if (staged === "Live · Detail") return tr("Live · Detail");
  return input.fffWipOwed
    ? tr("Live · clearing FFF WIP (physical work still owed)")
    : tr("Live · FFF WIP quiet (physical work clear)");
}

/**
 * Age tick while Platform Command is open — same cue as hub, plus stage.
 * @param {string} ageLabel
 */
export function formatLiveCadenceAgeFromCache(ageLabel) {
  const owed = fffWipStillOwedFromCache();
  const cue = formatLiveCadenceCue({
    liveArmed: true,
    fffWipOwed: owed,
    depthStage: readFffDepthStage()?.active,
  });
  return cue && ageLabel ? `${cue} · ${ageLabel}` : cue || ageLabel || "";
}

/**
 * Age line with live cadence (for the sticky age strip under the head).
 * @param {{
 *   lastRefreshAt?: number,
 *   now?: number,
 *   liveArmed?: boolean,
 *   fffWipOwed?: boolean,
 *   depthStage?: string,
 * }} [input]
 */
export function formatLiveCadenceAge(input = {}) {
  const age = formatUpdatedAge(input.lastRefreshAt, input.now);
  const cue = formatLiveCadenceCue({
    liveArmed: input.liveArmed,
    fffWipOwed: input.fffWipOwed,
    depthStage: input.depthStage,
  });
  if (cue && age) return `${cue} · ${age}`;
  return cue || age || "";
}

/**
 * Resolve FFF WIP owed for live chrome — prefer explicit, else cache.
 * @param {boolean|undefined} explicit
 */
export function resolveFffWipOwedForLive(explicit) {
  if (explicit !== undefined) return Boolean(explicit);
  try {
    return fffWipStillOwedFromCache();
  } catch {
    return false;
  }
}
