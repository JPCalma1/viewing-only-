/**
 * Notification & Error Center (UI sprint Box F — lane C6).
 *
 * Durable in-memory log (last 200 events) for viewer fetch failures,
 * shell notify() calls, unhandled promise rejections, and console.error.
 * Fully client-side — no Spaces or gateway persistence.
 *
 * Contract: buildNotificationCenter() → { id, title, mount(host), pushEvent }.
 * ShellHost registers via host.onNotify during mount; optional host.onSignOut
 * or window "luxon:viewer-sign-out" clears the store.
 */

import { hostCurrentBid } from "./bid_prefix.js";
import { tr, translateAnnouncement } from "./i18n.js";
import { isBenignResizeObserverNoise } from "./notification_policy.js";
import { bidScopeOf, rowBelongsToBid } from "./bid_scope.js";
import { subscribe as busSubscribe } from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { setOpenBid } from "./state/open_bid.js";

/**
 * Pure: map a `step_preview:missing` payload to a Notification Center row.
 * Copy mirrors ONM's "Preview missing…" phrasing; the button is Versions.
 * @param {unknown} payload
 * @returns {{ level: string, message: string, meta: object }}
 */
export function previewMissingNotice(payload) {
  const gid = String(payload && payload.globalId ? payload.globalId : "").trim();
  return {
    level: "warning",
    message: tr(
      "Preview missing for this part — no glTF published yet. Open Versions to republish or request conversion.",
    ),
    meta: {
      source: "step_preview",
      globalId: gid,
      dfmaAction: {
        type: "open-panel",
        panel: "versions",
        label: "Open Versions",
      },
    },
  };
}

const PANEL_ID = "notification-center";
// Matches the employee operations manual §3 (Box F) exactly — "Notification
// Center" is the canonical, ticket-safe name operators are told to use.
const PANEL_TITLE = "Notification Center";
const MAX_EVENTS = 200;
const LEVELS = ["error", "warning", "info"];

/** @type {Set<() => void>} */
const renderListeners = new Set();

/** @type {{ id: string, at: number, level: string, message: string, meta: unknown }[]} */
let events = [];

/** @type {Set<string>} */
let activeFilters = new Set(LEVELS);
/** Open bid; rows raised by another bid are hidden (kept) until it is back. */
let activeBid = null;

let globalHooksInstalled = false;
let previewMissHooked = false;
/** @type {((level: string, msg: string, meta?: unknown) => void) | null} */
let globalPush = null;

function installPreviewMissingHook() {
  if (previewMissHooked) return;
  previewMissHooked = true;
  const push = (n) => (globalPush || pushEvent)(n.level, n.message, n.meta);
  try {
    // Push 2: My work publishes a ready notice ({ level, message, meta }) when work arrives.
    busSubscribe(TOPICS.WORK_ARRIVED, push);
    busSubscribe(TOPICS.STEP_PREVIEW_MISSING, (payload) => {
      try {
        push(previewMissingNotice(payload));
      } catch {
        /* notify is best-effort — never break the pick */
      }
    });
  } catch {
    /* subscribe is best-effort */
  }
}

function normalizeLevel(level) {
  const l = String(level || "info").toLowerCase();
  if (l === "err") return "error";
  if (LEVELS.includes(l)) return l;
  return "info";
}

function formatLocalTime(ts) {
  try {
    return new Date(ts).toLocaleString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    return "";
  }
}

function serializeMeta(meta) {
  if (meta == null) return "";
  try {
    return JSON.stringify(meta, null, 2);
  } catch {
    return String(meta);
  }
}

