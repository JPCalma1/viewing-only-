/**
 * Canonical contextual-navigation routes.
 *
 * A command names intent; this table owns where that intent lives. Suggested
 * next, waiting chrome, and the command registry all consume this contract so
 * the same action cannot land on different panels or hidden spine stages.
 *
 * SOS live-climb routing remains owned by sos_menu_map.js. In particular,
 * production evidence routes to STEP library while the teaching/Menu home for
 * SOS ⑤ remains Production Command.
 */

/** @typedef {{ panelId: string, stage: string|null }} ContextualNavRoute */

/** @type {Readonly<Record<string, ContextualNavRoute>>} */
export const CONTEXTUAL_NAV_ROUTES = Object.freeze({
  addData: Object.freeze({ panelId: "bid_upload", stage: "bring_in" }),
  openVersions: Object.freeze({ panelId: "versions", stage: "bring_in" }),
  askAi: Object.freeze({ panelId: "chat", stage: null }),
  qualityCheck: Object.freeze({ panelId: "chat", stage: null }),
  openSettings: Object.freeze({ panelId: "chat", stage: null }),
  openStepLibrary: Object.freeze({ panelId: "components", stage: "understand" }),
  openLoopMonitor: Object.freeze({ panelId: "loop_monitor", stage: "understand" }),
  openOnm: Object.freeze({ panelId: "onm", stage: "understand" }),
  openRcd: Object.freeze({ panelId: "rcd", stage: "understand" }),
  openHelp: Object.freeze({ panelId: "help", stage: null }),
  openGovernance: Object.freeze({ panelId: "ea", stage: "decide" }),
  // Employee clearance front door — Shared problem board (not EA/Governance).
  openManufacturing: Object.freeze({ panelId: "manufacturing", stage: "issue" }),
  openDecisionSpace: Object.freeze({ panelId: "decision_space", stage: "decide" }),
  openDeliverables: Object.freeze({ panelId: "withdraw", stage: "issue" }),
  openVendorCatalog: Object.freeze({ panelId: "vendor_catalog", stage: "bring_in" }),
  openVendorSelfRegister: Object.freeze({
    panelId: "vendor_self_register",
    stage: "bring_in",
  }),
  openVendorLinks: Object.freeze({ panelId: "vendor_links", stage: "decide" }),
  openProcurement: Object.freeze({ panelId: "procurement", stage: "issue" }),
});

/**
 * @param {unknown} command
 * @returns {ContextualNavRoute|null}
 */
export function contextualRouteForCommand(command) {
  const id = String(command == null ? "" : command).trim();
  return CONTEXTUAL_NAV_ROUTES[id] || null;
}

/**
 * @param {unknown} panelId
 * @returns {string|null}
 */
export function contextualStageForPanel(panelId) {
  const id = String(panelId == null ? "" : panelId).trim();
  if (!id) return null;
  for (const route of Object.values(CONTEXTUAL_NAV_ROUTES)) {
    if (route.panelId === id && route.stage) return route.stage;
  }
  return null;
}

/**
 * Resolve a planner action to one route, with a stage fallback for legacy or
 * server-authored actions that predate canonical commands.
 * @param {{ command?: unknown, stage?: unknown }|null|undefined} action
 * @returns {ContextualNavRoute}
 */
export function contextualRouteForAction(action) {
  const byCommand = contextualRouteForCommand(action?.command);
  if (byCommand) return byCommand;
  const stage = String(action?.stage || "").trim();
  if (stage === "bring_in") return { panelId: "versions", stage };
  if (stage === "understand") return { panelId: "loop_monitor", stage };
  if (stage === "decide") return { panelId: "decision_space", stage };
  if (stage === "issue") return { panelId: "manufacturing", stage };
  return { panelId: "manufacturing", stage: "issue" };
}
