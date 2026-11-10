/**
 * Fresh-session spine lead (UAT #2).
 *
 * Progress dots already flag Bring in as "Start here", but the store defaults
 * to Understand (canvas anchor). On a cold loop with no evidence yet, sync the
 * active tab to Bring in so stages feel led — not just labeled.
 */

import { nextStageId } from "./spine_stage_nav.js";

const STAGE_IDS = Object.freeze(["bring_in", "understand", "decide", "issue"]);

/**
 * @param {Record<string, string>|null|undefined} progress
 * @returns {boolean}
 */
export function isFreshProgress(progress) {
  return STAGE_IDS.every((id) => ((progress && progress[id]) || "idle") === "idle");
}

/**
 * Stage the chrome should highlight for this progress snapshot.
 * Fresh → bring_in; otherwise the first incomplete stage (or understand).
 * @param {Record<string, string>|null|undefined} progress
 * @returns {string}
 */
export function ledStageForProgress(progress) {
  if (isFreshProgress(progress)) return "bring_in";
  return nextStageId(progress) || "understand";
}

/**
 * One-shot: if the loop is untouched and the active tab is still the default
 * canvas stage, move focus to Bring in so "Start here" matches the active tab.
 * No-ops when any stage has evidence (resume stays on Understand).
 * @param {{
 *   getProgress: () => Record<string,string>|null|undefined,
 *   getActiveStage: () => string,
 *   setActiveStage: (stage: string) => unknown,
 * }} opts
 * @returns {boolean} true when the stage was changed
 */
export function leadFreshSession(opts) {
  const getProgress = opts?.getProgress;
  const getActive = opts?.getActiveStage;
  const setActive = opts?.setActiveStage;
  if (typeof getProgress !== "function" || typeof getActive !== "function" || typeof setActive !== "function") {
    return false;
  }
  const progress = getProgress();
  if (!isFreshProgress(progress)) return false;
  if (ledStageForProgress(progress) !== "bring_in") return false;
  if (String(getActive() || "") === "bring_in") return false;
  const current = String(getActive() || "");
  // Only auto-lead off the default canvas stage — never yank a deliberate pick
  // (landing or in-bid). Understand → Bring in is the fresh-session door.
  // Calm landing used to force Decide/Issue → Bring in with no switch.
  if (current !== "understand") return false;
  setActive("bring_in");
  return true;
}