// Map a notification's `meta.dfmaAction` to a runnable action button. Returns
// null when the action is absent or unsupported (no button is rendered). Keeps
// the click side-effects in one place so new action types stay declarative.
//   • open-ea            → reveal the EA panel
//   • open-manufacturing → Platform Command (release-gate Track A)
//   • open-panel {panel} → reveal an arbitrary panel by id
//   • open-url {url}     → open a servable artifact (e.g. a reusable STEP)
//   • commit-generated-step {keyPrefix, componentIds?} → persist AE-F1 draft
export function dfmaActionRunner(action) {
  if (!action || typeof action !== "object") return null;
  const publish = (topic, payload) => {
    if (
      typeof window !== "undefined" &&
      window.eventBus &&
      typeof window.eventBus.publish === "function"
    ) {
      window.eventBus.publish(topic, payload);
    }
  };
  switch (action.type) {
    case "open-ea":
      return {
        defaultLabel: "Open governance",
        run: () =>
          publish("request:open_panel", { id: "ea", source: "notification_center" }),
      };
    case "open-manufacturing":
      return {
        defaultLabel: "Clear FFF WIP on Platform Command",
        run: () =>
          publish("request:open_panel", {
            id: "manufacturing",
            source: "notification_center",
          }),
      };
    case "open-panel": {
      const id = String(action.panel || action.id || "").trim();
      if (!id) return null;
      return {
        defaultLabel: "Open panel",
        run: () => {
          // Work on another bid (push 2): switch to that bid first, then open its panel. A switch away
          // from an open snapshot reloads onto that bid with this door (PHASE_40 §4 rule 2).
          if (action.ctx && setOpenBid(action.ctx, { panel: id }).reload) return;
          publish("request:open_panel", { id, source: "notification_center" });
        },
      };
    }
    case "open-url": {
      const url = String(action.url || "").trim();
      if (!url) return null;
      return {
        defaultLabel: "Open",
        run: () => {
          if (typeof window !== "undefined" && typeof window.open === "function") {
            window.open(url, "_blank", "noopener,noreferrer");
          }
        },
      };
    }
    case "commit-generated-step": {
      const keyPrefix = String(action.keyPrefix || action.key_prefix || "").trim();
      if (!keyPrefix) return null;
      const componentIds = Array.isArray(action.componentIds)
        ? action.componentIds.map((x) => String(x || "").trim()).filter(Boolean)
        : [];
      return {
        defaultLabel: String(action.label || "Generate STEP draft"),
        run: () =>
          publish("request:commit_generated_step", {
            keyPrefix,
            componentIds,
            materialIdsByComponent: action.materialIdsByComponent || {},
            source: "notification_center",
          }),
      };
    }
    default:
      return null;
  }
}

function formatConsoleArgs(args) {
  return args
    .map((a) => {
      if (a instanceof Error) return a.message || String(a);
      if (typeof a === "object") {
        try {
          return JSON.stringify(a);
        } catch {
          return String(a);
        }
      }
      return String(a);
    })
    .join(" ");
}

function rejectionMessage(reason) {
  if (reason instanceof Error) return reason.message || String(reason);
  if (reason && typeof reason === "object" && "message" in reason) {
    return String(reason.message);
  }
  return String(reason ?? "Unhandled promise rejection");
}

function rejectionMeta(reason) {
  const meta = { source: "unhandledrejection" };
  if (reason instanceof Error) {
    meta.name = reason.name;
    if (reason.stack) meta.stack = reason.stack;
  } else if (reason && typeof reason === "object") {
    try {
      meta.reason = JSON.parse(JSON.stringify(reason));
    } catch {
      meta.reason = String(reason);
    }
  } else {
    meta.reason = reason;
  }
  return meta;
}

function trimStore() {
  if (events.length > MAX_EVENTS) {
    events = events.slice(events.length - MAX_EVENTS);
  }
}

const noticeListeners = new Set();

export function hasActionableNotice() {
  // R7: the dot mirrors the calm list — an error, or a warning that has
  // a door. Doorless chatter sits under Diagnostics and never lights it.
  return events.some(
    (event) =>
      rowBelongsToBid(event, activeBid) &&
      (event.level === "error" || (event.level === "warning" && hasDoor(event))),
  );
}

export function onNoticesChanged(fn) {
  noticeListeners.add(fn);
  return () => noticeListeners.delete(fn);
}

function notifyNotices() {
  for (const fn of noticeListeners) {
    try {
      fn();
    } catch {
      /* a side panel must not break the log */
    }
  }
}

function notifyRenderers() {
  for (const fn of renderListeners) {
    try {
      fn();
    } catch {
      /* ignore panel render faults */
    }
  }
  notifyNotices();
}

/**
 * @param {string} level
 * @param {string} message
 * @param {unknown} [meta]
 */
function routePath(url) {
  const raw = String(url || "").trim();
  if (!raw) return "";
  try {
    return new URL(raw, "https://www.mdcc.online").pathname;
  } catch {
    return raw.split("?")[0];
  }
}

