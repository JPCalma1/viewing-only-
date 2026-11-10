/**
 * EVENT_FACTORY.md F2 — the active bid's ledger events, told to the viewer instead of polled.
 *
 * Opens GET /v1/runtime/bid-events?prefix= for the bid in context plus what panels watch (My work
 * watches its project, which hears every bid in it) — fetch streaming, because a browser EventSource
 * cannot send the bearer header — and republishes each frame on the bus as `bid:event`
 * ({ prefix, journeys, states }). Panels refresh their own reads on it; their timers stay as the
 * fallback. A 404 means this gateway has no events (no job database): the stream stays off quietly
 * and the timers keep working. A refused set (400/403) waits for the next change. A dropped stream
 * reopens with backoff; a bid change or a new watch reopens at once.
 * The previous stream's request is aborted on purpose (DevTools shows ERR_ABORTED on every bid
 * switch); the generation check keeps that aborted stream from retrying or publishing.
 *
 * The stream is the viewer's one clock: while it is not streaming (off, refused, down) it publishes a
 * `fallback` event per watched prefix every minute, and a reopened stream publishes `resync` once
 * (events in the gap were missed). Panels listen to `bid:event` alone and keep no timer of their own
 * (polling_timer_census.spec.js counts them down).
 */

import * as eventBus from "./event_bus.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { bidContext } from "./state/stores.js";
import { TOPICS } from "./event_topics.js";
import { eventForBid } from "./bid_event_match.js";
import { tr } from "./i18n.js";

function _paintStreamPaused(paused, onRetry) {
  const doc = typeof document !== "undefined" ? document : null;
  if (!doc || !doc.body) return;
  let el = doc.querySelector("[data-stream-paused]");
  if (!el) {
    if (!paused) return;
    el = doc.createElement("div");
    el.dataset.streamPaused = "";
    (doc.querySelector("[data-band-banner]") || doc.body).appendChild(el);
  }
  el.hidden = !paused;
  if (!paused) return;
  const t = new Date().toISOString().slice(11, 16);
  el.innerHTML = `<span>${tr("Live updates paused · as of")} ${t} · </span><button type="button" data-stream-retry>${tr("Retry now")}</button>`;
  const btn = el.querySelector("[data-stream-retry]");
  if (btn) btn.onclick = onRetry;
}

export { eventForBid };

export const BID_EVENT = TOPICS.BID_EVENT;
const RETRY_MS = [2000, 5000, 15000, 60000];
const MAX_PREFIXES = 4;
const FALLBACK_MS = 60_000;

/** Split a text buffer into complete SSE frames; the incomplete tail stays for the next chunk. */
export function splitFrames(buf) {
  const frames = [];
  let rest = String(buf || "");
  let at;
  while ((at = rest.indexOf("\n\n")) !== -1) {
    frames.push(rest.slice(0, at));
    rest = rest.slice(at + 2);
  }
  return { frames, rest };
}

/** The `{ event, data }` of one frame; comments and keep-alives give null. */
export function readFrame(frame) {
  let event = "message";
  const data = [];
  for (const line of String(frame || "").split("\n")) {
    if (line.startsWith(":")) continue;
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
  }
  if (!data.length) return null;
  try {
    return { event, data: JSON.parse(data.join("\n")) };
  } catch {
    return null;
  }
}

/**
 * One subscription that follows the bid in context. Injectable for tests.
 * @param {{ bus?: any, auth?: () => Promise<any>, fetchImpl?: typeof fetch, getPrefix?: () => string,
 *   onPrefixChange?: (fn: () => void) => () => void, wait?: (ms: number) => Promise<void> }} [deps]
 */
