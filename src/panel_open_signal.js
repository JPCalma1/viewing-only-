/**
 * Every drawer open is counted — PHASE_40_ONE_PATH.md §6 PR 2.1.
 *
 * `drawer_context_history` announces each open (Menu click, toggle, pathway, Back) on
 * `navigation:panel_changed`; this module turns it into the friction signal `panel:open:<id>`
 * (≤48 characters, the friction token rule) with the screen layout and who opened it. It posts
 * through the existing friction feed (`POST /v1/friction/events`) — no new endpoint — as aggregate
 * counts only: the actor is a kind (person · agent · tester), never an id, email or session.
 */
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { screenLayout } from "./friction_evidence.js";
import { resolveGatewayAuth } from "./gateway_settings.js";

const _FLUSH_MS = 60_000;
const _TOKEN = /^[a-z0-9_:\-.]{1,48}$/;
export const ACTOR_SESSION_KEY = "luxon.actor";

let _counts = new Map();
let _off = null;
let _flushTimer = null;

export function panelOpenSignal(panelId) {
  const signal = `panel:open:${String(panelId || "").trim().toLowerCase()}`;
  return panelId && _TOKEN.test(signal) ? signal : "";
}

export function frictionActor(win = typeof window !== "undefined" ? window : {}) {
  try {
    if (win.sessionStorage && win.sessionStorage.getItem(ACTOR_SESSION_KEY) === "tester") return "tester";
    if (win.navigator && win.navigator.webdriver === true) return "agent";
  } catch {
    /* storage blocked */
  }
  return "person";
}

function _note(signal, panelId, opts = {}) {
  if (!signal || !_TOKEN.test(signal)) return false;
  const key = `${signal}|${String(panelId || "").trim().toLowerCase()}|${opts.layout ?? screenLayout()}|${opts.actor ?? frictionActor()}`;
  _counts.set(key, (_counts.get(key) || 0) + 1);
  if (opts.arm !== false && !_flushTimer && typeof setTimeout === "function") {
    _flushTimer = setTimeout(() => {
      _flushTimer = null;
      void flushPanelOpens();
    }, 60_000);
  }
  return true;
}

export function notePanelOpen(panelId, opts = {}) {
  return _note(panelOpenSignal(panelId), panelId, opts);
}

export function drainPanelOpens() {
  if (!_counts.size) return null;
  const counts = [];
  for (const [key, count] of _counts) {
    const [signal, panel, layout, actor] = key.split("|");
    const entry = { signal, count, actor };
    if (panel) entry.panel = panel;
    if (layout) entry.layout = layout;
    counts.push(entry);
  }
  _counts = new Map();
  return { counts };
}

export async function flushPanelOpens(opts = {}) {
  const batch = drainPanelOpens();
  if (!batch) return false;
  try {
    const auth = await (opts.resolveAuth || resolveGatewayAuth)();
    if (!auth || !auth.configured || !auth.gatewayUrl) return false;
    const doFetch = opts.fetchImpl || fetchWithDeadline;
    await doFetch(`${String(auth.gatewayUrl).replace(/\/+$/, "")}/v1/friction/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(auth.authorization ? { Authorization: auth.authorization } : {}),
      },
      body: JSON.stringify(batch),
      keepalive: Boolean(opts.keepalive),
    });
    return true;
  } catch {
    return false;
  }
}

export function _resetPanelOpensForTests() {
  clearTimeout(_flushTimer);
  _flushTimer = null;
  _counts = new Map();
}

export function watchPanelOpens(subscribe = eventBus.subscribe) {
  if (_off) return _off;
  const offBus = subscribe(TOPICS.NAVIGATION_PANEL_CHANGED, (context) => {
    if (context && context.panelId) notePanelOpen(context.panelId);
    else if (context && context.refusedPanel) _note("nav:refused", context.refusedPanel);
    else if (context && context.deadEndPanel) _note("state:dead_end", context.deadEndPanel);
  });
  const onHide = () => void flushPanelOpens({ keepalive: true });
  try {
    window.addEventListener("pagehide", onHide);
  } catch {
    /* no window */
  }
  _off = () => {
    if (offBus) offBus();
    try {
      clearTimeout(_flushTimer);
      window.removeEventListener("pagehide", onHide);
    } catch {
      /* idempotent */
    }
    _flushTimer = null;
    _off = null;
    _counts = new Map();
  };
  return _off;
}

watchPanelOpens();
