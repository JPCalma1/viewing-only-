/**
 * live_tooltip.js — tooltips that are *alive*.
 *
 * A normal `el.title = "…"` is set once and goes stale: it still says
 * "Gate: Hold" after the gate cleared, or "updated just now" ten minutes
 * later. This helper binds an element's tooltip (its `title`, optionally its
 * `aria-label`) to one or more live stores plus an optional slow ticker, so the
 * text re-reads the current runtime state every time it changes AND keeps a
 * relative clock ("updated 12s ago") honest while the pointer hovers.
 *
 * Doctrine:
 *   • PURE-ish: it only writes `title`/`aria-label` — no layout, no bus, no
 *     fetch. The `render()` you pass should itself be a pure projection of the
 *     stores into a string.
 *   • FAIL-OPEN: a throwing `render` is swallowed so a tooltip fault can never
 *     break a store subscription or the host element.
 *   • Returns a `dispose()` that unsubscribes and clears the ticker.
 */

/**
 * Bind `el.title` (and optionally `aria-label`) to a live projection.
 *
 * @param {HTMLElement} el                 The element whose tooltip stays live.
 * @param {Array<{subscribe:Function}>|{subscribe:Function}} stores  Store(s) to track.
 * @param {() => string} render            Pure stores → tooltip string.
 * @param {Object} [opts]
 * @param {number}  [opts.tickMs]          Re-apply on this interval (relative clocks).
 * @param {boolean} [opts.ariaLabel]       Mirror the title into aria-label too.
 * @param {typeof setInterval}   [opts.setIntervalImpl]
 * @param {typeof clearInterval} [opts.clearIntervalImpl]
 * @returns {() => void} dispose
 */
export function bindLiveTooltip(el, stores, render, opts = {}) {
  if (!el || typeof render !== "function") return () => {};
  const list = (Array.isArray(stores) ? stores : [stores]).filter(
    (s) => s && typeof s.subscribe === "function",
  );
  const setIntervalImpl =
    typeof opts.setIntervalImpl === "function"
      ? opts.setIntervalImpl
      : typeof setInterval === "function"
        ? setInterval
        : null;
  const clearIntervalImpl =
    typeof opts.clearIntervalImpl === "function"
      ? opts.clearIntervalImpl
      : typeof clearInterval === "function"
        ? clearInterval
        : null;

  const apply = () => {
    try {
      const title = String(render() || "");
      if (title) {
        el.title = title;
        if (opts.ariaLabel) el.setAttribute("aria-label", title);
      } else {
        el.removeAttribute("title");
        if (opts.ariaLabel) el.removeAttribute("aria-label");
      }
    } catch {
      /* a tooltip projection fault must not break the subscription */
    }
  };

  // nanostores `subscribe` fires immediately, so the first paint is covered.
  const unsubs = list.map((s) => s.subscribe(() => apply()));
  if (!unsubs.length) apply();

  let ticker = null;
  const tickMs = Number(opts.tickMs);
  if (Number.isFinite(tickMs) && tickMs > 0 && setIntervalImpl) {
    ticker = setIntervalImpl(apply, tickMs);
  }

  return () => {
    for (const u of unsubs) {
      try {
        if (typeof u === "function") u();
      } catch {
        /* idempotent */
      }
    }
    if (ticker != null && clearIntervalImpl) {
      try {
        clearIntervalImpl(ticker);
      } catch {
        /* idempotent */
      }
    }
  };
}