function serverHiccupKey(message, meta) {
  if (!/server hiccup/i.test(String(message || ""))) return "";
  const record = meta && typeof meta === "object" ? meta : {};
  const status = record.status != null && record.status !== "" ? String(record.status) : "";
  return `${routePath(record.url || record.path || "")}|${status}`;
}

// Phase 28 R7 — every repeated event folds into one row (×N), not only
// Server hiccups. The key is the level + message + its door signature +
// the bid it points at, so the same line from two different bids or two
// different fix actions never merges into each other.
function groupKeyFor(level, message, meta) {
  const record = meta && typeof meta === "object" ? meta : {};
  const action =
    record.dfmaAction && typeof record.dfmaAction === "object" ? record.dfmaAction : {};
  const ctx = action && typeof action.ctx === "object" ? action.ctx : {};
  const bid = String(
    ctx.bid || ctx.prefix || record.bid || record.prefix || record.globalId || "",
  ).trim();
  const door = String(action.type || "");
  const doorTarget = String(action.panel || action.url || action.keyPrefix || "");
  return `${level}|${message}|${door}|${doorTarget}|${bid}`;
}

// A notification "has a door" when its meta carries a fix action this
// center can actually run — the only warnings allowed on the calm list.
function hasDoor(ev) {
  const meta = ev && ev.meta && typeof ev.meta === "object" ? ev.meta : null;
  return dfmaActionRunner(meta && meta.dfmaAction) != null;
}

// R7 calm view: errors always show (they are failures, not chatter);
// warnings and info show only when they carry a door. Everything else
// stays in the raw log behind the Diagnostics toggle.
function isCenterRow(ev) {
  return ev.level === "error" || hasDoor(ev);
}

function pushEvent(level, message, meta = undefined) {
  const raw = String(message || "");
  if (isBenignResizeObserverNoise(raw)) return;
  const normalized = normalizeLevel(level);
  const msg = translateAnnouncement(raw.trim() || "(empty message)");
  if (isBenignResizeObserverNoise(msg)) return;
  const hiccupKey = serverHiccupKey(msg, meta) || serverHiccupKey(raw, meta);
  const groupKey = groupKeyFor(normalized, msg, meta);
  const idx = events.findIndex(
    (ev) => (hiccupKey && ev.hiccupKey === hiccupKey) || ev.groupKey === groupKey,
  );
  if (idx >= 0) {
    const prev = events[idx];
    prev.at = Date.now();
    prev.count = (Number(prev.count) || 1) + 1;
    prev.level = normalized;
    prev.message = msg;
    if (hiccupKey) prev.hiccupKey = hiccupKey;
    if (meta !== undefined) prev.meta = meta;
    events.splice(idx, 1);
    events.push(prev);
    trimStore();
    notifyRenderers();
    return;
  }
  events.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    at: Date.now(),
    level: normalized,
    message: msg,
    meta: meta === undefined ? null : meta,
    hiccupKey,
    groupKey,
    count: 1,
  });
  trimStore();
  notifyRenderers();
}

function clearStore() {
  events = [];
  notifyRenderers();
}

function installGlobalHooks(pushFn) {
  if (globalHooksInstalled) return;
  globalHooksInstalled = true;
  globalPush = pushFn;

  // G3 (Boxes A–G sprint, absorbed): the shell's `_installErrorWrap`
  // in `viewer_shell.js` already installs an `unhandledrejection`
  // listener and sets `window.__luxonErrorWrapped = true` before
  // attaching it. Skip our local listener whenever the shell has
  // wrapped first — its notify() output still flows back here via
  // `host.onNotify`, so unhandled rejections still land in the
  // notification center exactly once.
  if (!window.__luxonErrorWrapped) {
    window.addEventListener("unhandledrejection", (ev) => {
      const push = globalPush || pushEvent;
      push("error", rejectionMessage(ev.reason), rejectionMeta(ev.reason));
    });
  }

  window.addEventListener("luxon:viewer-sign-out", () => {
    clearStore();
  });

  if (!globalThis.__luxonNotifConsolePatched) {
    globalThis.__luxonNotifConsolePatched = true;
    const originalError = console.error.bind(console);
    console.error = (...args) => {
      originalError(...args);
      const push = globalPush || pushEvent;
      push("error", formatConsoleArgs(args), { source: "console.error" });
    };
  }
}

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