export function createBidEvents(deps = {}) {
  const bus = deps.bus || eventBus;
  const auth = deps.auth || resolveGatewayAuth;
  // The stream is long-lived: no deadline, but every open carries `signal: controller.signal` below.
  const fetchImpl = deps.fetchImpl || globalThis.fetch.bind(globalThis);
  const getPrefix = deps.getPrefix || (() => selectBidPrefix());
  const wait = deps.wait || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const every = deps.every || ((fn, ms) => {
    const t = setInterval(fn, ms);
    return () => clearInterval(t);
  });
  let controller = null;
  let openFor = "";
  let off = false;
  let stopped = false;
  let generation = 0;
  const watched = new Map();
  const statusListeners = new Map();
  let streamStatus = "connecting";

  const clean = (p) => String(p || "").trim().replace(/^\/+|\/+$/g, "");
  const validStreamPrefix = (p) => Boolean(p) && /^[a-z0-9][a-z0-9_\-./]{0,200}$/.test(p);
  function prefixes() {
    const ctx = clean(getPrefix());
    const all = [...watched.keys(), ctx].filter(validStreamPrefix);
    return [...new Set(all)].slice(-MAX_PREFIXES);
  }
  const heard = (list, prefix) => list.some((p) => prefix === p || String(prefix).startsWith(`${p}/`));
  function status(value, list = prefixes()) {
    streamStatus = value;
    _paintStreamPaused(value === "unavailable" && list.length > 0, () => { off = false; follow(); });
    for (const [prefix, callbacks] of statusListeners) {
      for (const fn of callbacks) fn(heard(list, prefix) ? value : "unavailable");
    }
  }
  const tell = (flag) => {
    for (const prefix of prefixes()) bus.publish(BID_EVENT, { prefix, journeys: [], states: [], [flag]: true });
  };
  let stopTicking = null;
  let streamedBefore = false;
  function ticking(on) {
    if (on && !stopTicking && !stopped) stopTicking = every(() => tell("fallback"), deps.fallbackMs || FALLBACK_MS);
    if (!on && stopTicking) { stopTicking(); stopTicking = null; }
  }

  async function streamOnce(list, mine) {
    const a = await auth();
    if (mine !== generation || stopped) return "ended";
    if (!a || !a.configured) return "unconfigured";
    controller = new AbortController();
    const query = list.map((p) => `prefix=${encodeURIComponent(p)}`).join("&");
    const url = `${String(a.gatewayUrl).replace(/\/+$/, "")}/v1/runtime/bid-events?${query}`;
    const r = await fetchImpl(url, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: a.authorization, Accept: "text/event-stream" },
      signal: controller.signal,
    });
    if (mine !== generation || stopped) return "ended";
    if (r.status === 404) return "off";
    if (r.status === 400 || r.status === 403) return "refused";
    if (!r.ok || !r.body) return "retry";
    ticking(false);
    status("live", list);
    if (streamedBefore) tell("resync");
    streamedBefore = true;
    const reader = r.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done || mine !== generation) return "ended";
      const split = splitFrames(buf + decoder.decode(value, { stream: true }));
      buf = split.rest;
      for (const frame of split.frames) {
        const got = readFrame(frame);
        if (!got || !got.data) continue;
        if (got.event === "resync") {
          const p = clean(got.data.prefix || got.data.scope);
          if (p && heard(list, p)) {
            bus.publish(BID_EVENT, {
              ...got.data,
              prefix: p,
              journeys: got.data.journeys || [],
              states: got.data.states || [],
              resync: true,
            });
          } else if (!p) {
            tell("resync");
          }
        } else if (got.event === "bid" && heard(list, got.data.prefix)) {
          bus.publish(BID_EVENT, got.data.overflow ? { ...got.data, resync: true } : got.data);
        }
      }
    }
  }

  async function follow() {
    const mine = ++generation;
    if (controller) {
      try { controller.abort(); } catch { /* the old stream is gone either way */ }
      controller = null;
    }
    const list = prefixes();
    openFor = list.join("|");
    status(off ? "unavailable" : "connecting", list);
    let attempt = 0;
    while (list.length && !off && !stopped && mine === generation) {
      let outcome;
      try {
        outcome = await streamOnce(list, mine);
      } catch {
        outcome = "retry";
      }
      if (mine !== generation || stopped) return;
      ticking(true);
      status("unavailable", list);
      if (outcome === "off") { off = true; return; }
      if (outcome === "unconfigured" || outcome === "refused") return;
      if (outcome === "ended") attempt = 0; // a stream that opened and closed (25 min cap) reopens soon
      await wait(RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)]);
      attempt += 1;
    }
  }

  const reopenIfChanged = () => {
    if (!stopped && prefixes().join("|") !== openFor) follow();
  };

  return {
    start() {
      const onChange = deps.onPrefixChange || ((fn) => bidContext.subscribe(fn));
      const unsub = onChange(reopenIfChanged);
      follow();
      return () => {
        stopped = true;
        ticking(false);
        generation += 1;
        if (typeof unsub === "function") unsub();
        if (controller) {
          try { controller.abort(); } catch { /* stopping */ }
        }
      };
    },
    /** Also hear this project or bid; returns the unwatch. */
    watch(prefix, onStatus) {
      const p = clean(prefix);
      if (!p) return () => {};
      if (typeof onStatus === "function") {
        if (!statusListeners.has(p)) statusListeners.set(p, new Set());
        statusListeners.get(p).add(onStatus);
        onStatus(off ? "unavailable" : streamStatus);
      }
      watched.set(p, (watched.get(p) || 0) + 1);
      reopenIfChanged();
      return () => {
        statusListeners.get(p)?.delete(onStatus);
        if (!statusListeners.get(p)?.size) statusListeners.delete(p);
        const n = (watched.get(p) || 1) - 1;
        if (n > 0) watched.set(p, n);
        else watched.delete(p);
        reopenIfChanged();
      };
    },
    get off() { return off; },
  };
}

let _events = null;
let _started = null;

/** Start the one viewer-wide subscription (idempotent). */
export function startBidEvents() {
  if (_started) return _started;
  if (typeof fetch !== "function" || typeof TextDecoder !== "function") return () => {};
  _events = createBidEvents();
  _started = _events.start();
  return _started;
}

/** Hear a project's (or bid's) events on the viewer-wide stream; returns the unwatch. */
export function watchBidEvents(prefix, onStatus) {
  startBidEvents();
  if (!_events) onStatus?.("unavailable");
  return _events ? _events.watch(prefix, onStatus) : () => {};
}

export default { BID_EVENT, createBidEvents, eventForBid, readFrame, splitFrames, startBidEvents, watchBidEvents };
