import { injectLuxonUiPolish } from "./luxon_ui_polish.js";
import { applySavedTextScale } from "./text_scale.js";
import { translateAnnouncement } from "./i18n.js";
import {
  extractFetchErrorKey,
  isBenignResizeObserverNoise,
  shouldDebounceFetchError,
  shouldSuppressNotification,
} from "./notification_policy.js";
import { toastForHttpError } from "./error_messages.js";
//
// Charter: app/docs/UI_AND_ENGINE_SPRINT.md §3.
//
// The shell owns the regions of the viewer chrome (left/right docks,
// header, bottom strip, notification overflow, drawer launcher) and
// exposes a single `mountShell({viewer, container})` entry point that
// returns a small docking API. Composers (C1..C6) consume `dock(...)`
// to mount their panels into the named regions.
//
// Every composer panel exports `{ id, title, mount(host) }`. The shell
// gives each panel its own DOM container and a `host` object so the
// panel can push notifications, look up sibling panels, and read the
// viewer handle.
//
// This module is intentionally framework-free: no React/Vue/etc. The
// rest of the viewer is plain DOM + Vite, so the shell sticks to that.

/**
 * Stable list of docking regions. Composers reference these by name
 * (e.g. `shell.dock("param", paramPanel)`).
 *
 * - `param`   : left dock (Box A — Parameter Box, C1)
 * - `ingest`  : right dock top (Box B — All-Ingest Tracker, C2)
 * - `llm`     : right dock bottom (Box C — LLM Box, C3)
 * - `strip`   : bottom strip (Box D — Decision Strip, C4)
 * - `header`  : top strip (Box E/G — Identity Header + Ground-Rule, C5)
 * - `notif`   : notification & error center (Box F, C6) — floats over
 *               the header on overflow
 * - `scene`   : centre-right scene panel (Box G — Active 3D scene
 *               summary + BOQ↔IFC coverage). Added by the Boxes A–G
 *               sprint (`app/docs/BOXES_A_TO_G_SPRINT.md`).
 * - `drawer`  : top-right "More" launcher hosting legacy panels (Opus)
 *
 * Boxes A–G sprint mount contract — published alongside the
 * canonical short names so `shell.regions.parameter`,
 * `shell.regions.decisionStrip`, `shell.regions.identity`,
 * `shell.regions.notifications`, and `shell.regions.scene` all
 * resolve to the matching DOM region. Old short keys
 * (`param`/`strip`/`header`/`notif`) keep working for back-compat with
 * `shell.dock(...)` callers.
 */
export const SHELL_REGIONS = Object.freeze([
  "param",
  "ingest",
  "llm",
  "strip",
  "header",
  "notif",
  "scene",
  "drawer",
  "timeline", // Live orchestration event timeline (Grok #1 priority)
  "telemetry", // Always-visible runtime tier + last-poll chip cluster (Production Readiness 10/10)
]);

const REGION_ALIASES = Object.freeze({
  parameter: "param",
  decisionStrip: "strip",
  identity: "header",
  notifications: "notif",
});

