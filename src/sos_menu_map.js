/**
 * Menu ↔ SOS reconciliation — single source for Menu layers.
 *
 * Locked product decisions (do not leave half-planned):
 * 1. Understand order = SOS core first (STEP library → Loop Monitor → ONM → RCD),
 *    then BOQ & scope (projection, not a rung).
 * 2. SOS ③ Menu home = ONM (design/bind compound family). STEP Decisions panel
 *    is fabrication STEP handoff → chrome SOS ⑤, not ③.
 * 3. Help · SOS must teach the SOS ladder in-panel (see help_sos_section.js).
 *    Decide-loop ①–④ beats ≠ SOS rungs — Help says so explicitly.
 * 4. Chat · SOS Q&A — keyword answers for 'sos' / 'spine of spine'.
 * 5. ASG climb (absolute upstream): Versions → Loop Monitor → (after pattern
 *    green) ONM → RCD → STEP library. Pattern family never jumps to ONM first.
 */

import { SPINE_TAB_BY_STAGE, SURFACE_SIX_STAGE } from "./layout/stage_map.js";
import { STAGE_AREAS } from "./spine_stage_areas.js";

const _grp = (title, tab) => ({
  title,
  hint: STAGE_AREAS[tab].menuHint,
  ids: Object.keys(SURFACE_SIX_STAGE).filter(
    (id) =>
      (SPINE_TAB_BY_STAGE[SURFACE_SIX_STAGE[id]] || "help") === tab &&
      id !== "ea" &&
      id !== "cpc_dashboard",
  ),
});

/** @typedef {{ title: string, hint: string, ids: string[] }} DrawerGroup */

/**
 * Menu IA groups — consumed by drawer.js as DRAWER_GROUPS.
 * Group membership derives from src/layout/stage_map.js (NS-24).
 * Hints come from spine_stage_areas.js (same map as tab tips / Help / Chat).
 * @type {ReadonlyArray<DrawerGroup>}
 */
export const SOS_DRAWER_GROUPS = [
  _grp("Bring in", "bring_in"),
  _grp("Understand", "understand"),
  _grp("Decide", "decide"),
  _grp("Issue · Platform Command", "issue"),
  _grp("Help & AI", "help"),
];

/**
 * ASG climb pathway ids (sealed — runtime Next / waiting).
 * @type {Readonly<Record<string, string>>}
 */
export const SOS_ASG_PATHWAY = Object.freeze({
  parts: "versions",
  pattern_family: "loop_monitor",
  compound_step: "onm",
  rcd_site_instances: "rcd",
  production: "components",
});

/**
 * Menu operator homes — teaching / Help / primer (honest to panel content).
 * @type {Readonly<Record<string, string>>}
 */
export const SOS_MENU_HOME = Object.freeze({
  parts: "versions",
  pattern_family: "loop_monitor",
  onm_bridge: "onm",
  compound_step: "onm",
  rcd_site_instances: "rcd",
  production: "manufacturing",
  production_handoff: "step_decisions",
});

/**
 * Flyout label + tooltip for SOS-relevant Menu items.
 * @type {Readonly<Record<string, { label: string, title: string }>>}
 */
