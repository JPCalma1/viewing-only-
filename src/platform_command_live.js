/**
 * Platform Command live refresh — poll while open + honest climb deltas.
 *
 * Never invents scores. Celebrates only improvements between snapshots
 * (problems cleared, SOS climb pass↑). GPU continuous runtime stays out of scope.
 */

import { tr } from "./i18n.js";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { startBidEventsLater } from "./bid_event_match.js";
import { pathwayButton } from "./pathway_button.js";

export const PLATFORM_COMMAND_DEBOUNCE_MS = 600;
export const PLATFORM_COMMAND_PULSE_MS = 8_000;
export const PLATFORM_COMMAND_AGE_TICK_MS = 3_000;

/**
 * @param {object|null|undefined} prev
 * @param {object|null|undefined} next
 * @returns {{
 *   problemsCleared: number,
 *   problemsOpened: number,
 *   climbPassDelta: number,
 *   climbLineChanged: boolean,
 *   improved: boolean,
 *   prevClimbLine: string,
 *   nextClimbLine: string,
 *   pathwayId: string,
 * }}
 */
export function diffCommandSnapshots(prev, next) {
  const p = prev && typeof prev === "object" ? prev : {};
  const n = next && typeof next === "object" ? next : {};
  const prevOpen = Number(p.openCount);
  const nextOpen = Number(n.openCount);
  const prevPass = Number(p.climbPass);
  const nextPass = Number(n.climbPass);
  const prevLine = String(p.climbLine || "").trim();
  const nextLine = String(n.climbLine || "").trim();

  const problemsCleared =
    Number.isFinite(prevOpen) && Number.isFinite(nextOpen) && nextOpen < prevOpen
      ? prevOpen - nextOpen
      : 0;
  const problemsOpened =
    Number.isFinite(prevOpen) && Number.isFinite(nextOpen) && nextOpen > prevOpen
      ? nextOpen - prevOpen
      : 0;
  const climbPassDelta =
    Number.isFinite(prevPass) && Number.isFinite(nextPass) && nextPass > prevPass
      ? nextPass - prevPass
      : 0;
  const climbLineChanged = Boolean(prevLine && nextLine && prevLine !== nextLine);
  const improved = problemsCleared > 0 || climbPassDelta > 0;

  return {
    problemsCleared,
    problemsOpened,
    climbPassDelta,
    climbLineChanged,
    improved,
    prevClimbLine: prevLine,
    nextClimbLine: nextLine,
    pathwayId: String(n.climbPathwayId || p.climbPathwayId || "loop_monitor").trim() ||
      "loop_monitor",
  };
}

/**
 * Human status age (matches Loop Monitor tone).
 * @param {number} lastRefreshAt ms epoch
 * @param {number} [now]
 */
export function formatUpdatedAge(lastRefreshAt, now = Date.now()) {
  if (!lastRefreshAt) return "";
  const ageSec = Math.max(0, Math.round((now - lastRefreshAt) / 1000));
  if (ageSec < 5) return tr("Updated just now");
  return tr("Updated {n}s ago").replace("{n}", String(ageSec));
}

/**
 * Build pulse message from a positive delta. Empty when nothing improved.
 * @param {ReturnType<typeof diffCommandSnapshots>} delta
 */
export function formatClimbPulseMessage(delta) {
  if (!delta?.improved) return "";
  const bits = [];
  if (delta.problemsCleared > 0) {
    bits.push(
      tr("Cleared {n} problem(s)")
        .replace("{n}", String(delta.problemsCleared)),
    );
  }
  if (delta.climbPassDelta > 0 && delta.prevClimbLine && delta.nextClimbLine) {
    bits.push(`${delta.prevClimbLine} → ${delta.nextClimbLine}`);
  } else if (delta.climbPassDelta > 0 && delta.nextClimbLine) {
    bits.push(delta.nextClimbLine);
  }
  return bits.join(" · ");
}

/**
 * @param {HTMLElement|null} host
 * @param {ReturnType<typeof diffCommandSnapshots>} delta
 * @param {{ document?: Document }} [opts]
 */
export function renderClimbPulse(host, delta, opts = {}) {
  if (!host) return;
  host.replaceChildren();
  const msg = formatClimbPulseMessage(delta);
  if (!msg) {
    host.hidden = true;
    return;
  }
  host.hidden = false;
  host.dataset.role = "platform-command-climb-pulse";
  const reduceMotion =
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  host.style.cssText =
    "margin:0 0 8px;padding:8px 10px;border-radius:6px;" +
    "border:1px solid var(--lux-go,#5ec06d);" +
    "background:rgba(94,192,109,0.12);color:var(--lux-text,#e5e7eb);" +
    "font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;line-height:1.35;" +
    (reduceMotion ? "" : "animation: none;");

  const row = host.ownerDocument.createElement("div");
  row.textContent = msg;
  host.appendChild(row);
  // R6 calm: the pulse announces the delta — its door links to it; the panel's
  // pathway row keeps the one filled button.
  host.appendChild(
    pathwayButton(tr("Do this →"), { id: delta.pathwayId || "loop_monitor" }, {
      document: opts.document || host.ownerDocument,
    }),
  );
}

