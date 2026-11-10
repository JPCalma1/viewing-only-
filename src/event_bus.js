// Luxon viewer cross-box event bus.
//
// Charter: app/docs/XBOX_WIRING_SPRINT.md §2 O.
//
// A tiny synchronous in-memory pub/sub so composers can react to each
// other without chasing custom DOM events. This is the *only* shared
// channel the wiring sprint relies on; if a composer wants more than
// fan-out, it should still call the gateway endpoint directly.
//
// Topics this sprint cares about:
//   * `params:saved`         — Box A → Box C (params version saved).
//   * `bid:context_changed`  — manifest → Boxes A–G (project/bid wired).
//   * `ingest:row_added`     — Box B → Box D (new ingest event landed).
//   * `decision:row_added`   — Box D → Box B (new decision recorded).
//   * `request:open_panel`   — Shell ↔ drawer / panels (open by id).
//
// Later families (additive; the bus itself is topic-agnostic):
//   * `coach:*`              — first-run coach steps / journey completion.
//   * `workspace:*`          — integration workspace: `session_open`,
//                              `connected`, `files_pulled`, `files_pushed`,
//                              `files_downloaded`, `revision_flagged`,
//                              `reuse_surfaced` (document-control depth).
//   * `autonomy:*`           — Runtime Autonomy: `proposed` (the engine
//                              surfaced a next-best action) and `accepted`
//                              (the operator acted on it). Lets the signal
//                              probe measure runtime-driven adoption.
//   * `reuse:*`              — Reuse galaxy: `explored` (operator clicked a
//                              manufacturable type to inspect its reuse class /
//                              merge candidates), so the reuse-landscape panel
//                              feeds the loop's signal layer.
//
// API:
//   * `publish(topic, payload)` — fan-out synchronously to every live
//     subscriber. Subscriber faults are caught + logged to console so
//     one broken handler can't break the rest.
//   * `subscribe(topic, fn)` — register a handler; returns an
//     unsubscribe function. Calling the unsubscribe handle a second
//     time is a no-op (idempotent).
//   * `clear()` — drop every subscription. Test hook; not used at
//     runtime.

const _subs = new Map(); // topic -> Set<fn>
const _preFanout = new Map(); // topic -> Set<fn> run before fan-out
let _errReporter = null;

function _reportError(topic, phase, err) {
  // eslint-disable-next-line no-console
  console.warn(`[luxon-event-bus] ${phase} for "${topic}" threw`, err);
  const item = {
    surface: `event_bus:${topic}`,
    reason: String(err?.message || err || "listener error"),
    topic,
    phase,
  };
  try {
    (_errReporter || globalThis.__luxonBusErrorReporter)?.(item);
  } catch {
    /* reporter is best-effort */
  }
}

function _run(set, t, payload, phase) {
  if (!set || set.size === 0) return;
  for (const fn of [...set]) {
    try {
      fn(payload, t);
    } catch (err) {
      _reportError(t, phase, err);
    }
  }
}

function _add(map, topic, fn) {
  const t = String(topic || "").trim();
  if (!t || typeof fn !== "function") return () => {};
  let set = map.get(t);
  if (!set) {
    set = new Set();
    map.set(t, set);
  }
  set.add(fn);
  let live = true;
  return function off() {
    if (!live) return;
    live = false;
    set.delete(fn);
    if (set.size === 0) map.delete(t);
  };
}

export function publish(topic, payload) {
  const t = String(topic || "").trim();
  if (!t) return;
  const pre = _preFanout.get(t);
  _run(pre, t, payload, "pre-fan-out");
  _run(_subs.get(t), t, payload, "subscriber");
}

export function subscribe(topic, fn) {
  return _add(_subs, topic, fn);
}

export function registerPreFanout(topic, fn) {
  return _add(_preFanout, topic, fn);
}

const T_SERVER = "server:event";
const T_BID = "bid:event";

export function onJourney(journey, fn) {
  const j = String(journey || "").trim();
  if (!j || typeof fn !== "function") return () => {};
  const match = (payload, topic) => {
    if (!payload || typeof payload !== "object") return;
    if (payload.journey === j || (Array.isArray(payload.journeys) && payload.journeys.includes(j))) {
      fn(payload, topic);
    }
  };
  const u1 = subscribe(T_SERVER, match);
  const u2 = subscribe(T_BID, match);
  return () => {
    u1();
    u2();
  };
}

export function setBusErrorReporter(fn) {
  _errReporter = typeof fn === "function" ? fn : null;
}

export function clear() {
  _subs.clear();
  _preFanout.clear();
}

export const eventBus = Object.freeze({
  publish,
  subscribe,
  clear,
  registerPreFanout,
  onJourney,
  setBusErrorReporter,
});

export default eventBus;
