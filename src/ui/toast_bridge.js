/**
 * Toast bridge — Track A of `app/docs/UI_SDK_ADOPTION_PLAN.md`. Opt-in via
 * the `?toasts=1` URL flag (same progressive-enhancement pattern the
 * viewer already uses for guest mode + the routing overlay).
 *
 * Subscribes to a small allow-list of event-bus topics and surfaces each
 * as a transient Shoelace toast. Default builds DO NOT mount this (flag
 * off), so there is zero behaviour change and existing e2e selectors are
 * untouched. Pure + injectable: callers (and tests) pass their own
 * `toast` / `subscribe`, so this module imports no UI and is fully
 * unit-testable in jsdom.
 */
import * as eventBus from "../event_bus.js";

/**
 * Parse the `?toasts=` opt-in flag from a URL search string. Accepts
 * 1/true/on/yes (case-insensitive). Defaults to reading
 * `window.location.search` when no argument is given.
 * @param {string} [search]
 * @returns {boolean}
 */
export function toastsEnabledFromUrl(search) {
  try {
    let s =
      search != null
        ? String(search)
        : typeof window !== "undefined"
          ? window.location.search
          : "";
    // Accept either a bare search string ("?toasts=1" / "toasts=1") or a
    // full href ("https://host/path?toasts=1#frag"), matching how the
    // other viewer flags are called with window.location.href.
    const q = s.indexOf("?");
    if (q >= 0) s = s.slice(q + 1);
    const hash = s.indexOf("#");
    if (hash >= 0) s = s.slice(0, hash);
    const v = (new URLSearchParams(s).get("toasts") || "")
      .toLowerCase()
      .trim();
    return v === "1" || v === "true" || v === "on" || v === "yes";
  } catch {
    return false;
  }
}

/**
 * Map an event-bus (topic, payload) to a toast spec, or `null` to skip.
 * Kept pure so the message/variant policy is unit-testable without a DOM.
 * @param {string} topic
 * @param {unknown} payload
 * @returns {{message: string, variant: string} | null}
 */
export function toastSpecForEvent(topic, payload) {
  const p = payload && typeof payload === "object" ? payload : {};
  switch (topic) {
    case "params:saved": {
      const v = p.version != null && p.version !== "" ? ` (v${p.version})` : "";
      return { message: `Parameters saved${v}`, variant: "success" };
    }
    case "decision:row_added": {
      const action = String(p.action || p.decision || "recorded").trim();
      return { message: `Decision ${action}`, variant: "primary" };
    }
    case "ingest:row_added":
      return { message: "New ingest event landed", variant: "neutral" };
    default:
      return null;
  }
}

/** Topics the bridge listens to by default. */
export const DEFAULT_TOAST_TOPICS = Object.freeze([
  "params:saved",
  "decision:row_added",
  "ingest:row_added",
]);

/**
 * Wire the bridge: subscribe to `topics` and toast each mapped event.
 * Returns a dispose function that removes every subscription.
 * @param {object} opts
 * @param {(message: string, opts?: object) => unknown} opts.toast
 * @param {(topic: string, fn: Function) => Function} [opts.subscribe]
 * @param {readonly string[]} [opts.topics]
 * @returns {() => void}
 */
export function mountToastBridge({
  toast,
  subscribe = eventBus.subscribe,
  topics = DEFAULT_TOAST_TOPICS,
} = {}) {
  if (typeof toast !== "function" || typeof subscribe !== "function") {
    return () => {};
  }
  const unsubs = topics.map((topic) =>
    subscribe(topic, (payload) => {
      const spec = toastSpecForEvent(topic, payload);
      if (!spec) return;
      try {
        toast(spec.message, { variant: spec.variant });
      } catch {
        /* a toast failure must never break the publisher */
      }
    }),
  );
  return () => {
    for (const u of unsubs) {
      try {
        u();
      } catch {
        /* unsubscribe is idempotent */
      }
    }
  };
}