function injectStylesOnce() {
  if (document.getElementById("luxon-notif-center-styles")) return;
  const style = document.createElement("style");
  style.id = "luxon-notif-center-styles";
  style.textContent = `
    .notif-center { display: flex; flex-direction: column; gap: 0.5rem; font-size: var(--lux-fs-xs, 0.8rem); color: #e8eaed; min-height: 0; }
    .notif-center-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; }
    .notif-center-header h4 { margin: 0; font-size: var(--lux-fs-sm, 0.875rem); font-weight: 600; }
    .notif-clear-btn { background: #1f232b; color: #d2d6dc; border: 1px solid #3a3f48; border-radius: 5px; padding: 0.1rem 0.42rem; font-size: var(--lux-fs-xs, 0.8rem); font-weight: 600; font-family: inherit; line-height: 1.2; cursor: pointer; min-height: 1.35rem; }
    .notif-clear-btn:focus-visible { outline: 2px solid var(--lux-focus, #4a90e2); outline-offset: 2px; }
    .notif-clear-btn:hover { border-color: #4d6ea8; color: #f2f6ff; background: #282d36; }
    .notif-clear-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .notif-health-dot { width: 9px; height: 9px; border-radius: 999px; display: inline-block; margin-left: 6px; flex: 0 0 auto; background: var(--lux-idle-border, #3a3f48); }
    .notif-health-dot[data-tone="live"] { background: var(--lux-go, #5ec06d); }
    .notif-health-dot[data-tone="ok"] { background: var(--lux-move, #4a90e2); }
    .notif-health-dot[data-tone="stale"] { background: var(--lux-check, #c9a227); }
    .notif-health-dot[data-tone="mock"] { background: var(--lux-text-faint, #8a9099); }
    .notif-filters { display: flex; flex-wrap: wrap; gap: 0.35rem; }
    .notif-list { flex: 1; min-height: 120px; max-height: min(50vh, 420px); overflow: auto; border: 1px solid #333; border-radius: 4px; background: #14171c; }
    .notif-empty { padding: 0.5rem 0.42rem; color: #9aa0a6; font-style: italic; }
    .notif-row { border-bottom: 1px solid #2a2e36; padding: 0.28rem 0.42rem; }
    .notif-row:last-child { border-bottom: none; }
    .notif-row-main { display: flex; align-items: flex-start; gap: 0.35rem; flex-wrap: wrap; line-height: 1.3; }
    .notif-time { font-family: ui-monospace, monospace; font-size: var(--lux-fs-xs, 0.8rem); color: #9aa0a6; flex: 0 0 auto; }
    .notif-msg { flex: 1 1 12rem; min-width: 0; word-break: break-word; }
    .notif-meta-toggle { flex: 0 0 auto; background: transparent; border: 1px solid #555; color: #9bd3ff; border-radius: 3px; font-size: var(--lux-fs-xs, 0.8rem); padding: 0.05rem 0.35rem; cursor: pointer; }
    .notif-meta-toggle:hover { background: #2a2e36; }
    .notif-action-btn { flex: 0 0 auto; background: transparent; border: 1px solid var(--lux-move, #4a90e2); color: var(--lux-move-fg, #9bd3ff); border-radius: 3px; font-size: var(--lux-fs-xs, 0.8rem); padding: 0.06rem 0.4rem; cursor: pointer; font-weight: 600; line-height: 1.2; }
    .notif-action-btn:hover { background: rgba(74, 144, 226, 0.18); }
    .notif-action-btn:focus-visible { outline: 2px solid var(--lux-focus, #4a90e2); outline-offset: 2px; }
    .notif-row[data-category] .notif-msg { font-weight: 500; }
    .notif-meta { margin-top: 0.25rem; padding: 0.28rem 0.35rem; background: #0f1115; border-radius: 3px; font-family: ui-monospace, monospace; font-size: var(--lux-fs-xs, 0.8rem); white-space: pre-wrap; word-break: break-word; color: #c5c8cc; display: none; }
    .notif-meta.is-open { display: block; }
  `;
  document.head.appendChild(style);
}

/**
 * Dockable notification & error log for the Opus viewer shell.
 *
 * @returns {{
 *   id: string,
 *   title: string,
 *   mount: (host: object) => { dispose: () => void },
 *   pushEvent: (level: string, msg: string, meta?: unknown) => void,
 * }}
 */
