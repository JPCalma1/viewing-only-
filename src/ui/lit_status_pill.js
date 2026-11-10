/**
 * Lit status pill — Track B of `app/docs/UI_SDK_ADOPTION_PLAN.md`.
 *
 * A deliberately tiny `lit-html` component used to prove the declarative
 * rendering path without a framework rewrite and without touching a
 * budgeted surface (no new shell region / drawer panel — guard G1). It
 * renders a single labelled pill into a host element you own.
 *
 * Pairs with `src/state/stores.js`: `mountLiveBidPill()` subscribes to a
 * nanostores atom and re-renders on change, demonstrating the
 * store -> view binding that new panels can copy. lit-html renders to
 * real DOM, so this is fully unit-testable in jsdom.
 */
import { html, render } from "lit-html";

const TONES = Object.freeze(["neutral", "ready", "warn", "act", "info"]);

/**
 * Coerce an arbitrary tone to a known class suffix. Unknown → "neutral".
 * @param {string} tone
 * @returns {string}
 */
export function toneClass(tone) {
  const t = String(tone || "").toLowerCase().trim();
  return TONES.includes(t) ? t : "neutral";
}

/**
 * Build the lit template for a status pill.
 * @param {{label?: string, tone?: string}} [state]
 */
export function statusPillTemplate({ label = "", tone = "neutral" } = {}) {
  const text = String(label || "").trim() || "No bid loaded";
  const cls = `luxon-lit-pill luxon-lit-pill--${toneClass(tone)}`;
  return html`<span class=${cls} title=${text} data-luxon-lit-pill="">${text}</span>`;
}

/**
 * Render (or re-render) the status pill into `host`.
 * @param {Element|null} host
 * @param {{label?: string, tone?: string}} [state]
 */
export function renderStatusPill(host, state) {
  if (!host) return;
  render(statusPillTemplate(state || {}), host);
}

/**
 * Bind a live pill to a nanostores atom: render once, then re-render on
 * every change. Returns a dispose function that unsubscribes and clears
 * the host. `toState` maps the atom value to `{label, tone}`.
 * @param {object} opts
 * @param {Element} opts.host
 * @param {{subscribe: (fn: (value: unknown) => void) => () => void, get?: () => unknown}} opts.store
 * @param {(value: unknown) => {label?: string, tone?: string}} [opts.toState]
 * @returns {() => void}
 */
export function mountLiveBidPill({ host, store, toState }) {
  if (!host || !store || typeof store.subscribe !== "function") {
    return () => {};
  }
  const map =
    typeof toState === "function"
      ? toState
      : (value) => ({ label: value ? String(value) : "", tone: value ? "ready" : "neutral" });
  // nanostores' subscribe fires immediately with the current value, so the
  // first render happens synchronously on mount.
  const unsub = store.subscribe((value) => {
    try {
      renderStatusPill(host, map(value));
    } catch {
      /* never let a render fault break the store notification chain */
    }
  });
  return () => {
    try {
      unsub();
    } catch {
      /* idempotent */
    }
    try {
      render(html``, host);
    } catch {
      /* ignore */
    }
  };
}
