/**
 * Spine-aware drawer navigation — ensures the active stage is switched before
 * `openPanel` toggles a re-hosted panel. Without this, panels in hidden Decide/
 * Issue panes get `.visible` but stay inside `display:none` containers.
 *
 * Mapping mirrors `DRAWER_GROUPS` in drawer.js and openPanel aliases.
 */

import { SPINE_TAB_BY_STAGE, SURFACE_SIX_STAGE } from "./layout/stage_map.js";

export const STAGE_BY_DRAWER = {
  bid: "bring_in",
  ingest: "bring_in",
  param: "bring_in",
  help: "understand",
};
for (const id in SURFACE_SIX_STAGE) {
  if (SPINE_TAB_BY_STAGE[SURFACE_SIX_STAGE[id]]) {
    STAGE_BY_DRAWER[id] = SPINE_TAB_BY_STAGE[SURFACE_SIX_STAGE[id]];
  }
}

/** @type {Readonly<Record<string, string>>} */
const ALIAS_TO_DRAWER = Object.freeze({
  proposals: "ea",
  orchestrator: "ea",
  run_governance: "ea",
  deliverables: "withdraw",
  vendors: "vendor_catalog",
  platform_command: "manufacturing",
  formed_formless: "data",
  boq: "data",
  parts_bank: "components",
  step_library: "components",
  components_schedule: "components",
  document_control: "docs",
});

/**
 * Resolve the spine stage that hosts a drawer target. Returns null for overlays
 * with no stage (e.g. `chat`) or unknown ids.
 * @param {unknown} target
 * @returns {string|null}
 */
export function spineStageForDrawerTarget(target) {
  const raw = String(target == null ? "" : target).trim().toLowerCase();
  if (!raw) return null;
  if (raw === "chat") return null;
  const drawerId = ALIAS_TO_DRAWER[raw] || raw;
  return STAGE_BY_DRAWER[drawerId] || null;
}

/**
 * Whether the spine shell is active (body class or data-spine on shell root).
 * @param {Document|null|undefined} doc
 * @returns {boolean}
 */
export function isSpineShellActive(doc) {
  if (!doc || typeof doc.querySelector !== "function") return false;
  try {
    // index.html puts has-spine on body for every page so the default layout
    // CSS applies before the shell mounts. Classic (?shell=classic) keeps that
    // class and never sets data-spine. Only a mounted spine shell is active;
    // otherwise "View all decisions" switches a stage that is not on screen
    // and never opens Governance.
    return !!doc.querySelector(".luxon-shell-root[data-spine='1']");
  } catch {
    return false;
  }
}

/**
 * Switch spine stage (when active) then open the drawer panel.
 * @param {object} opts
 * @param {unknown} opts.target
 * @param {object} [opts.opts]
 * @param {(stage: string) => unknown} [opts.setActiveStage]
 * @param {(target: unknown, opts?: object) => unknown} [opts.openDrawer]
 * @param {Document|null|undefined} [opts.document]
 * @param {boolean} [opts.forceSpine] When true, treat the session as spine even
 *   before `has-spine` / `[data-spine]` appear (async mount race).
 * @returns {boolean}
 */
export function openDrawerWithSpineStage({
  target,
  opts = {},
  setActiveStage,
  openDrawer,
  document: doc = typeof document !== "undefined" ? document : null,
  forceSpine = false,
} = {}) {
  const inSpine = Boolean(forceSpine) || isSpineShellActive(doc);
  const normTarget = String(target || "").trim().replace(/^#/, "");
  const stage = inSpine && normTarget !== "help" && normTarget !== "help_panel"
    ? spineStageForDrawerTarget(target)
    : null;
  if (stage && typeof setActiveStage === "function") {
    setActiveStage(stage);
  }
  if (typeof openDrawer !== "function") return false;
  return Boolean(openDrawer(target, opts));
}