/**
 * Boxes A–G sprint mount contract (charter §"Opus O"):
 *
 *   import { mountNotificationCenter } from "./notification_center.js";
 *   mountNotificationCenter(rootEl, { eventBus, host });
 *
 * Thin wrapper around `buildNotificationCenter(...)` — no behavioural
 * change. The underlying `mount(host)` already supports
 * `host.container` so we forward `rootEl` via that field and pipe
 * `host.onNotify` / `host.onSignOut` through.
 *
 * @param {HTMLElement} rootEl
 * @param {{ eventBus?: object, host?: { onNotify?: Function, onSignOut?: Function } }} [opts]
 * @returns {{ id: string, title: string, dispose: () => void, pushEvent: (level: string, msg: string, meta?: unknown) => void }}
 */
export function mountNotificationCenter(rootEl, opts = {}) {
  const host = opts.host || {};
  const spec = buildNotificationCenter();
  const handle = spec.mount({
    container: rootEl,
    onNotify:
      typeof host.onNotify === "function" ? host.onNotify.bind(host) : undefined,
    onSignOut:
      typeof host.onSignOut === "function"
        ? host.onSignOut.bind(host)
        : undefined,
  }) || { dispose: () => {} };
  return {
    id: spec.id,
    title: spec.title,
    dispose: handle.dispose,
    pushEvent: spec.pushEvent,
  };
}

/**
 * S12 c8 — system-health summary for the header dot (the surface promised by
 * the S11-6 telemetry-strip retirement: tier + staleness at a glance, mirror
 * of the DFMA badges' Tier/Stale chips). Pure — unit-tested directly.
 *
 * @param {object|null} state DFMA coordination state (or null)
 * @returns {{ tone: "live"|"ok"|"mock"|"stale", title: string }}
 */
export function deriveSystemHealth(state) {
  const rt = (state && typeof state === "object" && state.runtime) || {};
  if (rt.stale) {
    return {
      tone: "stale",
      title: translateAnnouncement(
        `System health: data is stale${rt.staleReason ? ` (${rt.staleReason})` : ""}`,
      ),
    };
  }
  if (rt.tier === "tier-2") {
    return {
      tone: "live",
      title: translateAnnouncement("System health: Tier-2 — connected to the live gateway"),
    };
  }
  if (rt.gatewayConfigured) {
    return {
      tone: "ok",
      title: translateAnnouncement("System health: Tier-1 — gateway configured, local data"),
    };
  }
  return {
    tone: "mock",
    title: translateAnnouncement(
      "System health: Tier-1 — gateway not configured; simulated data",
    ),
  };
}