const STYLE_ID = "luxon-shell-styles";
const SHELL_CSS = `
  .luxon-shell-root {
    --luxon-shell-header-h: 44px;
    --luxon-shell-timeline-h: 18px;
    --luxon-shell-dock-gap: 10px;
    --luxon-shell-dock-top: calc(
      var(--luxon-shell-header-h)
      + var(--luxon-shell-timeline-h)
      + var(--luxon-shell-dock-gap)
      + var(--luxon-shell-disclaimer-offset, 0px)
    );
    --luxon-shell-strip-h: 40px;
    --luxon-shell-strip-reserve: var(--luxon-shell-bottom-h, 84px);
    --luxon-shell-gutter: 12px;
    --luxon-shell-panel-gap: 16px;
    --luxon-shell-param-w: min(340px, 30vw);
    --luxon-shell-scene-w: min(360px, 28vw);
    --luxon-shell-rail-w: min(380px, 32vw);
    --luxon-shell-rail-bottom: calc(
      var(--luxon-shell-strip-reserve) + var(--luxon-shell-gutter)
    );
    --luxon-shell-chrome-bottom: calc(
      var(--luxon-shell-dock-top) + var(--luxon-shell-rail-bottom) + var(--luxon-shell-gutter)
    );
    --luxon-shell-body-h: calc(100vh - var(--luxon-shell-chrome-bottom));
    --luxon-shell-rail-stack-gap: 12px;
    --luxon-shell-rail-h: calc(
      100vh - var(--luxon-shell-dock-top) - var(--luxon-shell-rail-bottom)
    );
    --luxon-shell-rail-inner: calc(
      var(--luxon-shell-rail-h) - (2 * var(--luxon-shell-rail-stack-gap))
    );
    --luxon-shell-ingest-slot: calc(var(--luxon-shell-rail-inner) * 0.46);
    --luxon-shell-notif-slot: calc(var(--luxon-shell-rail-inner) * 0.22);
    --luxon-shell-llm-slot: calc(var(--luxon-shell-rail-inner) * 0.32);
    --luxon-shell-rail-top-notif: calc(
      var(--luxon-shell-dock-top)
      + var(--luxon-shell-ingest-slot)
      + var(--luxon-shell-rail-stack-gap)
    );
    --luxon-shell-rail-top-llm: calc(
      var(--luxon-shell-rail-top-notif)
      + var(--luxon-shell-notif-slot)
      + var(--luxon-shell-rail-stack-gap)
    );
    --luxon-shell-drawer-reserve: 224px;
    --luxon-shell-telemetry-reserve: min(340px, 38vw);
    --luxon-shell-panel-bg: var(--lux-surface);
    --luxon-shell-panel-border-color: #2c2f36;
    --luxon-shell-panel-border: 1px solid var(--luxon-shell-panel-border-color);
    --luxon-shell-panel-radius: 6px;
    --luxon-shell-panel-pad-y: 0.55rem;
    --luxon-shell-panel-pad-x: 0.7rem;
    --luxon-shell-panel-inner-gap: 0.45rem;
    --luxon-shell-panel-stack-gap: 0.35rem;
    --luxon-shell-panel-section-gap: 0.6rem;
    --luxon-shell-panel-divider: 1px dashed var(--luxon-shell-panel-border-color);
    --luxon-shell-panel-action-gap: 0.25rem;
    --luxon-shell-panel-action-divider: 1px solid var(--luxon-shell-panel-border-color);
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 4;
  }
  .luxon-shell-root > [data-shell-region] {
    pointer-events: auto;
  }
  .luxon-shell-root [data-shell-region="header"] {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    min-height: var(--luxon-shell-header-h);
    height: var(--luxon-shell-header-h);
    max-height: var(--luxon-shell-header-h);
    box-sizing: border-box;
    background: var(--lux-surface-header, #14161c);
    border-bottom: 1px solid var(--lux-border-subtle, #2c2f36);
    color: #e8eaed;
    display: flex;
    align-items: center;
    padding: 0 calc(0.75rem + var(--luxon-shell-drawer-reserve)) 0 0.75rem;
    gap: 0.6rem;
    font-size: var(--lux-fs-xs, 0.8rem);
    overflow: hidden;
  }
  .luxon-shell-root [data-shell-region="param"],
  .luxon-shell-root [data-shell-region="ingest"],
  .luxon-shell-root [data-shell-region="llm"],
  .luxon-shell-root [data-shell-region="notif"],
  .luxon-shell-root [data-shell-region="scene"] {
    box-sizing: border-box;
    background: var(--luxon-shell-panel-bg);
    border: var(--luxon-shell-panel-border);
    border-radius: var(--luxon-shell-panel-radius);
    padding: var(--luxon-shell-panel-pad-y) var(--luxon-shell-panel-pad-x);
    color: #e8eaed;
    font-size: var(--lux-fs-xs, 0.8rem);
    display: flex;
    flex-direction: column;
    gap: var(--luxon-shell-panel-inner-gap);
  }
  .luxon-shell-root [data-shell-region="param"] {
    position: absolute;
    top: var(--luxon-shell-dock-top);
    left: var(--luxon-shell-gutter);
    width: var(--luxon-shell-param-w);
    height: min(
      var(--luxon-shell-body-h),
      calc(100vh - var(--luxon-shell-dock-top) - var(--luxon-shell-rail-bottom))
    );
    max-height: min(
      var(--luxon-shell-body-h),
      calc(100vh - var(--luxon-shell-dock-top) - var(--luxon-shell-rail-bottom))
    );
    min-height: 0;
    overflow: hidden;
  }
  .luxon-shell-root [data-shell-region="ingest"] {
    position: absolute;
    top: var(--luxon-shell-dock-top);
    right: var(--luxon-shell-gutter);
    width: var(--luxon-shell-rail-w);
    height: min(
      var(--luxon-shell-ingest-slot),
      calc(100vh - var(--luxon-shell-dock-top) - var(--luxon-shell-rail-bottom))
    );
    max-height: min(
      var(--luxon-shell-ingest-slot),
      calc(100vh - var(--luxon-shell-dock-top) - var(--luxon-shell-rail-bottom))
    );
    min-height: 0;
    overflow: auto;
  }
  .luxon-shell-root [data-shell-region="llm"] {
    position: absolute;
    top: var(--luxon-shell-rail-top-llm);
    right: var(--luxon-shell-gutter);
    width: var(--luxon-shell-rail-w);
    height: min(
      var(--luxon-shell-llm-slot),
      calc(100vh - var(--luxon-shell-rail-top-llm) - var(--luxon-shell-rail-bottom))
    );
    max-height: min(
      var(--luxon-shell-llm-slot),
      calc(100vh - var(--luxon-shell-rail-top-llm) - var(--luxon-shell-rail-bottom))
    );
    min-height: 0;
    overflow: hidden;
  }
  .luxon-shell-root [data-shell-region="param"] > .param-box-panel,
  .luxon-shell-root [data-shell-region="llm"] > .llm-box {
    flex: 1 1 auto;
    min-height: 0;
    max-height: 100%;
    overflow: hidden;
  }
  .luxon-shell-root [data-shell-region="strip"] {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 5;
    min-height: var(--luxon-shell-strip-h);
    height: var(--luxon-shell-strip-h);
    background: rgba(20, 22, 28, 0.96);
    border-top: 1px solid #2c2f36;
    color: #e8eaed;
    padding: 0 0.75rem;
    font-size: var(--lux-fs-xs, 0.8rem);
    display: flex;
    flex-wrap: nowrap;
    align-items: center;
    gap: 0.6rem;
    overflow: hidden;
  }
  .luxon-shell-root [data-shell-region="strip"] > .decision-strip {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    overflow: hidden;
  }
  .luxon-shell-root [data-shell-region="strip"] .decision-strip-list {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
  }
  .luxon-shell-root [data-shell-region="strip"] .decision-strip-row {
    flex: 0 1 auto;
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
  }
  .luxon-shell-root [data-shell-region="strip"] .decision-strip-footer {
    flex: 0 0 auto;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .luxon-shell-root [data-shell-region="strip"] .decision-strip-key {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    position: relative;
  }
  .luxon-shell-root [data-shell-region="strip"] .decision-strip-key-btn {
    appearance: none;
    background: transparent;
    border: 1px solid var(--lux-border-subtle, #2c2f36);
    border-radius: var(--lux-r-pill, 999px);
    color: var(--lux-text-faint, #8a9099);
    font: inherit;
    font-size: var(--lux-fs-xs, 0.8rem);
    padding: 0 8px;
    line-height: 1.6;
    cursor: help;
    white-space: nowrap;
  }
  .luxon-shell-root [data-shell-region="strip"] .decision-strip-key-btn:focus-visible {
    outline: 2px solid var(--lux-focus, #4a90e2);
    outline-offset: 2px;
  }
  .luxon-shell-root [data-shell-region="strip"] .decision-strip-key-pop {
    display: none;
    position: absolute;
    bottom: calc(100% + 6px);
    left: 0;
    z-index: 130;
    background: var(--lux-surface-raised, #1f232b);
    border: 1px solid var(--lux-border, #3a3f48);
    border-radius: var(--lux-r-card, 6px);
    padding: 6px 8px;
    gap: 4px;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);
    white-space: nowrap;
  }
  .luxon-shell-root [data-shell-region="strip"] .decision-strip-key:hover .decision-strip-key-pop,
  .luxon-shell-root [data-shell-region="strip"] .decision-strip-key:focus-within .decision-strip-key-pop {
    display: inline-flex;
  }
  @media (max-width: 1279px) {
    .luxon-shell-root [data-shell-region="strip"] .decision-strip-key {
      display: none;
    }
  }
  .luxon-shell-root [data-shell-region="notif"] {
    position: absolute;
    top: var(--luxon-shell-rail-top-notif);
    right: var(--luxon-shell-gutter);
    width: var(--luxon-shell-rail-w);
    height: min(
      var(--luxon-shell-notif-slot),
      calc(100vh - var(--luxon-shell-rail-top-notif) - var(--luxon-shell-rail-bottom))
    );
    max-height: min(
      var(--luxon-shell-notif-slot),
      calc(100vh - var(--luxon-shell-rail-top-notif) - var(--luxon-shell-rail-bottom))
    );
    min-height: 0;
    overflow: auto;
    z-index: 6;
    pointer-events: none;
  }
  .luxon-shell-root [data-shell-region="notif"] > * {
    pointer-events: auto;
  }

  .luxon-shell-root [data-shell-region="timeline"] {
    position: absolute;
    top: var(--luxon-shell-header-h);
    left: 0;
    right: 0;
    height: var(--luxon-shell-timeline-h);
    background: rgba(15, 17, 22, 0.92);
    border-bottom: 1px solid #2c2f36;
    color: #8a8f9a;
    font-family: ui-monospace, monospace;
    font-size: var(--lux-fs-xs, 0.8rem);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 8px;
    overflow: hidden;
    white-space: nowrap;
    z-index: 5;
    pointer-events: auto;
    min-width: 0;
  }
  .orchestration-timeline-scroll {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    overflow: hidden;
    padding-right: calc(var(--luxon-shell-telemetry-reserve) + 4px);
  }
  .orchestration-timeline-pinned {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-left: auto;
    padding-left: 6px;
  }
  .orchestration-timeline-entry {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    opacity: 0.85;
  }
  .orchestration-timeline-ts {
    color: var(--lux-text-faint, #8a9099);
  }
  .orchestration-timeline-topic {
    color: #9aa0a6;
    font-weight: 600;
  }
  .orchestration-timeline-posture {
    font-weight: 700;
    color: #c9d1d9;
    background: rgba(40, 90, 140, 0.25);
    padding: 0 6px;
    border-radius: 2px;
    margin-right: 10px;
    flex-shrink: 0;
  }
  .orchestration-timeline-entry--warning {
    color: #ffe08a;
    background: rgba(201, 162, 39, 0.18);
    padding: 0 4px;
    border-radius: 2px;
  }
  .orchestration-timeline-entry--error {
    color: #ffb4b4;
    background: rgba(192, 80, 80, 0.22);
    padding: 0 4px;
    border-radius: 2px;
  }
  .orchestration-timeline-action {
    background: transparent;
    color: #9bd3ff;
    border: 1px solid #4a90e2;
    border-radius: 3px;
    font: inherit;
    font-size: var(--lux-fs-xs, 0.8rem);
    padding: 0 4px;
    cursor: pointer;
    margin-left: 2px;
  }
  .orchestration-timeline-action:hover {
    background: rgba(74, 144, 226, 0.18);
  }

  .luxon-shell-root [data-shell-region="telemetry"] {
    position: absolute;
    top: var(--luxon-shell-header-h);
    right: 8px;
    width: var(--luxon-shell-telemetry-reserve);
    max-width: var(--luxon-shell-telemetry-reserve);
    height: var(--luxon-shell-timeline-h);
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    padding: 0 0 0 6px;
    background: rgba(15, 17, 22, 0.96);
    border-left: 1px solid #2c2f36;
    border-bottom: 1px solid #2c2f36;
    border-radius: 0 0 0 4px;
    z-index: 6;
    pointer-events: none;
    overflow: hidden;
    box-sizing: border-box;
  }
  .luxon-shell-root [data-shell-region="telemetry"] > * {
    pointer-events: auto;
  }
  .luxon-shell-root [data-shell-region="telemetry"] .runtime-telemetry {
    max-width: 100%;
    overflow: hidden;
  }
  .luxon-shell-root [data-shell-region="scene"] {
    position: absolute;
    top: var(--luxon-shell-dock-top);
    right: calc(
      var(--luxon-shell-gutter) + var(--luxon-shell-rail-w) + var(--luxon-shell-panel-gap)
    );
    width: var(--luxon-shell-scene-w);
    max-height: min(
      var(--luxon-shell-body-h),
      calc(100vh - var(--luxon-shell-dock-top) - var(--luxon-shell-rail-bottom))
    );
    overflow: auto;
  }
  .luxon-shell-root [data-shell-region="drawer"] {
    position: absolute;
    top: 8px;
    right: 8px;
    z-index: 100;
    display: flex;
    align-items: center;
    gap: 0.4rem;
    pointer-events: auto;
    isolation: isolate;
  }
  .luxon-shell-panel {
    display: flex;
    flex-direction: column;
    gap: var(--luxon-shell-panel-stack-gap);
  }
  .luxon-shell-panel + .luxon-shell-panel {
    margin-top: var(--luxon-shell-panel-section-gap);
    padding-top: var(--luxon-shell-panel-section-gap);
    border-top: var(--luxon-shell-panel-divider);
  }
  .luxon-shell-panel-title {
    font-weight: 600;
    color: #f0f4f8;
    font-size: var(--lux-fs-xs, 0.8rem);
    margin: 0;
  }
  .luxon-shell-notif {
    background: rgba(20, 22, 28, 0.96);
    border: var(--luxon-shell-panel-border);
    border-radius: var(--luxon-shell-panel-radius);
    padding: 0.4rem 0.55rem;
    color: #e8eaed;
    font-size: var(--lux-fs-xs, 0.8rem);
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
    display: flex;
    gap: var(--luxon-shell-panel-stack-gap);
    align-items: flex-start;
  }
  .luxon-shell-notif[data-level="error"] { border-color: #5a2f2f; color: #ff9a9a; }
  .luxon-shell-notif[data-level="warning"] { border-color: #5a4524; color: #f6c177; }
  .luxon-shell-notif[data-level="info"] { border-color: #2c4a6b; color: #9bd3ff; }
  .luxon-shell-notif-msg {
    flex: 1 1 auto;
    word-break: break-word;
    line-height: 1.4;
  }
  .luxon-shell-notif-close {
    background: transparent;
    color: inherit;
    border: none;
    cursor: pointer;
    font-size: var(--lux-fs-sm, 0.875rem);
    line-height: 1;
    padding: 0;
    margin: 0;
    opacity: 0.7;
  }
  .luxon-shell-notif-close:hover { opacity: 1; }
  .luxon-shell-root [data-shell-region][tabindex="0"]:focus,
  .luxon-shell-root [data-shell-region][tabindex="0"]:focus-visible {
    outline: 2px solid #4a90e2;
    outline-offset: -2px;
  }
  @media (max-height: 820px) {
    .luxon-shell-root {
      --luxon-shell-strip-reserve: max(var(--luxon-shell-bottom-h), 68px);
      --luxon-shell-ingest-slot: calc(var(--luxon-shell-rail-inner) * 0.44);
      --luxon-shell-notif-slot: calc(var(--luxon-shell-rail-inner) * 0.21);
      --luxon-shell-llm-slot: calc(var(--luxon-shell-rail-inner) * 0.30);
    }
  }
  @media (max-height: 760px) {
    .luxon-shell-root {
      --luxon-shell-strip-reserve: max(var(--luxon-shell-bottom-h), 72px);
      --luxon-shell-ingest-slot: calc(var(--luxon-shell-rail-inner) * 0.42);
      --luxon-shell-notif-slot: calc(var(--luxon-shell-rail-inner) * 0.20);
      --luxon-shell-llm-slot: calc(var(--luxon-shell-rail-inner) * 0.28);
    }
  }
  @media (max-height: 680px) {
    .luxon-shell-root {
      --luxon-shell-strip-reserve: max(var(--luxon-shell-bottom-h), 76px);
      --luxon-shell-ingest-slot: calc(var(--luxon-shell-rail-inner) * 0.41);
      --luxon-shell-notif-slot: calc(var(--luxon-shell-rail-inner) * 0.19);
      --luxon-shell-llm-slot: calc(var(--luxon-shell-rail-inner) * 0.27);
    }
  }
  @media (max-height: 620px) {
    .luxon-shell-root {
      --luxon-shell-strip-reserve: max(var(--luxon-shell-bottom-h), 80px);
      --luxon-shell-ingest-slot: calc(var(--luxon-shell-rail-inner) * 0.40);
      --luxon-shell-notif-slot: calc(var(--luxon-shell-rail-inner) * 0.18);
      --luxon-shell-llm-slot: calc(var(--luxon-shell-rail-inner) * 0.26);
    }
  }
`;

