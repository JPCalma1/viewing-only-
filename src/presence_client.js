/**
 * Presence client — real heartbeats while a project is open.
 *
 * POST /v1/presence/heartbeat every ~30s; its response is the peer list.
 * Stops while the tab is hidden, when no project is open, or on dispose.
 * Never invents online users.
 */

import { activeStage, bidContext } from "./state/stores.js";

async function _gw(path, init) {
  // On the call, so the entry graph does not take the gateway client.
  const { gatewayFetch } = await import("./gateway/client.js");
  return gatewayFetch(path, init);
}

const HEARTBEAT_MS = 30_000;
const _listeners = new Set();
const _onlineByProject = new Map();

function _publish(project, online) {
  const p = String(project || "").trim();
  if (!p) return;
  const rows = Array.isArray(online) ? online : [];
  _onlineByProject.set(p, rows);
  for (const listener of _listeners) {
    try {
      listener(p, rows);
    } catch {
      /* one consumer must not break presence */
    }
  }
}

/** Subscribe to authoritative presence updates already flowing through this tab. */
export function subscribePresence(project, onOnline) {
  const p = String(project || "").trim();
  if (!p || typeof onOnline !== "function") return () => {};
  const listener = (changed, rows) => {
    if (changed === p) onOnline(rows);
  };
  _listeners.add(listener);
  if (_onlineByProject.has(p)) onOnline(_onlineByProject.get(p));
  return () => _listeners.delete(listener);
}

function _projectFromCtx(ctx) {
  if (!ctx || typeof ctx !== "object") return "";
  return String(ctx.project || "").trim();
}

function _bidFromCtx(ctx) {
  if (!ctx || typeof ctx !== "object") return "";
  return String(ctx.bid || "").trim();
}

/**
 * @param {object} [opts]
 * @param {(online: object[]) => void} [opts.onOnline]
 * @param {() => string} [opts.getStage]
 * @returns {{ dispose: () => void, refresh: () => Promise<object[]> }}
 */
export function startPresenceSession(opts = {}) {
  let disposed = false;
  let timer = null;
  let lastOnline = [];
  let inFlight = null;
  let lastProject = "";

  const emit = (online) => {
    lastOnline = Array.isArray(online) ? online : [];
    if (typeof opts.onOnline === "function") opts.onOnline(lastOnline);
  };

  const getStage = () => {
    if (typeof opts.getStage === "function") return String(opts.getStage() || "");
    try {
      return String(activeStage.get() || "");
    } catch {
      return "";
    }
  };

  async function _heartbeat() {
    if (disposed) return [];
    const ctx = bidContext.get();
    const project = _projectFromCtx(ctx);
    lastProject = project;
    if (!project) {
      emit([]);
      return [];
    }
    try {
      const r = await _gw("/v1/presence/heartbeat", {
        method: "POST",
        body: JSON.stringify({
          project,
          bid: _bidFromCtx(ctx),
          stage: getStage(),
        }),
      });
      if (!r.ok) {
        emit([]);
        return [];
      }
      const body = await r.json();
      const online = Array.isArray(body?.online) ? body.online : [];
      emit(online);
      _publish(project, online);
      return online;
    } catch {
      emit([]);
      return [];
    }
  }

  async function heartbeat() {
    if (inFlight) return inFlight;
    inFlight = _heartbeat().finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  async function refresh() {
    if (disposed) return lastOnline;
    const project = _projectFromCtx(bidContext.get());
    if (!project) {
      emit([]);
      return [];
    }
    try {
      const r = await _gw(`/v1/presence?project=${encodeURIComponent(project)}`);
      if (!r.ok) return lastOnline;
      const body = await r.json();
      const online = Array.isArray(body?.online) ? body.online : [];
      emit(online);
      _publish(project, online);
      return online;
    } catch {
      return lastOnline;
    }
  }

  const tick = () => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    void heartbeat();
  };

  const unsubBid = bidContext.subscribe(() => {
    if (disposed) return;
    const project = _projectFromCtx(bidContext.get());
    if (project !== lastProject) void heartbeat();
  });

  tick();
  timer = setInterval(tick, HEARTBEAT_MS);
  const onVisibility = () => {
    if (document.visibilityState === "visible") void heartbeat();
  };
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibility);
  }

  return {
    refresh,
    dispose() {
      disposed = true;
      if (timer) clearInterval(timer);
      timer = null;
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
      try {
        unsubBid();
      } catch {
        /* idempotent */
      }
      emit([]);
    },
  };
}

/** Pure: fetch online list for a project (Live board). Never throws. */
export async function fetchPresence(project) {
  const p = String(project || "").trim();
  if (!p) return [];
  try {
    const r = await _gw(`/v1/presence?project=${encodeURIComponent(p)}`);
    if (!r.ok) return [];
    const body = await r.json();
    const online = Array.isArray(body?.online) ? body.online : [];
    _publish(p, online);
    return online;
  } catch {
    return [];
  }
}

/**
 * Write a heartbeat and return the authoritative online list.
 * Live board should call this while open — GET-only left the board empty
 * when no other session had heartbeated ("sometimes works").
 * Never throws.
 * @param {string} project
 * @param {{ bid?: string, stage?: string }} [opts]
 */
export async function heartbeatPresence(project, opts = {}) {
  const p = String(project || "").trim();
  if (!p) return [];
  try {
    const r = await _gw("/v1/presence/heartbeat", {
      method: "POST",
      body: JSON.stringify({
        project: p,
        bid: String(opts.bid || "").trim(),
        stage: String(opts.stage || "").trim(),
      }),
    });
    if (!r.ok) return fetchPresence(p);
    const body = await r.json();
    const online = Array.isArray(body?.online) ? body.online : [];
    _publish(p, online);
    return online;
  } catch {
    return fetchPresence(p);
  }
}
