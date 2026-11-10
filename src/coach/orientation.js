/**
 * Orientation coach topic — addresses the UAT #1 complaint ("what now / why blocked / what's next").
 *
 * Surfaces a guided "what now / why blocked / what's next" message when the user
 * is idle (no active panel, no active edit, no viewer interaction) and no project context
 * is available. Different messages per role.
 */

import { tr } from "../i18n.js";

// Role-specific orientation messages. Stored as plain English and translated at
// call time via tr() in getOrientationMessage(). NOTE: tr() takes a SINGLE
// string — the earlier tr(key, {default}) form silently rendered the key id
// (tr ignores the 2nd arg), so the real English lives here keyed by role.
const ROLE_IDLE_ORIENTATION = {
  design_director:
    "You're ready to orchestrate, but first upload a bid and define the project's Reference Conditions.",
  procurement: "You're ready to procure, but first upload a bid to begin sourcing materials.",
  commercial: "You're ready to analyze costs, but first upload a bid to see pricing trends.",
  production: "You're ready to coordinate fabrication, but first upload a bid to access factory status.",
  vendor:
    "You're ready to engage with opportunities, but first complete accreditation and upload your catalogue.",
  factory:
    "You're ready to receive fabrication orders, but first complete accreditation and capability declarations.",
  viewer: "You're ready to explore, but upload a bid to access the full orchestration features.",
};

/**
 * Check whether the user appears "idle" (no active work) so we can surface orientation.
 *
 * @param {object} appState — the app's runtime state (from `_appState()`)
 * @returns {boolean} true if idle (no active panel, no active edit, no recent viewer interaction)
 */
export function isUserIdle(appState) {
  // Defensive: a missing/!object state is treated as not-idle so a caller in a
  // live loop never throws and never nags before the app has settled.
  if (!appState || typeof appState !== "object") return false;
  // No active panel and no active edit
  if (!appState.activePanelId && !appState.activeEditId) {
    return true;
  }
  // TODO: also check for no recent viewer interaction (last 10 seconds of camera/pan events)
  return false;
}

/**
 * Return the orientation message for the given role (fallback if role unknown).
 */
export function getOrientationMessage(roleId) {
  const msg = ROLE_IDLE_ORIENTATION[roleId] || ROLE_IDLE_ORIENTATION.viewer;
  return tr(msg);
}

/**
 * Test-only exports (tree-shaken from production builds; used by unit tests).
 */
export const _TEST_ROLE_IDLE_ORIENTATION = ROLE_IDLE_ORIENTATION;
export const _TEST_isUserIdle = isUserIdle;