const LEVELS = new Set(["info", "warning", "error"]);
const NOTIF_MAX = 8;

// Charter: app/docs/XBOX_WIRING_SPRINT.md §2 O — Tab cycles focus
// through these 5 docked region roots in order. `notif` and `drawer`
// are intentionally excluded (they float / launch and have their own
// activation paths).
const NAV_ORDER = Object.freeze(["param", "ingest", "llm", "strip", "header"]);

function _ensureStyles() {
  if (typeof document === "undefined") return;
  injectLuxonUiPolish();
  // Re-apply the remembered readability scale before first paint so the
  // chrome opens at the operator's chosen text size (no flash of default).
  applySavedTextScale();
  if (document.getElementById(STYLE_ID)) return;
  const styleEl = document.createElement("style");
  styleEl.id = STYLE_ID;
  styleEl.textContent = SHELL_CSS;
  document.head.appendChild(styleEl);
}

/**
 * Idempotent wrap of `window.fetch` so any 4xx/5xx response or
 * network rejection lands in the shell notification channel as a
 * single `{level, msg, meta:{url, status, request_id?}}` event.
 *
 * Charter: app/docs/XBOX_WIRING_SPRINT.md §2 O bullet "wrap fetch".
 * Guarded by `window.__luxonFetchWrapped` so a viewer remount cannot
 * double-wrap and produce duplicate notifications.
 */
