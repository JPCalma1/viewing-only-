/**
 * Scroll a node into view, honouring prefers-reduced-motion.
 *
 * The CSS reduced-motion guard in `ui/tokens.js` can zero transition /
 * animation durations. It cannot cancel `element.scrollIntoView({ behavior:
 * "smooth" })` — that is a JS scroll, not a CSS animation. Every smooth
 * scroll in the viewer must go through this helper so the OS setting wins.
 */

/**
 * @param {((query: string) => { matches: boolean }) | undefined} media
 * @returns {boolean}
 */
export function prefersReducedMotion(media = globalThis.matchMedia) {
  try {
    return typeof media === "function" && Boolean(media("(prefers-reduced-motion: reduce)")?.matches);
  } catch {
    return false;
  }
}

/**
 * @param {Element | null | undefined} el
 * @param {ScrollIntoViewOptions} [opts]
 */
export function scrollIntoViewRespectingMotion(el, opts = {}) {
  if (!el || typeof el.scrollIntoView !== "function") return;
  const { behavior: _ignored, ...rest } = opts;
  const behavior = prefersReducedMotion() ? "auto" : "smooth";
  try {
    el.scrollIntoView({ ...rest, behavior });
  } catch {
    /* jsdom / older DOM — scroll is best-effort */
  }
}
