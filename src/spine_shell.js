/**
 * DFMA decide-loop spine shell — Wave 1 of the Decide-Loop Spine plan
 * (`app/docs/UI_SURFACE_INVENTORY.md`, North Star).
 *
 * This is a PARALLEL shell chrome, dark-launched behind `?shell=spine`. It
 * does not re-mount anything: the default shell + panels mount as usual, and
 * the spine then *re-hosts* the already-wired region nodes into four stage
 * containers (Bring in → Understand → Decide → Issue) under one stage nav.
 * Because it moves existing DOM nodes (rather than re-running mount funcs),
 * every panel's listeners + event-bus subscriptions keep working unchanged —
 * the safest possible "re-host", and the reason the default shell and all
 * unit/e2e selectors stay green while this is flagged off.
 *
 * SDK leverage (per the plan): the nav is a `lit-html` render wrapped in a
 * Shoelace `<sl-tab-group>` (chrome), and the posture/KPI pill is `lit-html`
 * bound to the Wave-0 nanostores (`activeStage`, `dfmaGate`, `reuseRatio`).
 * The single live state source is what lets the nav, posture, and (Wave 2)
 * command bar all read one model instead of each caching its own copy.
 */
import { html, render } from "lit-html";
import {
  activeStage as _activeStage,
  bidContext as _bidContext,
  commandRegistry as _commandRegistry,
  dfmaGate as _dfmaGate,
  dfmaState as _dfmaState,
  nextActionPlan as _nextActionPlan,
  processWaiting as _processWaiting,
  bidNeedsProcess as _bidNeedsProcess,
  bidHasOpenable as _bidHasOpenable,
  publishedNextActions as _publishedNextActions,
  rcdDescriptor as _rcdDescriptor,
  reuseRatio as _reuseRatio,
  runtimeObjective as _runtimeObjective,
  setActiveStage as _setActiveStage,
} from "./state/stores.js";
import { postureText, bindPostureTooltip } from "./spine_posture.js";
import { RCD_VIEW_CSS, rcdCardTemplate, rcdChipTemplate } from "./spine_rcd_view.js";
import { mountIssueOutputsCard } from "./issue_outputs_card.js";
import { STAGE_DOT_CSS, stageProgress } from "./stage_progress.js";
import { leadFreshSession } from "./spine_led.js";
import { STAGE_DEFS, STAGE_NAV_CSS, makeNavKeydown, navTemplate, normalizeStage } from "./spine_stage_nav.js";
import { mountStageReadinessHosts } from "./spine_stage_readiness.js";
import {
  publishedActionsTemplate,
  SPINE_PUBLISHED_CSS,
} from "./spine_published_actions.js";

// Re-exported for existing importers/specs; the owning modules live elsewhere
// now (nav; posture label + alive tooltip moved to spine_posture.js for budget).
export { STAGE_DEFS, normalizeStage };
export { postureText, postureTooltip } from "./spine_posture.js";
import { mountCommandBar } from "./command_bar.js";
import { registerSpineCommands, COMMAND_BAR_IDS } from "./spine_commands.js";
import { bindRuntimeNextChrome, nextTone as nextToneFromDriver } from "./spine_runtime_next.js";
import { installCopilotCollapse, installChromeOverflow } from "./spine_density.js";
import * as eventBus from "./event_bus.js";
import { tr } from "./i18n.js";

/** Re-export for existing importers/specs. */
export const nextTone = nextToneFromDriver;

/* -------------------------------------------------------------------------- */
/* Pure helpers (unit-tested)                                                 */
/* -------------------------------------------------------------------------- */

const DEFAULT_STAGE = "understand";

/**
 * Which stage pane an existing shell region node is re-hosted into. Regions
 * not listed here are persistent chrome (header/timeline/strip/notif/drawer)
 * or handled specially (llm → co-pilot) and are left in place.
 */
export const REGION_STAGE_MAP = Object.freeze({
  param: "bring_in",
  parameter: "bring_in",
  ingest: "bring_in",
  scene: "understand",
});

/** Map a release-gate status to a pill tone (reuses the lit pill vocabulary). */
export function gateTone(gate) {
  switch (String(gate || "").toLowerCase().trim()) {
    case "pass":
    case "go":
      return "ready";
    case "fail":
    case "no-go":
      return "act";
    case "warning":
    case "warn":
      return "warn";
    default:
      return "neutral";
  }
}

/* -------------------------------------------------------------------------- */
/* Chrome styles (scoped to the spine; only active under [data-spine="1"])     */
/* -------------------------------------------------------------------------- */

