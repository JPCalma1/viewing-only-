/**
 * Luxon design tokens — the single source of truth for the color language.
 *
 * The Organization Manual (`app/docs/ORGANIZATION_MANUAL.md`) and Help
 * promise that colour means the *same thing everywhere*:
 *
 *   Green  → good to go        Amber → check it        Red → act now
 *   Blue   → your move          Grey  → nothing yet     Purple → a person decided
 *
 * Until now that promise lived only in prose: every surface hard-coded its
 * own hex literals (hundreds across ~20 files), so the same "green" shipped
 * as `#1f4f3a`, `#5ec06d`, `#3f7a45`, `#b7f0d2`… This module makes the
 * documented language real by exposing it as CSS custom properties keyed by
 * *meaning*, not by hue.
 *
 * Migration is deliberately behaviour-preserving: every token value is one of
 * the literals already in use, and call sites adopt them with a matching
 * fallback (`var(--lux-go-bg, #1f4f3a)`), so adopting a token never changes a
 * rendered pixel — it just gives the colour a name and one place to evolve it.
 *
 * Adds **zero** shell regions, drawer panels, pills, or strips, so it does not
 * touch the UI surface budget (`UI_SURFACE_INVENTORY.md` §1/§2) — it is an
 * inside-out refactor in the spirit of §10/§11 (instrumentation/engine work
 * that renders no new surface).
 *
 * Shipped CSS (LUXON_TOKENS_CSS) carries no comments — Vite does not minify
 * template-string CSS, and those comments grew the P5 gzip ceiling (P5 hop 2).
 */

export const STYLE_ID = "lux-tokens";

export const LUXON_TOKENS_CSS = `
:root {
--lux-go-bg: #1f4f3a;
--lux-go-fg: #b7f0d2;
--lux-go-border: #2f7a5a;
--lux-go: #5ec06d;
--lux-check-bg: #3a3520;
--lux-check-fg: #ffe08a;
--lux-check-border: #7a6520;
--lux-check: #c9a227;
--lux-act-bg: #5c2323;
--lux-act-fg: #ffb4b4;
--lux-act-border: #cc5555;
--lux-act: #cc5555;
--lux-move-bg: #2a3544;
--lux-move-fg: #9bd3ff;
--lux-move-border: #3d5a78;
--lux-move: #4a90e2;
--lux-move-strong: #2c5fb8;
--lux-move-strong-hover: #3771d6;
--lux-move-on: #ffffff;
--lux-idle-bg: #1f232a;
--lux-idle-fg: #c5c8cc;
--lux-idle-border: #3a3f48;
--lux-human-bg: #3a2a4a;
--lux-human-fg: #d6c1ff;
--lux-human-border: #8a6acb;
--lux-stage-feed: #3fb6b6;
--lux-stage-feed-tint: rgba(63,182,182,0.14);
--lux-stage-formations: #4a90e2;
--lux-stage-formations-tint: rgba(74,144,226,0.14);
--lux-stage-decide: #a06cd5;
--lux-stage-decide-tint: rgba(160,108,213,0.16);
--lux-stage-detail: #e0883a;
--lux-stage-detail-tint: rgba(224,136,58,0.14);
--lux-surface: #12141a;
--lux-surface-header: #14161c;
--lux-surface-raised: #1f232b;
--lux-input-bg: #14171c;
--lux-border: #3a3f48;
--lux-border-subtle: #2c2f36;
--lux-text: #e8eaed;
--lux-text-2: #b9c1cc;
--lux-text-muted: #9aa0a6;
--lux-text-faint: #8a9099;
--luxon-ui-scale: 1;
--lux-fs-xs: 0.8rem;
--lux-fs-sm: 0.875rem;
--lux-fs-md: 1rem;
--lux-fs-lg: 1.125rem;
--lux-r-ctl: 4px;
--lux-r-card: 6px;
--lux-r-pill: 999px;
--lux-sp-1: 4px;
--lux-sp-2: 8px;
--lux-sp-3: 12px;
--lux-sp-4: 16px;
--lux-sp-5: 24px;
--lux-focus: var(--lux-move);
--luxon-motion-fast: 0.12s;
--luxon-motion-base: 0.2s;
--luxon-motion-slow: 0.32s;
--luxon-ease-standard: ease;
}
.lux-card{display:block;box-sizing:border-box;border:1px solid var(--lux-border-subtle);border-radius:var(--lux-r-card);background:var(--lux-surface-raised);padding:var(--lux-sp-3)}
.luxon-pill--idle{background:var(--lux-idle-bg);color:var(--lux-idle-fg)}
html {
font-size: calc(100% * var(--luxon-ui-scale, 1));
}
@media (prefers-reduced-motion: reduce) {
*,
*::before,
*::after {
animation-duration: 0.01ms !important;
animation-iteration-count: 1 !important;
transition-duration: 0.01ms !important;
scroll-behavior: auto !important;
}
}
`;

/**
 * Inject the token sheet once, ahead of any consumer stylesheet.
 *
 * Idempotent (guarded by element id) and SSR-safe (no-op without `document`).
 * Defining custom properties is side-effect-free: nothing is restyled until a
 * rule references a `var(--lux-…)`. The one deliberate exception is the global
 * reduced-motion guard, which only changes anything when the operating system
 * asks for less motion — so this remains safe to call eagerly.
 */
export function injectLuxonTokens() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = LUXON_TOKENS_CSS;
  // Prepend so token definitions always precede consumer sheets in the cascade.
  const head = document.head || document.documentElement;
  head.insertBefore(style, head.firstChild);
}