/**
 * @param {{
 *   isVisible: () => boolean,
 *   refresh: () => void|Promise<void>,
 *   getSnapshot?: () => object|null,
 *   onDelta?: (delta: ReturnType<typeof diffCommandSnapshots>, next: object) => void,
 *   pollMs?: number,
 *   debounceMs?: number,
 *   ageTickMs?: number,
 *   onAgeTick?: (label: string) => void,
 *   win?: Window,
 * }} opts
 */
export function createPlatformCommandLive(opts) {
  const win = opts.win || (typeof window !== "undefined" ? window : null);
  const bus = opts.bus || eventBus;
  const startStream = opts.startStream || startBidEventsLater;
  const debounceMs =
    Number(opts.debounceMs) > 0 ? Number(opts.debounceMs) : PLATFORM_COMMAND_DEBOUNCE_MS;
  const ageTickMs =
    Number(opts.ageTickMs) > 0 ? Number(opts.ageTickMs) : PLATFORM_COMMAND_AGE_TICK_MS;

  let ageTimer = null;
  let debounceTimer = null;
  let unsubEvent = null;
  let running = false;
  let lastRefreshAt = 0;
  /** @type {object|null} */
  let lastSnapshot = null;
  let refreshInFlight = false;
  /** A refresh asked for while one runs — run once after it, never dropped. */
  let refreshAgain = false;

  function _docHidden() {
    try {
      return Boolean(win?.document?.hidden);
    } catch {
      return false;
    }
  }

  function _visible() {
    try {
      return Boolean(opts.isVisible?.()) && !_docHidden();
    } catch {
      return false;
    }
  }

  function _paintAge() {
    if (!lastRefreshAt || typeof opts.onAgeTick !== "function") return;
    try {
      opts.onAgeTick(formatUpdatedAge(lastRefreshAt));
    } catch {
      /* best-effort */
    }
  }

  async function _runRefresh() {
    if (!_visible()) return;
    if (refreshInFlight) {
      refreshAgain = true;
      return;
    }
    refreshInFlight = true;
    refreshAgain = false;
    try {
      await opts.refresh?.();
      lastRefreshAt = Date.now();
      _paintAge();
      if (typeof opts.getSnapshot === "function") {
        const next = opts.getSnapshot() || null;
        if (lastSnapshot && next) {
          const delta = diffCommandSnapshots(lastSnapshot, next);
          if (delta.improved && typeof opts.onDelta === "function") {
            try {
              opts.onDelta(delta, next);
            } catch {
              /* best-effort */
            }
          }
        }
        if (next) lastSnapshot = next;
      }
    } finally {
      refreshInFlight = false;
      if (refreshAgain && running) {
        refreshAgain = false;
        void _runRefresh();
      }
    }
  }

  function requestRefresh() {
    if (!running || !_visible()) return;
    if (debounceTimer != null && typeof clearTimeout === "function") {
      clearTimeout(debounceTimer);
    }
    if (typeof setTimeout !== "function") {
      void _runRefresh();
      return;
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void _runRefresh();
    }, debounceMs);
  }

  function _startAge() {
    _stopAge();
    if (typeof setInterval !== "function") return;
    ageTimer = setInterval(() => _paintAge(), ageTickMs);
  }

  function _stopAge() {
    if (ageTimer != null && typeof clearInterval === "function") {
      clearInterval(ageTimer);
      ageTimer = null;
    }
  }

  function _onVisibility() {
    if (!running) return;
    if (_visible()) {
      requestRefresh();
    }
  }

  function start() {
    if (running) return;
    running = true;
    try {
      startStream?.();
    } catch {
      /* stream start is best-effort */
    }
    unsubEvent =
      typeof bus?.subscribe === "function"
        ? bus.subscribe(TOPICS.BID_EVENT, () => {
            requestRefresh();
          })
        : null;
    _startAge();
    try {
      win?.document?.addEventListener?.("visibilitychange", _onVisibility);
    } catch {
      /* ignore */
    }
    requestRefresh();
  }

  function stop() {
    running = false;
    refreshAgain = false;
    try {
      unsubEvent?.();
    } catch {
      /* ignore */
    }
    unsubEvent = null;
    _stopAge();
    if (debounceTimer != null && typeof clearTimeout === "function") {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    try {
      win?.document?.removeEventListener?.("visibilitychange", _onVisibility);
    } catch {
      /* ignore */
    }
  }

  function noteSnapshot(snapshot) {
    if (snapshot && typeof snapshot === "object") lastSnapshot = snapshot;
  }

  function getLastRefreshAt() {
    return lastRefreshAt;
  }

  function markRefreshed() {
    lastRefreshAt = Date.now();
    _paintAge();
  }

  return {
    start,
    stop,
    requestRefresh,
    noteSnapshot,
    getLastRefreshAt,
    markRefreshed,
    isRunning: () => running,
  };
}