const STYLE_ID = "luxon-spine-styles";
const SPINE_CSS = `
  .luxon-shell-root[data-spine="1"] .spine-chrome {
    position: absolute;
    top: calc(var(--luxon-shell-header-h) + var(--luxon-shell-timeline-h));
    left: 0;
    right: 0;
    z-index: 100; /* stacking sheet also fixes position:fixed — see panel_stacking.js */
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 4px 10px;
    background: rgba(16, 18, 24, 0.97);
    border-bottom: 1px solid #2c2f36;
    pointer-events: auto;
    min-height: 34px;
    box-sizing: border-box;
  }
  /* The global disclaimer banner is fixed at header+timeline by the static
     shell CSS, which is exactly where the spine command bar sits — so the bar
     (z-index 7) painted over the banner and its Acknowledge button caught no
     clicks. While the spine is mounted, drop the banner just below the command
     bar and lift it above the bar so Acknowledge stays visible and clickable.
     Doubled class keeps this ahead of the static body.has-shell rule. */
  body.has-spine.has-shell #disclaimer_banner {
    top: calc(var(--luxon-shell-header-h) + var(--luxon-shell-timeline-h) + var(--luxon-spine-chrome-h, 38px));
    z-index: 8;
  }
  .luxon-shell-root[data-spine="1"] .spine-tabs::part(nav) { gap: 2px; }
  .luxon-shell-root[data-spine="1"] .spine-tablist {
    display: flex;
    gap: 4px;
    flex: 0 0 auto;
  }
  .luxon-shell-root[data-spine="1"] .spine-tab {
    appearance: none;
    background: transparent;
    color: #c9d1d9;
    border: 1px solid transparent;
    border-radius: var(--lux-r-card, 6px) 6px 0 0;
    padding: 4px 12px;
    font: inherit;
    font-size: var(--lux-fs-md, 1rem);
    cursor: pointer;
    white-space: nowrap;
    min-height: var(--lux-min-tap, 24px);
    display: inline-flex;
    align-items: center;
  }
  .luxon-shell-root[data-spine="1"] .spine-tab:hover { background: rgba(74, 144, 226, 0.12); }
  .luxon-shell-root[data-spine="1"] .spine-tab:focus-visible {
    outline: 2px solid var(--lux-focus, #4a90e2);
    outline-offset: 2px;
  }
  .luxon-shell-root[data-spine="1"] .spine-tab:active { background: rgba(74, 144, 226, 0.2); }
  .luxon-shell-root[data-spine="1"] .spine-tab--active {
    color: #f0f4f8;
    background: rgba(74, 144, 226, 0.22);
    border-color: #4a90e2;
    font-weight: 600;
  }
  .luxon-shell-root[data-spine="1"] .spine-cmd-host { flex: 0 0 auto; }
  .luxon-shell-root[data-spine="1"] .spine-cmdbar {
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
  .luxon-shell-root[data-spine="1"] .spine-cmd {
    appearance: none;
    background: color-mix(in srgb, var(--lux-move, #4a90e2) 14%, transparent);
    color: var(--lux-text-2, #c9d1d9);
    border: 1px solid var(--lux-move-border, #34465c);
    border-radius: var(--lux-r-card, 6px);
    padding: 4px 10px;
    font: inherit;
    font-size: var(--lux-fs-md, 1rem);
    cursor: pointer;
    white-space: nowrap;
  }
  .luxon-shell-root[data-spine="1"] .spine-cmd:hover {
    background: color-mix(in srgb, var(--lux-move, #4a90e2) 28%, transparent);
    color: var(--lux-text, #f0f4f8);
  }

  /* Cue stays whole; the sentence ellipsizes instead of running into it. */
  .luxon-shell-root[data-spine="1"] .spine-next-action {
    min-width: 0; overflow: hidden; text-overflow: ellipsis;
  }
  .luxon-shell-root[data-spine="1"] .spine-next-host {
    flex: 1 1 auto;
    min-width: 0;
    display: inline-flex;
  }
  .luxon-shell-root[data-spine="1"] .spine-next {
    appearance: none;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    max-width: 100%; min-width: 0;
    min-height: var(--lux-min-tap, 28px);
    background: color-mix(in srgb, var(--lux-move, #4a90e2) 14%, transparent);
    color: var(--lux-text-2, #c9d1d9);
    border: 1px solid var(--lux-move-border, #34465c);
    border-radius: var(--lux-r-ctl, 6px);
    padding: 6px 12px;
    font: inherit;
    font-size: var(--lux-fs-md, 1rem);
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .luxon-shell-root[data-spine="1"] .spine-next:hover {
    background: color-mix(in srgb, var(--lux-move, #4a90e2) 28%, transparent);
    color: var(--lux-text, #f0f4f8);
  }
  .luxon-shell-root[data-spine="1"] .spine-next:focus-visible {
    outline: 2px solid var(--lux-focus, #4a90e2);
    outline-offset: 1px;
  }
  .luxon-shell-root[data-spine="1"] .spine-next--act {
    border-color: var(--lux-act-border, #5a2f2f);
    color: var(--lux-act-fg, #ff9a9a);
    background: color-mix(in srgb, var(--lux-act, #cc5555) 20%, transparent);
  }
  .luxon-shell-root[data-spine="1"] .spine-next--warn {
    border-color: var(--lux-check-border, #5a4524);
    color: var(--lux-check-fg, #f6c177);
    background: color-mix(in srgb, var(--lux-check, #c9a227) 20%, transparent);
  }
  .luxon-shell-root[data-spine="1"] .spine-next--ready {
    border-color: var(--lux-go-border, #2f6b3a);
    color: var(--lux-go-fg, #9be6a8);
  }

  /* RCD window + chip styles live in spine_rcd_view.js (RCD_VIEW_CSS) and are
     appended to this sheet at install time. */

  /* "Proposed at last publish" — a read-only record of the engine's
     server-authored next-best actions (manifest.viewer.nextActions, the twin
     of runtime_next_actions.csv). A converged Understand-pane card like the RCD
     window, not a new shell region or drawer panel. Collapses to nothing when
     the last publish proposed nothing. */
  .luxon-shell-root[data-spine="1"] .spine-pub-card {
    background: rgba(18, 20, 26, 0.96);
    border: 1px solid #2c2f36;
    border-radius: var(--lux-r-card, 6px);
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    flex: 0 0 auto;
    font-size: var(--lux-fs-md, 1rem);
    color: #c9d1d9;
  }
  .luxon-shell-root[data-spine="1"] .spine-pub-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }
  .luxon-shell-root[data-spine="1"] .spine-pub-title {
    font-weight: 600;
    color: #f0f4f8;
    font-size: var(--lux-fs-lg, 1.125rem);
  }
  .luxon-shell-root[data-spine="1"] .spine-pub-count {
    font-size: var(--lux-fs-sm, 0.875rem);
    border-radius: var(--lux-r-pill, 999px);
    padding: 1px 9px;
    border: 1px solid #34465c;
    color: #9aa0a6;
    font-variant-numeric: tabular-nums;
  }
  .luxon-shell-root[data-spine="1"] .spine-pub-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .luxon-shell-root[data-spine="1"] .spine-pub-item {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }
  .luxon-shell-root[data-spine="1"] .spine-pub-dot {
    flex: 0 0 auto;
    width: 8px;
    height: 8px;
    margin-top: 5px;
    border-radius: var(--lux-r-pill, 999px);
    background: var(--lux-text-faint, #6b7280);
  }
  .luxon-shell-root[data-spine="1"] .spine-pub-item--act .spine-pub-dot { background: var(--lux-act, #ff9a9a); }
  .luxon-shell-root[data-spine="1"] .spine-pub-item--warn .spine-pub-dot { background: var(--lux-check, #f6c177); }
  .luxon-shell-root[data-spine="1"] .spine-pub-item--ready .spine-pub-dot { background: var(--lux-go, #9be6a8); }
  .luxon-shell-root[data-spine="1"] .spine-pub-text {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }
  .luxon-shell-root[data-spine="1"] .spine-pub-label { color: #e6edf3; }
  .luxon-shell-root[data-spine="1"] .spine-pub-detail {
    font-size: var(--lux-fs-sm, 0.875rem);
    color: #9aa0a6;
    line-height: 1.4;
  }
  .luxon-shell-root[data-spine="1"] .spine-pub-foot {
    font-size: var(--lux-fs-sm, 0.875rem);
    color: #9aa0a6;
    border-top: 1px solid #2c2f36;
    padding-top: 6px;
    margin: 0;
  }
  .luxon-shell-root[data-spine="1"] .spine-posture {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex: 0 0 auto;
  }
  /* Stage panel — one left-docked column that swaps content per active stage.
     The xeokit canvas stays full-bleed behind it. */
  .luxon-shell-root[data-spine="1"] .spine-stages {
    position: absolute;
    /* Same --luxon-float-top as floating panels (chrome + disclaimer). */
    top: var(--luxon-float-top, calc(var(--luxon-shell-header-h) + var(--luxon-shell-timeline-h) + var(--luxon-spine-chrome-h, 38px) + var(--luxon-shell-disclaimer-offset, 0px)));
    left: var(--luxon-shell-gutter);
    width: min(420px, 34vw);
    bottom: calc(var(--luxon-shell-bottom-h, var(--luxon-shell-strip-h)) + var(--luxon-shell-gutter));
    z-index: 10; /* above floating overlays (9) — stage content stays usable */
    pointer-events: none;
    display: block;
  }
  .luxon-shell-root[data-spine="1"] .spine-pane {
    position: absolute;
    inset: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    pointer-events: auto;
  }
  .luxon-shell-root[data-spine="1"] .spine-pane[hidden] { display: none; }

  /* Neutralize the absolute dock positioning of any region re-hosted into a
     pane so it flows in the column instead of floating at its old coords. */
  .luxon-shell-root[data-spine="1"] .spine-pane [data-shell-region] {
    position: static !important;
    inset: auto !important;
    top: auto !important;
    left: auto !important;
    right: auto !important;
    bottom: auto !important;
    width: auto !important;
    max-width: none !important;
    height: auto !important;
    max-height: 60vh !important;
    min-height: 0 !important;
    margin: 0 !important;
  }
  .luxon-shell-root[data-spine="1"] .spine-pane-empty {
    color: #9aa0a6;
    font-size: var(--lux-fs-md, 1rem);
    background: rgba(18, 20, 26, 0.96);
    border: 1px solid #2c2f36;
    border-radius: var(--lux-r-card, 6px);
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    align-items: flex-start;
  }
  .luxon-shell-root[data-spine="1"] .spine-open-btn {
    appearance: none;
    background: rgba(74, 144, 226, 0.18);
    color: #9bd3ff;
    border: 1px solid #4a90e2;
    border-radius: var(--lux-r-ctl, 5px);
    padding: 5px 12px;
    font: inherit;
    font-size: var(--lux-fs-md, 1rem);
    cursor: pointer;
  }
  .luxon-shell-root[data-spine="1"] .spine-open-btn:hover { background: rgba(74, 144, 226, 0.3); }

  /* Wave 3: legacy drawer panels (Versions / Bid Upload / EA / STEP /
     withdraw) re-hosted inline. They normally render as right-docked fixed
     overlays toggled by .visible; inside a pane we flatten them into the
     column and force them shown regardless of the .visible toggle. */
  .luxon-shell-root[data-spine="1"] .spine-pane > .spine-rehosted {
    display: flex !important;
    position: static !important;
    inset: auto !important;
    top: auto !important;
    left: auto !important;
    right: auto !important;
    bottom: auto !important;
    width: auto !important;
    max-width: none !important;
    height: auto !important;
    max-height: none !important;
    min-height: 0 !important;
    margin: 0 !important;
    z-index: auto !important;
    border-left: none !important;
  }
  .luxon-shell-root[data-spine="1"] .spine-pane > .spine-rehosted + .spine-rehosted {
    margin-top: 12px !important;
    padding-top: 12px !important;
    border-top: 1px solid #2c2f36 !important;
  }

  /* Understand data-view sub-nav (Routing / Scenes / Build Layers): the EA
     sections the spine collapses out of the Decide tab row stay reachable. */
  .luxon-shell-root[data-spine="1"] .spine-subnav {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    flex: 0 0 auto;
  }
  .luxon-shell-root[data-spine="1"] .spine-subnav-btn {
    appearance: none;
    background: rgba(74, 144, 226, 0.14);
    color: #c9d1d9;
    border: 1px solid #34465c;
    border-radius: var(--lux-r-card, 6px);
    padding: 4px 10px;
    font: inherit;
    font-size: var(--lux-fs-md, 1rem);
    cursor: pointer;
    white-space: nowrap;
  }
  .luxon-shell-root[data-spine="1"] .spine-subnav-btn:hover {
    background: rgba(74, 144, 226, 0.28);
    color: #f0f4f8;
  }

  /* Co-pilot — the persistent right column hosting the chat box. */
  .luxon-shell-root[data-spine="1"] .spine-copilot {
    position: absolute;
    top: var(--luxon-float-top, calc(var(--luxon-shell-header-h) + var(--luxon-shell-timeline-h) + var(--luxon-spine-chrome-h, 38px) + var(--luxon-shell-disclaimer-offset, 0px)));
    right: var(--luxon-shell-gutter);
    width: var(--luxon-shell-rail-w);
    bottom: calc(var(--luxon-shell-bottom-h, var(--luxon-shell-strip-h)) + var(--luxon-shell-gutter));
    z-index: 6;
    overflow: auto;
    pointer-events: auto;
    display: flex;
    flex-direction: column;
  }
  .luxon-shell-root[data-spine="1"] .spine-copilot [data-shell-region] {
    position: static !important;
    inset: auto !important;
    width: auto !important;
    max-width: none !important;
    height: auto !important;
    max-height: none !important;
    min-height: 0 !important;
    flex: 1 1 auto;
  }
  /* Chat is the primary fill; the notification log re-hosts beneath it as a
     height-capped, scrollable footer. In classic mode notif floats on the
     right rail at absolute coords — the same rail the co-pilot now owns — so
     re-hosting it here (flow layout) is what removes the chat/notif overlap. */
  .luxon-shell-root[data-spine="1"] .spine-copilot [data-shell-region="notif"] {
    flex: 0 0 auto !important;
    max-height: 40% !important;
    margin-top: 10px !important;
    padding-top: 10px !important;
    border-top: 1px solid var(--lux-border-subtle, #2c2f36) !important;
    overflow: auto !important;
  }
`;

