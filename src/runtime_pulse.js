/**
 * runtime_pulse.js — the in-session "live resettle" pass (CER-2 tail).
 *
 * WHY THIS EXISTS
 * ---------------
 * The runtime objective and the published artifacts only move on a *publish*.
 * Between publishes an operator can edit STEP parameters, ingest a drawing, or
 * accept a proposal — real work the surfaces used to ignore until the next
 * publish, which made the platform feel batch/dead rather than alive.
 *
 * This module closes that gap WITHOUT inventing numbers (the deterministic
 * backbone stays the single source of truth, XBOX doctrine §2):
 *
 *   1. It listens to the canonical in-session edit pulses already on the bus
 *      (`params:saved`, `ingest:row_added`, `decision:row_added`).
 *   2. On any of them it flips a shared `pulseState` atom to `pending` *at
 *      once* — so every bound tooltip can say "re-scoring after your edit…"
 *      the instant you act.
 *   3. After a short debounce it calls an injected `recompute(reason)` (in the
 *      app: the gateway's `POST /v1/runtime-objective/recompute`, which
 *      re-broadcasts the authoritative objective + a client re-fetch). When it
 *      settles, `pulseState` flips to a timestamped `live` state that the
 *      tooltips count up from.
 *   4. A `bid:context_changed` resets everything (a new bid is a clean slate).
 *
 * Doctrine:
 *   • FAIL-OPEN. A throwing `recompute` never breaks the pulse; it just settles.
 *   • ADVISORY. It re-scores/re-broadcasts; it never writes a run or a release.
 *   • NO NEW BUS TOPICS. It only *subscribes* to topics already registered in
 *     `event_topics.js`, so the bus stays governed.
 *   • INJECTABLE (`subscribe`, `recompute`, timers, clock) so it unit-tests
 *     without a bus or a network.
 */
import { atom } from "nanostores";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";

/**
 * Live freshness of the runtime surface.
 * @typedef {Object} PulseState
 * @property {boolean} pending      A recompute is in flight (just edited).
 * @property {string}  reason       Why ("parameters" | "files" | "decision").
 * @property {number|null} changedAt  ms epoch of the last edit, or null.
 * @property {number|null} recomputedAt ms epoch of the last settle, or null.
 */

/** @type {import('nanostores').WritableAtom<PulseState>} */
export const pulseState = atom(
  /** @type {PulseState} */ ({
    pending: false,
    reason: "",
    changedAt: null,
    recomputedAt: null,
  }),
);

/** Reset the shared pulse to its idle baseline (bid switch / test teardown). */
export function resetPulseState() {
  pulseState.set({ pending: false, reason: "", changedAt: null, recomputedAt: null });
}

/** Map an edit topic to a stable, human reason token (drives the tooltip copy). */
const REASON_BY_TOPIC = Object.freeze({
  [TOPICS.PARAMS_SAVED]: "parameters",
  [TOPICS.INGEST_ROW_ADDED]: "files",
  [TOPICS.DECISION_ROW_ADDED]: "decision",
});

/**
 * Compact relative-age token for "updated Ns ago" tooltips. Pure + i18n-free
 * (callers add words via `tr`); numbers/units read the same in any locale.
 * @param {number|null|undefined} ms  epoch the event happened at
 * @param {number} [now]              epoch now (injectable for tests)
 * @returns {string} "" | "now" | "12s" | "3m" | "2h"
 */
export function relAge(ms, now = Date.now()) {
  if (ms == null || !Number.isFinite(Number(ms))) return "";
  const secs = Math.max(0, Math.round((Number(now) - Number(ms)) / 1000));
  if (secs < 2) return "now";
  if (secs < 60) return `${secs}s`;
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.round(mins / 60);
  return `${hrs}h`;
}

/**
 * Pure projection of a pulse into a freshness descriptor for the UI layer.
 * Keeps i18n out of this module — the widget turns `state` into words.
 * @param {PulseState|null|undefined} pulse
 * @param {number} [now]
 * @returns {{ state: "rescoring"|"live"|"idle", age: string }}
 */
export function pulseFreshness(pulse, now = Date.now()) {
  const p = pulse && typeof pulse === "object" ? pulse : null;
  if (!p) return { state: "idle", age: "" };
  if (p.pending) return { state: "rescoring", age: "" };
  if (p.recomputedAt != null) return { state: "live", age: relAge(p.recomputedAt, now) };
  return { state: "idle", age: "" };
}

/**
 * Wire the in-session pulse: subscribe to the edit topics, debounce a recompute,
 * and keep `pulseState` honest. Returns a `{ dispose }` handle.
 *
 * @param {Object} [opts]
 * @param {(topic:string, fn:Function)=>(()=>void)} [opts.subscribe]  bus subscribe
 * @param {(reason:string)=>(void|Promise<void>)}   [opts.recompute]  the work
 * @param {number}   [opts.debounceMs]   coalesce a burst of edits (default 1500)
 * @param {()=>number} [opts.now]        injectable clock
 * @param {typeof setTimeout}   [opts.setTimeoutImpl]
 * @param {typeof clearTimeout} [opts.clearTimeoutImpl]
 * @param {import('nanostores').WritableAtom<PulseState>} [opts.state]
 * @returns {{ dispose: () => void }}
 */
export function createRuntimePulse({
  subscribe = eventBus.subscribe,
  recompute,
  debounceMs = 1500,
  now = () => Date.now(),
  setTimeoutImpl = setTimeout,
  clearTimeoutImpl = clearTimeout,
  state = pulseState,
} = {}) {
  if (typeof subscribe !== "function") return { dispose() {} };

  let timer = null;
  let lastReason = "";

  const fire = async () => {
    timer = null;
    try {
      if (typeof recompute === "function") await recompute(lastReason);
    } catch {
      /* fail-open: a recompute fault must never wedge the pulse */
    }
    // The bid may have switched mid-flight; only settle if we are still pending.
    const cur = state.get();
    if (cur && cur.pending) {
      state.set({ ...cur, pending: false, recomputedAt: now() });
    }
  };

  const onEdit = (topic) => () => {
    lastReason = REASON_BY_TOPIC[topic] || "edit";
    state.set({ ...state.get(), pending: true, reason: lastReason, changedAt: now() });
    if (timer != null) clearTimeoutImpl(timer);
    timer = setTimeoutImpl(fire, debounceMs);
  };

  const reset = () => {
    if (timer != null) {
      clearTimeoutImpl(timer);
      timer = null;
    }
    state.set({ pending: false, reason: "", changedAt: null, recomputedAt: null });
  };

  const unsubs = [
    subscribe(TOPICS.PARAMS_SAVED, onEdit(TOPICS.PARAMS_SAVED)),
    subscribe(TOPICS.INGEST_ROW_ADDED, onEdit(TOPICS.INGEST_ROW_ADDED)),
    subscribe(TOPICS.DECISION_ROW_ADDED, onEdit(TOPICS.DECISION_ROW_ADDED)),
    subscribe(TOPICS.BID_CONTEXT_CHANGED, reset),
  ];

  return {
    dispose() {
      if (timer != null) clearTimeoutImpl(timer);
      timer = null;
      for (const u of unsubs) {
        try {
          if (typeof u === "function") u();
        } catch {
          /* idempotent */
        }
      }
    },
  };
}
