import { fetchWithDeadline } from "./fetch_deadline.js";
import { resolveGatewayAuth } from "./gateway_settings.js";

const _FLUSH_MS = 60_000;
const _SUMMARY_TTL_MS = 300_000;
/* stuck:rail:bind stuck:rail:pull stuck:rail:process stuck:rail:open stuck:rail:decide stuck:rail:return */
const _RAIL = { bind: 1, pull: 1, process: 1, open: 1, decide: 1, return: 1 };

let _counts = new Map();
let _summary = null;
let _summaryAt = 0;
let _miss = "";
let _timer = null;
let _mounted = false;
let _lastRail = null;

/** The layout on screen (THREE_PANE_LAYOUT.md 5a C1): panes only from 1280px, where its rules apply; "" before a shell. */
export function screenLayout() {
  // A layout that cannot be read is left out; it never costs the count itself.
  try {
    const root = document.querySelector(".luxon-shell-root");
    if (!root) return "";
    if (root.dataset.spine !== "1") return "classic";
    // The same question the panes stylesheet asks (a zoomed 1279.6px window is spine).
    const wide = typeof matchMedia === "function" ? matchMedia("(min-width: 1280px)").matches : innerWidth >= 1280;
    const named = String(document.documentElement.dataset.layout || "");
    // Absent is the spine screen. A value other than panes is malformed and stays off the count.
    if (named && named !== "panes") return "";
    return named === "panes" && wide ? "panes" : "spine";
  } catch {
    return "";
  }
}

function _keyOf(signal, panel) {
  const s = String(signal || "").trim().toLowerCase();
  if (!s) return "";
  const p = String(panel || "").trim().toLowerCase();
  return `${s}|${p}|${screenLayout()}`;
}

export function noteFriction(signal, panel = "") {
  try {
    const key = _keyOf(signal, panel);
    if (!key) return;
    _counts.set(key, (_counts.get(key) || 0) + 1);
  } catch {
    /* side hook */
  }
}

function _onFrictionClick(ev) {
  try {
    const el = ev?.target?.closest?.("[data-tuesday-step],[data-luxon-help],[data-coach-exit]");
    if (!el) return;
    if (el.hasAttribute("data-luxon-help")) {
      const id = el.getAttribute("data-help-panel") || el.getAttribute("data-help-step");
      if (id) noteFriction("help:opened:" + id);
      return;
    }
    if (el.hasAttribute("data-coach-exit")) {
      noteFriction("coach:abandoned");
      return;
    }
    const s = String(el.getAttribute("data-tuesday-step") || "").toLowerCase();
    if (!_RAIL[s]) return;
    const k = String(el.getAttribute("data-state") || "");
    const t = Date.now();
    if (_lastRail && _lastRail.s === s && _lastRail.k === k && t - _lastRail.t < 3e4) {
      noteFriction("stuck:rail:" + s);
    }
    _lastRail = { s, k, t };
  } catch {
    /* side hook */
  }
}

function _drainBatch() {
  if (!_counts.size) return null;
  const counts = [];
  for (const [key, count] of _counts) {
    const [signal, panel, layout] = key.split("|");
    const entry = { signal, panel: panel || "", count };
    if (layout) entry.layout = layout;
    counts.push(entry);
  }
  _counts = new Map();
  return { counts };
}

export async function flushFriction(opts = {}) {
  const batch = _drainBatch();
  if (!batch) return false;
  try {
    const auth = await (opts.resolveAuth || resolveGatewayAuth)();
    if (!auth?.configured || !auth.gatewayUrl) return false;
    const doFetch = opts.fetchImpl || (typeof fetch !== "undefined" ? fetchWithDeadline : null);
    if (!doFetch) return false;
    const base = String(auth.gatewayUrl).replace(/\/+$/, "");
    await doFetch(`${base}/v1/friction/events`, {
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

export async function primeFrictionSummary(opts = {}) {
  const tick = typeof opts.now === "number" ? opts.now : Date.now();
  if (!opts.force && _summary && tick - _summaryAt < _SUMMARY_TTL_MS) return _summary;
  try {
    const auth = await (opts.resolveAuth || resolveGatewayAuth)();
    if (!auth?.configured || !auth.gatewayUrl) {
      _miss = "off";
      _summaryAt = tick;
      return _summary;
    }
    const doFetch = opts.fetchImpl || (typeof fetch !== "undefined" ? fetchWithDeadline : null);
    if (!doFetch) return _summary;
    const base = String(auth.gatewayUrl).replace(/\/+$/, "");
    const r = await doFetch(`${base}/v1/friction/summary`, {
      headers: auth.authorization ? { Authorization: auth.authorization } : {},
    });
    if (!r.ok) {
      const code = Number(r.status);
      _miss = code === 401 || code === 403 ? "auth" : "error";
      _summaryAt = tick;
      return _summary;
    }
    const body = await r.json();
    if (body && body.kind === "friction.summary.v1") {
      _summary = body;
      _summaryAt = tick;
      _miss = "";
    }
    return _summary;
  } catch {
    return _summary;
  }
}

export function lastFrictionSummary() {
  return _summary;
}

export function lastFrictionMiss() {
  return _miss;
}

export function mountFrictionCollector() {
  if (_mounted || typeof window === "undefined") return;
  _mounted = true;
  try {
    document.addEventListener("click", _onFrictionClick, true);
    _timer = window.setInterval(() => void flushFriction(), _FLUSH_MS);
    window.addEventListener("pagehide", () => void flushFriction({ keepalive: true }));
    void primeFrictionSummary();
  } catch {
    /* nicety */
  }
}

export function _resetFrictionForTests() {
  _counts = new Map();
  _summary = null;
  _summaryAt = 0;
  _miss = "";
  _mounted = false;
  _lastRail = null;
  try {
    document.removeEventListener("click", _onFrictionClick, true);
  } catch {
    /* idempotent */
  }
  if (_timer && typeof clearInterval === "function") {
    try {
      clearInterval(_timer);
    } catch {
      /* idempotent */
    }
  }
  _timer = null;
}