function ensureStyles(doc) {
  if (!doc || typeof doc.getElementById !== "function") return;
  if (doc.getElementById(STYLE_ID)) return;
  const styleEl = doc.createElement("style");
  styleEl.id = STYLE_ID;
  styleEl.textContent =
    SPINE_CSS + RCD_VIEW_CSS + STAGE_DOT_CSS + STAGE_NAV_CSS + SPINE_PUBLISHED_CSS;
  doc.head.appendChild(styleEl);
}

/* -------------------------------------------------------------------------- */
/* lit-html templates                                                         */
/* -------------------------------------------------------------------------- */

function postureTemplate({ gate, reuseRatio }) {
  const tone = gateTone(gate);
  return html`<span
    class=${"luxon-pill"}
    data-spine-posture=""
    data-spine-posture-tone=${tone}
    >${postureText({ gate, reuseRatio })}</span
  >`;
}

/* -------------------------------------------------------------------------- */
/* mountSpineShell                                                            */
/* -------------------------------------------------------------------------- */

/**
 * @typedef {object} SpineStores
 * @property {{get:()=>string, subscribe:(fn:Function)=>()=>void}} activeStage
 * @property {{get:()=>(string|null), subscribe:(fn:Function)=>()=>void}} dfmaGate
 * @property {{get:()=>(number|null), subscribe:(fn:Function)=>()=>void}} reuseRatio
 * @property {{get:()=>Array<object>, subscribe:(fn:Function)=>()=>void}} publishedNextActions
 * @property {(stage:string)=>string} setActiveStage
 */