function _fetchInputUrl(input) {
  if (typeof input === "string") return input;
  if (input && typeof input === "object" && typeof input.url === "string") return input.url;
  try { return String(input); } catch { return ""; }
}

function _installFetchWrap(notify) {
  if (typeof window === "undefined" || typeof window.fetch !== "function") return;
  if (window.__luxonFetchWrapped) return;
  const original = window.fetch.bind(window);
  window.__luxonFetchWrapped = true;
  window.fetch = async function luxonShellFetch(input, init) {
    let response;
    try {
      response = await original(input, init);
    } catch (err) {
      const url = _fetchInputUrl(input);
      const errMsg = err instanceof Error ? err.message : String(err);
      // Human-readable network/CORS message; technical detail stays in
      // meta so the notification center can still surface url/error on
      // expand.
      const t = toastForHttpError({ status: 0, url, error: errMsg, method: init?.method || input?.method });
      if (t.msg) {
        notify(t.level || "error", t.msg, { url, status: 0, error: errMsg });
      }
      throw err;
    }
    try {
      if (response && typeof response.status === "number" && response.status >= 400) {
        const url = (response.url && String(response.url)) || _fetchInputUrl(input);
        const statusText = String(response.statusText || "").trim();
        let requestId;
        try { requestId = response.headers?.get?.("X-Request-Id") || undefined; } catch { /* ignore */ }
        // Translate the raw status into plain language an operator can
        // act on (e.g. 403 -> "You don't have access … ask an admin").
        // The original status/url/request_id ride along in meta so the
        // debounce ledger + notification center keep working unchanged.
        const method = (init && init.method) || (input && input.method) || "GET";
        const t = toastForHttpError({ status: response.status, url, statusText, requestId, method });
        if (t.msg) notify(t.level || (response.status >= 500 ? "error" : "warning"), t.msg, {
          url, status: response.status,
          ...(requestId ? { request_id: requestId } : {}),
        });
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn("[luxon-shell] fetch notify hook threw", err);
    }
    return response;
  };
}

/** Window `error` + `unhandledrejection`. `__luxonErrorWrapped` lets C6 skip a second rejection listener. */
function _installErrorWrap(notify) {
  if (typeof window === "undefined") return;
  if (window.__luxonErrorWrapped) return;
  window.__luxonErrorWrapped = true;
  window.addEventListener("error", (ev) => {
    try {
      const msg = String((ev && (ev.message || (ev.error && ev.error.message))) || "uncaught error");
      if (isBenignResizeObserverNoise(msg)) return;
      notify("error", msg, { source: ev?.filename || "", line: ev?.lineno ?? null, col: ev?.colno ?? null });
    } catch { /* listener must not throw */ }
  });
  window.addEventListener("unhandledrejection", (ev) => {
    try {
      const reason = ev?.reason;
      const msg = reason instanceof Error ? (reason.message || String(reason)) : String(reason ?? "unhandled rejection");
      notify("error", `Unhandled rejection: ${msg}`, { source: "unhandledrejection" });
    } catch { /* listener must not throw */ }
  });
}

function _isInsideRegion(el, regions) {
  if (!el) return false;
  for (const id of NAV_ORDER) {
    const r = regions[id];
    if (r && r.contains(el) && r !== el) return true;
  }
  return false;
}

function _ensureRegion(rootEl, regionId) {
  let regionEl = rootEl.querySelector(
    `[data-shell-region="${regionId}"]`,
  );
  if (!regionEl) {
    regionEl = document.createElement("div");
    regionEl.dataset.shellRegion = regionId;
    rootEl.appendChild(regionEl);
  }
  return regionEl;
}

/**
 * Mount the docking shell into `container`. Returns an API surface that
 * composers use to dock/undock panels and push notifications.
 *
 * @param {object} opts
 * @param {object} opts.viewer    — the xeokit viewer instance (or null
 *                                  during early bootstrap). Passed
 *                                  through to every panel via `host.viewer`.
 * @param {HTMLElement} opts.container — root DOM element that hosts the
 *                                  shell regions. Usually `document.body`
 *                                  or a dedicated `<div id="luxon_shell">`.
 *
 * @returns {{
 *   dock: (regionId: string, panelSpec: {id: string, title?: string, mount?: (host) => any}) => any,
 *   unmount: (panelId: string) => boolean,
 *   notify: (level: string, msg: string, meta?: object) => void,
 *   regions: Record<string, HTMLElement>,
 *   host: object,
 * }}
 */
export function mountShell({ viewer, container } = {}) {
  if (typeof document === "undefined") {
    throw new Error("mountShell requires a DOM environment");
  }
  if (!container || !(container instanceof HTMLElement)) {
    throw new Error("mountShell: container must be an HTMLElement");
  }
  _ensureStyles();

  const rootEl = container.classList.contains("luxon-shell-root")
    ? container
    : (() => {
        let r = container.querySelector(":scope > .luxon-shell-root");
        if (!r) {
          r = document.createElement("div");
          r.className = "luxon-shell-root";
          container.appendChild(r);
        }
        return r;
      })();

  const regions = {};
  const panelIndex = new Map(); // panelId -> { regionId, panelEl, mountResult }
  for (const id of SHELL_REGIONS) {
    regions[id] = _ensureRegion(rootEl, id);
  }
  // Boxes A–G sprint: publish the long-form region names alongside
  // the canonical short ids so the Box A–G mount contracts
  // (`shell.regions.parameter`, `shell.regions.decisionStrip`,
  // `shell.regions.identity`, `shell.regions.notifications`) resolve
  // to the same DOM nodes the legacy `shell.dock("param" | ...)`
  // callers already use. Pure aliases — no extra DOM created.
  for (const [alias, canonical] of Object.entries(REGION_ALIASES)) {
    if (regions[canonical] && !regions[alias]) {
      regions[alias] = regions[canonical];
    }
  }

  // Make the 5 docked region roots reachable by Tab. We only add
  // `tabindex` when missing so a panel that already manages its own
  // focus on the region root stays in control.
  for (const navId of NAV_ORDER) {
    const el = regions[navId];
    if (el && !el.hasAttribute("tabindex")) {
      el.setAttribute("tabindex", "0");
      if (!el.hasAttribute("role")) el.setAttribute("role", "region");
      if (!el.hasAttribute("aria-label")) el.setAttribute("aria-label", navId);
    }
  }

  // Drawer handle is registered post-mount via `host.setDrawer(...)` so
  // the Esc key can open the legacy drawer without the shell having to
  // import drawer.js (which would create a cycle).
  let _drawerHandle = null;

  const notifListeners = new Set();
  const notifBuffer = [];

  function _renderNotifToHost(level, msg, meta) {
    const notifRegion = regions.notif;
    if (!notifRegion) return;
    const item = document.createElement("div");
    item.className = "luxon-shell-notif";
    item.dataset.level = level;
    const tag = document.createElement("span");
    tag.className = "luxon-shell-notif-cue";
    tag.textContent = level;
    const body = document.createElement("span");
    body.className = "luxon-shell-notif-msg";
    body.textContent = String(msg ?? "");
    const close = document.createElement("button");
    close.type = "button";
    close.className = "luxon-shell-notif-close";
    close.setAttribute("aria-label", "Dismiss notification");
    close.textContent = "×";
    close.addEventListener("click", () => item.remove());
    item.appendChild(tag);
    item.appendChild(body);
    item.appendChild(close);
    notifRegion.appendChild(item);
    while (notifRegion.children.length > NOTIF_MAX) {
      notifRegion.firstElementChild?.remove();
    }
    if (meta && meta.timeoutMs) {
      window.setTimeout(() => item.remove(), Number(meta.timeoutMs));
    }
  }

  function notify(level, msg, meta) {
    // Accept either positional args `notify("error", "msg", meta)` or an
    // event-shaped object `notify({level, message, meta})` (used by
    // scene_box and other newer call sites). Without this normalization,
    // object-form calls stringify to "[object Object]" and lose the
    // intended level, which would also break the DFMA lane warning bridge
    // added in the Resilience & Errors slice.
    if (level && typeof level === "object" && !Array.isArray(level)) {
      const obj = level;
      level = obj.level;
      msg = obj.msg ?? obj.message ?? msg;
      meta = obj.meta ?? meta;
    }
    const normLevel = LEVELS.has(level) ? level : "info";
    const event = {
      level: normLevel,
      msg: translateAnnouncement(String(msg ?? "")),
      meta: meta ? { ...meta } : null,
      at: Date.now(),
    };
    // S11-8 — suppression policy. Self-initiated and SSE-echo events
    // that the originating surface already reflects don't toast. The
    // policy module is pure; the shell injects the principal hash
    // through the meta when known.
    try {
      const principalHash = String(
        (event.meta && event.meta.principal_subject_hash) || "",
      );
      if (shouldSuppressNotification(event, { currentPrincipalHash: principalHash })) {
        return;
      }
    } catch {
      // policy must not crash notify(); fall through and toast normally.
    }
    // S11-8 — debounce fetch failures with the same (method, url,
    // status) triple to once per 60 s. Other error sources (window
    // errors, console.error, DFMA warnings) bypass the ledger.
    try {
      const fetchKey = extractFetchErrorKey(event.meta);
      if (fetchKey && shouldDebounceFetchError(fetchKey)) {
        return;
      }
    } catch {}
    notifBuffer.push(event);
    while (notifBuffer.length > 200) notifBuffer.shift();
    // If C6 has hooked the notif region, let it handle rendering; we
    // still draw a fallback toast so dropped events are observable
    // before the notification center mounts.
    if (notifListeners.size === 0) {
      _renderNotifToHost(normLevel, event.msg, event.meta);
    } else {
      for (const cb of notifListeners) {
        try {
          cb(event);
        } catch (err) {
          // surface listener crashes to the console so C6 bugs don't
          // silently swallow events
          // eslint-disable-next-line no-console
          console.warn("[luxon-shell] notify listener threw", err);
        }
      }
    }
  }

  /**
   * `ShellHost` — the object handed to every panel's `mount(host)` call.
   * Panels rely on this surface (not on direct DOM lookups) so composers
   * stay decoupled from the shell layout.
   */
  const host = {
    /** xeokit viewer handle (may be null during early bootstrap). */
    viewer,
    /** DOM root the shell rendered into (read-only). */
    rootEl,
    /** Per-region DOM nodes; panels should not reach into siblings. */
    regions: { ...regions },
    /** Push a notification (mirrors `shell.notify`). */
    notify,
    /** Subscribe to notification events (C6 wires its store here). */
    onNotify(cb) {
      if (typeof cb !== "function") return () => {};
      notifListeners.add(cb);
      return () => notifListeners.delete(cb);
    },
    /** Replay buffered notifications — useful for C6 cold-start. */
    replayNotifications() {
      return notifBuffer.slice();
    },
    /**
     * Register the drawer handle so the shell's `Esc` keybinding can
     * open it without creating an import cycle. Pass `null` to
     * unregister. Idempotent.
     */
    setDrawer(handle) {
      if (handle == null) {
        _drawerHandle = null;
        return;
      }
      if (typeof handle.open === "function") {
        _drawerHandle = handle;
      }
    },
  };

  _installFetchWrap(notify);
  _installErrorWrap(notify);

  // Keyboard nav — Tab/Shift+Tab cycle the 5 docked region roots;
  // Esc opens the drawer (when registered). `?` and any other panel
  // shortcuts remain owned by their respective panels.
  function _onKeyDown(e) {
    if (e.defaultPrevented) return;
    if (e.key === "Escape") {
      // Drawer owns Esc (close Menu / panel). Never open Menu here.
      return;
    }
    if (e.key !== "Tab") return;
    const active = document.activeElement;
    const activeRegionId = active?.dataset?.shellRegion || "";
    const isRegionRoot = NAV_ORDER.includes(activeRegionId);
    const isBodyOrRoot = !active || active === document.body || active === rootEl;
    // If focus is inside (not on) a region, let native Tab traverse
    // the controls. Only intercept when nothing useful is focused or
    // when one of the region roots is itself focused.
    if (!isRegionRoot && !isBodyOrRoot) return;
    if (_isInsideRegion(active, regions)) return;
    const len = NAV_ORDER.length;
    const curIdx = isRegionRoot ? NAV_ORDER.indexOf(activeRegionId) : -1;
    const dir = e.shiftKey ? -1 : 1;
    const startBase = curIdx >= 0 ? curIdx : (dir > 0 ? -1 : 0);
    for (let i = 1; i <= len; i += 1) {
      const idx = ((startBase + dir * i) % len + len) % len;
      const next = regions[NAV_ORDER[idx]];
      if (next && next.isConnected) {
        e.preventDefault();
        next.focus();
        return;
      }
    }
  }
  if (typeof document !== "undefined") {
    document.addEventListener("keydown", _onKeyDown);
  }

  function dock(regionId, panelSpec) {
    if (!Object.prototype.hasOwnProperty.call(regions, regionId)) {
      throw new Error(
        `dock: unknown region "${regionId}" (valid: ${SHELL_REGIONS.join(", ")})`,
      );
    }
    if (!panelSpec || typeof panelSpec !== "object") {
      throw new Error("dock: panelSpec must be an object");
    }
    const pid = String(panelSpec.id || "").trim();
    if (!pid) {
      throw new Error("dock: panelSpec.id is required");
    }
    if (panelIndex.has(pid)) {
      unmount(pid);
    }
    const regionEl = regions[regionId];
    const panelEl = document.createElement("section");
    panelEl.className = "luxon-shell-panel";
    panelEl.dataset.panelId = pid;
    panelEl.dataset.regionId = regionId;
    if (panelSpec.title) {
      panelEl.dataset.panelTitle = String(panelSpec.title);
      const titleEl = document.createElement("h4");
      titleEl.className = "luxon-shell-panel-title";
      titleEl.textContent = String(panelSpec.title);
      panelEl.appendChild(titleEl);
    }
    regionEl.appendChild(panelEl);

    let mountResult = null;
    if (typeof panelSpec.mount === "function") {
      try {
        mountResult = panelSpec.mount({
          ...host,
          container: panelEl,
          regionId,
          panelId: pid,
        });
      } catch (err) {
        panelEl.remove();
        notify(
          "error",
          `Panel "${pid}" failed to mount: ${err instanceof Error ? err.message : String(err)}`,
          { regionId, panelId: pid, error: err },
        );
        throw err;
      }
    }
    panelIndex.set(pid, { regionId, panelEl, mountResult, panelSpec });
    return mountResult;
  }

  function unmount(panelId) {
    const pid = String(panelId || "").trim();
    if (!pid) return false;
    const entry = panelIndex.get(pid);
    if (!entry) return false;
    try {
      const res = entry.mountResult;
      if (res && typeof res.unmount === "function") res.unmount();
      else if (res && typeof res.destroy === "function") res.destroy();
    } catch (err) {
      // unmount errors should not break the shell loop
      // eslint-disable-next-line no-console
      console.warn(`[luxon-shell] panel "${pid}" unmount threw`, err);
    }
    entry.panelEl.remove();
    panelIndex.delete(pid);
    return true;
  }

  return {
    dock,
    unmount,
    notify,
    regions: { ...regions },
    host,
  };
}