export function buildNotificationCenter() {
  installGlobalHooks(pushEvent);
  installPreviewMissingHook();

  return {
    id: PANEL_ID,
    title: PANEL_TITLE,

    pushEvent(level, msg, meta) {
      pushEvent(level, msg, meta);
    },

    mount(host) {
      if (!host) return { dispose: () => {} };

      injectStylesOnce();

      const container =
        host instanceof HTMLElement
          ? host
          : host?.container instanceof HTMLElement
            ? host.container
            : host?.element instanceof HTMLElement
              ? host.element
              : typeof host?.getContainer === "function"
                ? host.getContainer()
                : null;

      if (!container) return { dispose: () => {} };

      const root = el("div", { cls: "notif-center" });
      root.id = "notification-center";
      const toggle = el("button", {
        cls: "notif-center-toggle",
        text: tr("Open Notification Center"),
        attrs: { type: "button", "data-notif-toggle": "1", "aria-expanded": "false" },
      });
      let forced = null;
      let bidIsOpen = false;
      const readBid = (value) => {
        if (!value || typeof value !== "object") return false;
        return Boolean(String(value.bid || value.prefix || value.keyPrefix || value.key_prefix || "").trim());
      };
      bidIsOpen = readBid(hostCurrentBid(host));
      activeBid = bidScopeOf(hostCurrentBid(host));
      const paintCollapse = () => {
        const open = hasActionableNotice() || forced === true || (forced == null && bidIsOpen);
        root.hidden = !open;
        toggle.hidden = open;
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
      };
      toggle.addEventListener("click", () => {
        forced = root.hidden ? true : !hasActionableNotice() ? false : true;
        paintCollapse();
      });
      const header = el("div", { cls: "notif-center-header" });
      header.appendChild(el("h4", { text: tr(PANEL_TITLE) }));
      // S12 c8 — the promised system-health dot (S11-6 telemetry retirement):
      // tier + staleness at a glance, kernel-driven; mirror of the DFMA
      // badges' Tier/Stale chips (inventory §1/§5).
      const healthDot = el("span", {
        cls: "notif-health-dot",
        attrs: { "data-system-health": "", role: "status" },
      });
      header.appendChild(healthDot);
      const clearBtn = el("button", {
        cls: "notif-clear-btn",
        text: tr("Clear all"),
        attrs: { type: "button" },
      });
      header.appendChild(clearBtn);
      // R7: the raw log (doorless warnings, info chatter) lives behind this
      // toggle; the default list is calm — errors + actionable items only.
      let diagOpen = false;
      const diagBtn = el("button", {
        cls: "notif-meta-toggle",
        text: tr("Diagnostics"),
        attrs: {
          type: "button",
          "data-notif-diagnostics": "",
          "data-hidden-count": "0",
          "aria-expanded": "false",
          title: tr("Show the raw notification log"),
        },
      });
      diagBtn.addEventListener("click", () => {
        diagOpen = !diagOpen;
        diagBtn.setAttribute("aria-expanded", diagOpen ? "true" : "false");
        renderList();
      });
      header.appendChild(diagBtn);
      root.appendChild(header);

      function renderHealth(state) {
        const h = deriveSystemHealth(state);
        healthDot.dataset.tone = h.tone;
        healthDot.title = h.title;
        healthDot.setAttribute("aria-label", h.title);
      }
      const _kernel = (typeof window !== "undefined" && window.dfmaKernel) || null;
      renderHealth(_kernel ? _kernel.getCurrent() : null);
      const healthUnsubs = [];
      if (_kernel && typeof _kernel.subscribe === "function") {
        healthUnsubs.push(_kernel.subscribe((state) => renderHealth(state)));
      }
      if (
        typeof window !== "undefined" &&
        window.eventBus &&
        typeof window.eventBus.subscribe === "function"
      ) {
        healthUnsubs.push(
          window.eventBus.subscribe("dfma:coordination_state_updated", (payload) => {
            renderHealth(payload?.state || payload);
          }),
        );
      }

      const filters = el("div", {
        cls: "notif-filters",
        attrs: { role: "group", "aria-label": tr("Filter by level") },
      });
      const chipByLevel = {};
      for (const level of LEVELS) {
        const chip = el("button", {
          cls: "luxon-pill is-on",
          text: tr(level),
          attrs: { type: "button", "data-level": level, "aria-pressed": "true" },
        });
        chip.addEventListener("click", () => {
          if (activeFilters.has(level)) {
            if (activeFilters.size === 1) return;
            activeFilters.delete(level);
            chip.classList.remove("is-on");
          } else {
            activeFilters.add(level);
            chip.classList.add("is-on");
          }
          chip.setAttribute("aria-pressed", activeFilters.has(level) ? "true" : "false");
          renderList();
        });
        chipByLevel[level] = chip;
        filters.appendChild(chip);
      }
      root.appendChild(filters);

      const listHost = el("div", { cls: "notif-list", attrs: { role: "log", "aria-live": "polite" } });
      root.appendChild(listHost);
      container.innerHTML = "";
      container.append(toggle, root);

      function renderList() {
        listHost.innerHTML = "";
        const levelMatched = events.filter((e) => activeFilters.has(e.level) && rowBelongsToBid(e, activeBid));
        const visible = diagOpen ? levelMatched : levelMatched.filter(isCenterRow);
        const hiddenCount = levelMatched.length - visible.length;
        diagBtn.setAttribute("data-hidden-count", String(hiddenCount));
        diagBtn.disabled = hiddenCount === 0 && !diagOpen;
        diagBtn.textContent =
          hiddenCount > 0
            ? `${tr("Diagnostics")} · ${hiddenCount}`
            : tr("Diagnostics");
        clearBtn.disabled = events.length === 0;

        if (!visible.length) {
          listHost.appendChild(
            el("div", {
              cls: "notif-empty",
              text: !events.length
                ? tr("No notifications yet.")
                : !events.some((e) => rowBelongsToBid(e, activeBid))
                  ? tr("Nothing for this bid yet. Notices for other bids come back when you open them.")
                  : hiddenCount > 0
                  ? tr("Quiet — nothing needs action. Diagnostics keeps the raw log.")
                  : tr("No events match the active filters."),
            }),
          );
          paintCollapse();
          return;
        }

        const ordered = [...visible].reverse();
        for (const ev of ordered) {
          const meta = ev.meta && typeof ev.meta === "object" ? ev.meta : null;
          const repeats = Number(ev.count) || 0;
          const rowAttrs = { "data-event-id": ev.id };
          if (repeats > 1) rowAttrs["data-repeat-count"] = String(repeats);
          if (meta?.category) rowAttrs["data-category"] = String(meta.category);
          const row = el("div", { cls: "notif-row", attrs: rowAttrs });
          const main = el("div", { cls: "notif-row-main" });
          main.appendChild(el("span", { cls: "notif-time", text: formatLocalTime(ev.at) }));
          const levelEl = el("span", {
            text: tr(ev.level),
            attrs: { "data-notif-level": ev.level },
          });
          levelEl.setAttribute("class", "luxon-pill");
          main.appendChild(levelEl);
          const shown = repeats > 1
            ? `${translateAnnouncement(ev.message)} ×${repeats}`
            : translateAnnouncement(ev.message);
          main.appendChild(el("span", { cls: "notif-msg", text: shown }));

          const dfmaAction = meta?.dfmaAction;
          const actionRun = dfmaActionRunner(dfmaAction);
          if (actionRun) {
            const actionBtn = el("button", {
              cls: "notif-action-btn",
              text: tr(String(dfmaAction.label || actionRun.defaultLabel)),
              attrs: { type: "button", "data-dfma-action": dfmaAction.type },
            });
            actionBtn.addEventListener("click", (e) => {
              e.preventDefault();
              actionRun.run();
            });
            main.appendChild(actionBtn);
          }

          const metaJson = serializeMeta(ev.meta);
          if (metaJson) {
            const toggle = el("button", {
              cls: "notif-meta-toggle",
              text: "meta",
              attrs: { type: "button", "aria-expanded": "false" },
            });
            const metaBlock = el("pre", { cls: "notif-meta" });
            metaBlock.textContent = metaJson;
            toggle.addEventListener("click", () => {
              const open = metaBlock.classList.toggle("is-open");
              toggle.setAttribute("aria-expanded", open ? "true" : "false");
              toggle.textContent = open ? "hide" : "meta";
            });
            main.appendChild(toggle);
            row.appendChild(main);
            row.appendChild(metaBlock);
          } else {
            row.appendChild(main);
          }
          listHost.appendChild(row);
        }
        paintCollapse();
      }

      let unsubBid = () => {};
      try {
        unsubBid = busSubscribe("bid:context_changed", (ctx) => {
          bidIsOpen = readBid(ctx);
          activeBid = bidScopeOf(ctx);
          renderList();
          notifyNotices();
        }) || (() => {});
      } catch {
        unsubBid = () => {};
      }

      const onRender = () => renderList();
      renderListeners.add(onRender);
      renderList();

      clearBtn.addEventListener("click", () => {
        clearStore();
      });

      let unregisterNotify = () => {};
      if (typeof host.onNotify === "function") {
        // The shell's notify() pipe emits a single event object
        // ({level, msg, meta, at}) to each listener, but a few panels (and
        // the legacy positional form) pass `(level, msg, meta)` directly.
        // Accept both so the new DFMA lane-warning/error bridge from
        // main.js — and every direct `_shell.host.notify("error", "msg",
        // meta)` call — actually lands in the Notification Center store
        // with the correct level and metadata (closes a pre-existing
        // signature mismatch that previously stringified every shell
        // notify into an "INFO (empty message)" row).
        unregisterNotify = host.onNotify((a, b, c) => {
          if (a && typeof a === "object" && !Array.isArray(a) && ("level" in a || "msg" in a || "message" in a)) {
            pushEvent(a.level, a.msg ?? a.message ?? "", a.meta);
          } else {
            pushEvent(a, b, c);
          }
        });
      }

      let unregisterSignOut = () => {};
      if (typeof host.onSignOut === "function") {
        unregisterSignOut = host.onSignOut(() => {
          clearStore();
        });
      }

      return {
        dispose() {
          renderListeners.delete(onRender);
          unregisterNotify();
          unregisterSignOut();
          try { unsubBid(); } catch { /* already gone */ }
          for (const u of healthUnsubs) {
            try {
              u && u();
            } catch {
              /* idempotent */
            }
          }
          container.innerHTML = "";
        },
      };
    },
  };
}