/**
 * Mount the spine chrome and re-host the existing region nodes into four
 * stage panes. Idempotent-ish: pass the same `shellRoot` once.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.shellRoot The `.luxon-shell-root` element.
 * @param {Record<string, HTMLElement>} [opts.regions] Existing region nodes to re-host.
 * @param {{openDrawer?: Function, notify?: Function}} [opts.host] Shell host.
 * @param {Partial<SpineStores>} [opts.stores] Injectable stores (defaults to the app stores).
 * @param {{decide?: HTMLElement[], issue?: HTMLElement[]}|null} [opts.legacyPanels]
 *        Wave 3: real legacy panel nodes (EA/STEP → Decide, withdraw → Issue)
 *        re-hosted inline instead of deep-linking. The caller passes only the
 *        nodes the current role may see (RBAC) and loads each in place via its
 *        own handle; the spine just flattens + reveals them. When omitted, the
 *        Decide/Issue panes fall back to deep-link cards (Wave 1 behavior).
 * @param {((hostEl: HTMLElement) => (()=>void)|void)|null} [opts.mountDecideRegister]
 *        Mounts the Decision Register card into a host node pinned to the TOP
 *        of the Decide pane (above the re-hosted EA console) — the read-side
 *        convergence of the five decision surfaces (audit C13). The host owns
 *        the card (fetch/poll/deep-links); the returned dispose is tracked so a
 *        spine teardown cleans it up. Converged stage content, not a counted
 *        shell region or drawer panel. When omitted, no register card mounts.
 * @param {((sectionId: string) => void)|null} [opts.onShowDataView]
 *        Wave 3: invoked with an EA section id (routing/scenes/layers) from the
 *        Understand sub-nav, so those collapsed sections stay reachable as
 *        Understand sub-views. When omitted, the sub-nav is not rendered.
 * @param {(() => void)|null} [opts.onExitToClassic]
 *        Wave 4: invoked when the user clicks "Classic layout" — the reversible
 *        escape hatch the gradual rollout relies on. When omitted, no exit
 *        affordance is rendered.
 * @param {() => Promise<unknown>} [opts.ensureChrome] Lazy Shoelace loader (injectable for tests).
 * @param {{publish: (t: string, p?: unknown) => void}} [opts.bus]
 *        Event bus used to announce `autonomy:proposed` / `autonomy:accepted`
 *        so the headless signal probe can measure runtime-driven adoption.
 *        Injectable for tests; defaults to the shared bus.
 * @param {Document} [opts.document] Injectable document (defaults to global).
 * @returns {{ el: HTMLElement, getActiveStage: () => string, showStage: (s: string) => void, dispose: () => void }}
 */