export const SOS_MENU_ITEM_CHROME = Object.freeze({
  versions: Object.freeze({
    label: "Versions · SOS ①",
    title: "SOS ① Parts — open snapshot / bid evidence (ASG Next for Parts)",
  }),
  components: Object.freeze({
    label: "STEP library · parts",
    title:
      "STEP library = parts bank (after Request reprocess / Open). Production schedule views live here too — ASG Next climbs here after RCD. Not a second SOS number on the face.",
  }),
  loop_monitor: Object.freeze({
    label: "Loop Monitor · SOS ②",
    title: "SOS ② Pattern family — component mapping / family posture",
  }),
  onm: Object.freeze({
    label: "ONM · aggregate ★ ②→③",
    title:
      "★ Aggregation plan / ONM — after pattern family is green. Size one compound STEP family (X×Y) before emit (ASG Next for ③)",
  }),
  procurement: Object.freeze({
    label: "Purchase Orders · SOS ⑤",
    title:
      "SOS ⑤ Purchase Orders — issue POs after compound families exist; not a substitute for ONM ★. PPA is not the climb.",
  }),
  rcd: Object.freeze({
    label: "Reference Conditions · SOS ④",
    title: "SOS ④ RCD site instances & terminations (ASG Next for sites)",
  }),
  step_decisions: Object.freeze({
    label: "STEP Decisions · SOS ⑤",
    title: "SOS ⑤ Production — approver sign-off for fabrication STEP handoffs",
  }),
  manufacturing: Object.freeze({
    label: "Platform Command · SOS ⑤",
    title:
      "Platform Command = Shared problem board = mission outcome board — runtime clears open problems; not agent scorecards",
  }),
  help: Object.freeze({
    // Field 2026-09-08: "why can't I find the org manual?" — the Menu names it.
    label: "Help & Organization Manual · SOS",
    title:
      "Stage tabs + SOS upstream first (RCD¹ → parts → pattern family). Full ladder after pattern is green.",
  }),
  chat: Object.freeze({
    label: "Chat · SOS walk",
    title:
      "Stuck? Open Chat — tap What's next? / SOS walk. Live Next-chip walk (upstream first), zero tokens.",
  }),
});

/** Launcher tooltip — decide loop + SOS. */
export const SOS_MENU_LAUNCHER_TITLE =
  "Start here — Menu holds the stage tabs (Feed · Formations · Detail) and SOS upstream (RCD¹ → parts → pattern). ONM stays silent unless a family is owed.";

/**
 * @param {string} panelId
 * @param {string} [fallback]
 * @returns {string}
 */
export function sosMenuLabel(panelId, fallback = "") {
  const chrome = SOS_MENU_ITEM_CHROME[String(panelId || "").trim()];
  return chrome?.label || fallback || String(panelId || "").trim();
}

/**
 * @param {string} panelId
 * @returns {string}
 */
export function sosMenuTitle(panelId) {
  return SOS_MENU_ITEM_CHROME[String(panelId || "").trim()]?.title || "";
}

/**
 * Apply SOS chrome to flyout toggle buttons (label + title).
 * @param {ParentNode|null|undefined} flyout
 * @param {(s: string) => string} [translate]
 */
export function applySosMenuChrome(flyout, translate = (s) => s) {
  if (!flyout || typeof flyout.querySelectorAll !== "function") return;
  for (const btn of flyout.querySelectorAll("[data-drawer-toggle]")) {
    const id = String(btn.getAttribute("data-drawer-toggle") || "").trim();
    const chrome = SOS_MENU_ITEM_CHROME[id];
    if (!chrome) continue;
    btn.textContent = translate(chrome.label);
    btn.title = translate(chrome.title);
  }
}

/**
 * Help / primer prose: Menu homes vs ASG Next (honest to panel content).
 * @returns {string}
 */
export function formatSosMenuMap() {
  return (
    "Menu map (decide loop × SOS) — upstream first:\n" +
    "Menu lists panels; ASG Next is the climb order (they can differ).\n" +
    "RCD¹ — Bring in / Understand → Reference Conditions (baseline)\n" +
    "① Parts — Bring in → Versions · Understand → STEP library (parts bank)\n" +
    "② Pattern family — Understand → Loop Monitor\n" +
    "Stop until pattern is green. Then:\n" +
    "★ Aggregation plan / ONM (②→③) — Understand → ONM\n" +
    "③ Compound STEP — Understand → ONM (bind)\n" +
    "④ RCD site instances — Understand → RCD\n" +
    "⑤ Production — Issue → Platform Command · STEP Decisions · Purchase Orders\n" +
    "ASG Next (live climb): Versions → Loop Monitor → Platform Command. ONM stays silent unless a family is owed."
  );
}