export function mountSpineShell({
  shellRoot,
  regions = {},
  host = {},
  stores = {},
  registry = _commandRegistry,
  legacyPanels = null,
  mountDecideRegister = null,
  onShowDataView = null,
  onExitToClassic = null,
  ensureChrome,
  bus = eventBus,
  document: doc = typeof document !== "undefined" ? document : null,
} = {}) {
  if (!shellRoot || !doc) {
    return {
      el: null,
      getActiveStage: () => DEFAULT_STAGE,
      showStage: () => {},
      dispose: () => {},
    };
  }

  const activeStage = stores.activeStage || _activeStage;
  const dfmaGate = stores.dfmaGate || _dfmaGate;
  const dfmaState = stores.dfmaState || _dfmaState;
  const reuseRatio = stores.reuseRatio || _reuseRatio;
  const nextActionPlan = stores.nextActionPlan || _nextActionPlan;
  const runtimeObjective = stores.runtimeObjective || _runtimeObjective;
  const bidContext = stores.bidContext || _bidContext;
  const processWaiting = stores.processWaiting || _processWaiting;
  const bidNeedsProcess = stores.bidNeedsProcess || _bidNeedsProcess;
  const bidHasOpenable = stores.bidHasOpenable || _bidHasOpenable;
  const rcdDescriptor = stores.rcdDescriptor || _rcdDescriptor;
  const publishedNextActions = stores.publishedNextActions || _publishedNextActions;
  const setActiveStage = stores.setActiveStage || _setActiveStage;

  ensureStyles(doc);
  shellRoot.dataset.spine = "1";
  // Flag the document while the spine is mounted. The global disclaimer banner
  // is a fixed sibling that lives *outside* the shell root, so it cannot read
  // `[data-spine]`; the body class lets its CSS clear the spine command bar
  // (which otherwise paints over — and intercepts clicks on — its Acknowledge
  // control) instead of hiding behind it.
  try {
    doc.body?.classList.add("has-spine");
  } catch {
    /* non-DOM host */
  }

  // --- chrome (nav + posture) ---------------------------------------------
  const chrome = doc.createElement("div");
  chrome.className = "spine-chrome";
  const navHost = doc.createElement("div");
  navHost.className = "spine-nav-host";
  const cmdHost = doc.createElement("div");
  cmdHost.className = "spine-cmd-host";
  // Runtime "Next" affordance host — the engine's recommended next move,
  // re-rendered whenever the plan store recomputes. Sits between the command
  // bar and the (right-pushed) posture pill.
  const nextHost = doc.createElement("div");
  nextHost.className = "spine-next-host";
  nextHost.dataset.spineNextHost = "";
  const posture = doc.createElement("div");
  posture.className = "spine-posture";
  chrome.appendChild(navHost);
  chrome.appendChild(cmdHost);
  chrome.appendChild(nextHost);
  chrome.appendChild(posture);
  shellRoot.appendChild(chrome);

  // --- stage panes ---------------------------------------------------------
  const stagesEl = doc.createElement("div");
  stagesEl.className = "spine-stages";
  /** @type {Record<string, HTMLElement>} */
  const panes = {};
  /** @type {Record<string, HTMLElement>} */
  const readinessHosts = {};
  for (const def of STAGE_DEFS) {
    const pane = doc.createElement("div");
    pane.className = "spine-pane";
    pane.dataset.stage = def.id;
    pane.hidden = true;
    const readyHost = doc.createElement("div");
    readyHost.dataset.spineStageReadiness = def.id;
    readinessHosts[def.id] = readyHost;
    pane.appendChild(readyHost);
    panes[def.id] = pane;
    stagesEl.appendChild(pane);
  }
  shellRoot.appendChild(stagesEl);

  // --- co-pilot slot (persistent; collapsed by default in-bid) ------------
  const copilot = doc.createElement("div");
  copilot.className = "spine-copilot";
  copilot.dataset.spineCopilot = "";
  shellRoot.appendChild(copilot);
  const copilotDensity = installCopilotCollapse(copilot, { document: doc });

  // --- re-host existing region nodes --------------------------------------
  /** @type {Array<{node: HTMLElement, parent: Node|null, next: Node|null}>} */
  const moved = [];
  const rehost = (node, target) => {
    if (!node || !target) return;
    moved.push({ node, parent: node.parentNode, next: node.nextSibling });
    target.appendChild(node);
  };
  for (const [regionKey, stageId] of Object.entries(REGION_STAGE_MAP)) {
    const node = regions[regionKey];
    if (node && panes[stageId] && !moved.some((m) => m.node === node)) {
      rehost(node, panes[stageId]);
    }
  }
  // The chat box is the persistent co-pilot.
  if (regions.llm) rehost(regions.llm, copilot);
  // The notification center is persistent chrome too, but in spine mode the
  // right rail belongs to the co-pilot. Left in place it keeps the classic
  // absolute rail coordinates and floats *over* the chat (the Wave 2 overlap
  // bug). Re-hosting it into the co-pilot column drops it into flow layout
  // beneath the chat; CSS caps its height so the chat stays the primary fill.
  if (regions.notif) rehost(regions.notif, copilot);

  // Wave 3: re-host the real EA / STEP (Decide) and withdraw (Issue) panel
  // nodes inline instead of deep-linking. The caller (main.js) passes only the
  // nodes the current role may see and loads each in place via its handle; we
  // flatten + reveal them with the `.spine-rehosted` class (CSS forces display
  // regardless of the `.visible` toggle the spine never fires). Re-hosted nodes
  // bump the pane's childElementCount so the deep-link fallback below is
  // skipped automatically for any stage that received a panel.
  const rehostLegacy = (node, target) => {
    if (!node || !target) return;
    if (moved.some((m) => m.node === node)) return;
    moved.push({ node, parent: node.parentNode, next: node.nextSibling });
    if (node.classList) node.classList.add("spine-rehosted");
    target.appendChild(node);
  };
  const legacy = legacyPanels && typeof legacyPanels === "object" ? legacyPanels : {};
  for (const node of Array.isArray(legacy.decide) ? legacy.decide : []) {
    rehostLegacy(node, panes.decide);
  }
  for (const node of Array.isArray(legacy.issue) ? legacy.issue : []) {
    rehostLegacy(node, panes.issue);
  }

  // Understand sub-nav: the Routing / Scenes / Build Layers sections the spine
  // collapses out of EA's Decide tab row stay reachable here as data views.
  if (typeof onShowDataView === "function") {
    const subnav = doc.createElement("div");
    subnav.className = "spine-subnav";
    subnav.dataset.spineSubnav = "";
    for (const [id, label] of [
      ["routing", "Routing"],
      ["scenes", "Scenes & Groups"],
      ["layers", "Build Layers"],
    ]) {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = "spine-subnav-btn";
      b.dataset.dataView = id;
      b.textContent = label;
      b.addEventListener("click", () => {
        try {
          onShowDataView(id);
        } catch {
          /* sub-view nav is best-effort */
        }
      });
      subnav.appendChild(b);
    }
    panes.understand.insertBefore(subnav, panes.understand.firstChild);
  }

  // RCD project window (read-only): pinned to the top of the Understand stage
  // so the baseline the runtime is grounded in is visible alongside the model.
  const rcdHost = doc.createElement("div");
  rcdHost.className = "spine-rcd-host";
  rcdHost.dataset.spineRcdHost = "";
  panes.understand.insertBefore(rcdHost, panes.understand.firstChild);

  // Compact RCD chip topping Bring in — phase 1 opens the bid against the
  // RCD, so its status must be readable here (see spine_rcd_view.js).
  const rcdChipHost = doc.createElement("div");
  rcdChipHost.className = "spine-rcd-bring-host";
  rcdChipHost.dataset.spineRcdChipHost = "";
  panes.bring_in.insertBefore(rcdChipHost, panes.bring_in.firstChild);

  // Wave 3b: Versions + Live Bid Upload inline in Bring in (same pattern as
  // Decide/Issue). Insert after the RCD chip so Open/Process/Upload lead.
  {
    const bringIn = Array.isArray(legacy.bring_in) ? legacy.bring_in : [];
    const before = rcdChipHost.nextSibling;
    for (const node of bringIn) {
      if (!node || !panes.bring_in) continue;
      if (moved.some((m) => m.node === node)) continue;
      moved.push({ node, parent: node.parentNode, next: node.nextSibling });
      if (node.classList) node.classList.add("spine-rehosted");
      panes.bring_in.insertBefore(node, before);
    }
  }

  // "Proposed at last publish" card, just under the RCD window — both are
  // read-only Understand-pane context (what the runtime is grounded in, and
  // what it proposed last). No new shell region / drawer panel.
  const publishedHost = doc.createElement("div");
  publishedHost.className = "spine-pub-host";
  publishedHost.dataset.spinePublishedHost = "";
  panes.understand.insertBefore(publishedHost, rcdHost.nextSibling);

  // Decision Register card: the read-side convergence of the five decision
  // surfaces (audit C13). Pinned to the TOP of the Decide pane (insertBefore
  // firstChild → above the re-hosted EA console) so "what still needs a
  // decision" leads the stage instead of being scattered across panels. The
  // host (main.js) owns the card; its dispose is tracked below. Converged
  // stage content — no new shell region / drawer panel.
  let disposeDecideRegister = null;
  if (typeof mountDecideRegister === "function") {
    const decideRegisterHost = doc.createElement("div");
    decideRegisterHost.className = "spine-decide-register-host";
    decideRegisterHost.dataset.spineDecideRegisterHost = "";
    panes.decide.insertBefore(decideRegisterHost, panes.decide.firstChild);
    try {
      const d = mountDecideRegister(decideRegisterHost);
      if (typeof d === "function") disposeDecideRegister = d;
    } catch {
      /* the stage still works without the register card */
    }
  }

  // Decide / Issue fallback: when a stage received no re-hosted panel (Wave 1
  // behavior, or a role that may not see it), show a card that deep-links into
  // the existing drawer panel via the shared host.
  function emptyPane(stageId, label, drawerId) {
    const wrap = doc.createElement("div");
    wrap.className = "spine-pane-empty";
    const p = doc.createElement("p");
    p.textContent = label;
    wrap.appendChild(p);
    if (drawerId && typeof host.openDrawer === "function") {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "spine-open-btn";
      btn.dataset.spineOpen = drawerId;
      btn.textContent =
        drawerId === "vendor_links" ? tr("Open Vendor Links →") : tr("Open deliverables");
      btn.addEventListener("click", () => {
        try {
          host.openDrawer(drawerId);
        } catch {
          /* opening a drawer must not break the shell */
        }
      });
      wrap.appendChild(btn);
    }
    panes[stageId].appendChild(wrap);
  }
  // Soft readiness hosts don't count as stage content for deep-link fallback.
  const paneHasHostedContent = (pane) =>
    [...pane.children].some((c) => !c?.dataset?.spineStageReadiness);
  if (!paneHasHostedContent(panes.decide)) {
    const label = "Decide — Validate / Reject open decisions in Decision Space.";
    emptyPane("decide", label, "decision_space");
  }
  if (!paneHasHostedContent(panes.issue)) {
    const label = "Issue — STEP files, fabrication order & POs by quantity and vendor.";
    emptyPane("issue", label, "withdraw");
  }

  // U3-b — Issue outputs convergence card (operator-flow phase 4; see
  // issue_outputs_card.js). Mounted after the fallback computation above so
  // Wave-1 mounts keep their deliverables deep-link button.
  const issueOutputsHost = doc.createElement("div");
  issueOutputsHost.dataset.spineIssueOutputsHost = "";
  readinessHosts.issue.after(issueOutputsHost);
  const disposeIssueOutputs = mountIssueOutputsCard(issueOutputsHost, { document: doc, onQualityCheck: () => registry.run("qualityCheck") });

  // --- nav interactions (delegated; works with or without Shoelace upgrade) -
  /** @type {{ pauseOnManualStage?: Function, renderNext?: Function, dispose?: Function }} */
  let runtimeNext = { pauseOnManualStage: () => false, renderNext: () => {}, dispose: () => {} };
  function pickStage(stageId) {
    setActiveStage(stageId);
    runtimeNext.pauseOnManualStage?.(stageId, stageProgress.get());
  }
  function onNavClick(e) {
    const t = e.target;
    const btn = t && typeof t.closest === "function" ? t.closest("[data-stage]") : null;
    if (!btn) return;
    e.preventDefault();
    pickStage(btn.dataset.stage);
  }
  navHost.addEventListener("click", onNavClick);
  const onNavKeydown = makeNavKeydown({
    getActive: () => activeStage.get(),
    setActive: pickStage,
    root: navHost,
  });
  navHost.addEventListener("keydown", onNavKeydown);

  runtimeNext = bindRuntimeNextChrome({
    nextHost,
    bus,
    registry,
    setActiveStage,
    nextActionPlan,
    dfmaGate,
    dfmaState,
    runtimeObjective,
    bidContext,
    reuseRatio,
    processWaiting,
    bidNeedsProcess,
    bidHasOpenable,
    document: doc,
  });
  const renderNext = () => runtimeNext.renderNext?.();

  const stageReadiness = mountStageReadinessHosts({
    hostsByStage: readinessHosts,
    getActiveStage: () => activeStage.get(),
    getCtx: () => ({
      bidContext: bidContext.get?.(),
      hasOpenable: Boolean(bidHasOpenable.get?.()),
      needsProcess: Boolean(bidNeedsProcess.get?.()),
      processWaiting: Boolean(processWaiting.get?.()),
      progress: stageProgress.get(),
    }),
    document: doc,
  });

  function showStage(stage) {
    const s = normalizeStage(stage);
    for (const def of STAGE_DEFS) {
      panes[def.id].hidden = def.id !== s;
    }
    render(navTemplate(s, stageProgress.get()), navHost);
    stageReadiness.refresh();
  }

  function renderPosture() {
    render(
      postureTemplate({ gate: dfmaGate.get(), reuseRatio: reuseRatio.get() }),
      posture,
    );
  }

  function renderRcd(rcd) {
    render(rcdCardTemplate(rcd), rcdHost);
    render(rcdChipTemplate(rcd, () => setActiveStage("understand")), rcdChipHost);
  }

  function renderPublished(actions) {
    render(publishedActionsTemplate(actions), publishedHost);
  }

  // --- command bar (Wave 2): converge Settings/Add-Files/Ask-AI -----------
  // Register the canonical commands into the shared registry, then render the
  // global ones in the chrome. The decide/issue deep-link buttons above and
  // any other surface can `registry.run(id)` the same definitions.
  const disposeCommands = registerSpineCommands({ registry, host, setActiveStage, document: doc });
  const commandBar = mountCommandBar({ container: cmdHost, registry, ids: COMMAND_BAR_IDS });
  // Settings + Classic live in More ▾ so the primary bar stays Add data · Ask AI.
  const chromeOverflow = installChromeOverflow({
    cmdHost,
    registry,
    onExitToClassic,
    document: doc,
  });

  // Fresh loop: align the active tab with "Start here" on Bring in (UAT #2).
  leadFreshSession({
    getProgress: () => stageProgress.get(),
    getActiveStage: () => activeStage.get(),
    setActiveStage,
  });

  // --- store subscriptions -------------------------------------------------
  const unsubs = [];
  // nanostores subscribe fires immediately, so initial render is synchronous.
  unsubs.push(activeStage.subscribe((s) => showStage(s)));
  unsubs.push(dfmaGate.subscribe(() => renderPosture()));
  unsubs.push(reuseRatio.subscribe(() => renderPosture()));
  // CER-2 tail — alive posture tooltip (gate + live objective + freshness),
  // bound to the stable `posture` container so lit re-renders never clobber it.
  unsubs.push(
    bindPostureTooltip(posture, {
      dfmaGate,
      reuseRatio,
      objectiveStore: runtimeObjective,
      pulseStore: stores.pulseState,
      nextPlanStore: nextActionPlan,
      bidContextStore: bidContext,
      dfmaStore: dfmaState,
      processWaitingStore: processWaiting,
      needsProcessStore: bidNeedsProcess,
    }),
  );
  // One completion face: planner + Process/SOS/objective/gate/idle arbitration.
  for (const store of [
    nextActionPlan,
    dfmaGate,
    dfmaState,
    reuseRatio,
    runtimeObjective,
    bidContext,
    processWaiting,
    bidNeedsProcess,
    bidHasOpenable,
  ]) {
    unsubs.push(
      store.subscribe(() => {
        renderNext();
        stageReadiness.refresh();
      }),
    );
  }
  // The RCD window mirrors the project baseline the planner is grounded in.
  unsubs.push(rcdDescriptor.subscribe((rcd) => renderRcd(rcd)));
  // Stage dots: re-render the nav whenever the loop's evidence changes.
  unsubs.push(stageProgress.subscribe(() => showStage(activeStage.get())));
  // The "last publish" card mirrors the engine's server-authored proposals.
  unsubs.push(publishedNextActions.subscribe((a) => renderPublished(a)));

  // --- lazy Shoelace chrome (non-fatal) ------------------------------------
  const loadChrome = ensureChrome
    ? ensureChrome
    : () => import("./ui/sl.js").then((m) => m.ensureShoelaceShell());
  Promise.resolve()
    .then(loadChrome)
    .catch(() => {
      // lit nav + delegated clicks already work; Shoelace is cosmetic only.
    });

  function dispose() {
    for (const u of unsubs) {
      try {
        u();
      } catch {
        /* idempotent */
      }
    }
    try {
      commandBar.dispose();
    } catch {
      /* idempotent */
    }
    try {
      chromeOverflow.dispose();
    } catch {
      /* idempotent */
    }
    try {
      copilotDensity.dispose();
    } catch {
      /* idempotent */
    }
    try {
      disposeCommands();
    } catch {
      /* idempotent */
    }
    try {
      disposeDecideRegister?.();
      disposeIssueOutputs();
    } catch {
      /* idempotent */
    }
    navHost.removeEventListener("click", onNavClick);
    navHost.removeEventListener("keydown", onNavKeydown);
    try {
      runtimeNext.dispose();
    } catch {
      /* idempotent */
    }
    try {
      stageReadiness.dispose();
    } catch {
      /* idempotent */
    }
    // Restore re-hosted nodes to their original place so a remount (or a test)
    // is not left with orphaned panels.
    for (let i = moved.length - 1; i >= 0; i -= 1) {
      const { node, parent, next } = moved[i];
      try {
        // Strip the Wave 3 re-host marker so a restored legacy panel returns to
        // its default fixed-overlay behavior (no-op for region nodes).
        if (node.classList) node.classList.remove("spine-rehosted");
        if (parent) parent.insertBefore(node, next);
      } catch {
        /* best-effort restore */
      }
    }
    try {
      chrome.remove();
      stagesEl.remove();
      copilot.remove();
    } catch {
      /* ignore */
    }
    delete shellRoot.dataset.spine;
    try {
      doc.body?.classList.remove("has-spine");
    } catch {
      /* non-DOM host */
    }
  }

  return {
    el: chrome,
    getActiveStage: () => normalizeStage(activeStage.get()),
    showStage,
    dispose,
  };
}
