/**
 * NS-19 (03 §2.5, §2.6, §2.13): Breakpoint, z-index, and region geometry CSS tokens.
 * Train 1 ships the leaf module without calling applyLayoutTokens from any eager module.
 */

import { Z_TOKENS } from "./regions.js";

export { Z_TOKENS };

export const BREAKPOINT_PX = Object.freeze({
  phoneMax: 719,
  tablet: 720,
  tabletMax: 1279,
  desktop: 1280,
});

export const BREAKPOINT_TOKENS = Object.freeze({
  "--lux-bp-tablet": `${BREAKPOINT_PX.tablet}px`,
  "--lux-bp-desktop": `${BREAKPOINT_PX.desktop}px`,
});

export const REGION_GEOMETRY_TOKENS = Object.freeze({
  "--lux-region-header-h": "44px",
  "--lux-region-rail-w": "220px",
  "--lux-region-rail-collapsed-w": "56px",
  "--lux-region-work-min-w": "480px",
  "--lux-region-canvas-min-w": "320px",
  "--lux-region-copilot-w": "380px",
});

export const Z_CSS_TOKENS = Object.freeze(
  Object.fromEntries(
    Object.entries(Z_TOKENS).map(([token, level]) => [token, String(level)]),
  ),
);

export const LAYOUT_TOKENS = Object.freeze({
  ...BREAKPOINT_TOKENS,
  ...Z_CSS_TOKENS,
  ...REGION_GEOMETRY_TOKENS,
});

/**
 * 03 §2.13 rule 1: phone <720 · tablet 720-1279 · desktop >=1280.
 */
export function breakpointForWidth(widthPx) {
  const w = Number(widthPx);
  if (!Number.isFinite(w) || w >= BREAKPOINT_PX.desktop) return "desktop";
  if (w >= BREAKPOINT_PX.tablet) return "tablet";
  return "phone";
}

/**
 * Write the canonical layout CSS custom properties onto a root element or document.
 * @param {Element|Document|null} [target]
 * @param {Record<string, string|number>} [overrides]
 * @returns {Record<string, string>}
 */
export function applyLayoutTokens(target = null, overrides = null) {
  const root =
    target?.documentElement ||
    target ||
    (typeof document !== "undefined" ? document.documentElement : null);

  const applied = { ...LAYOUT_TOKENS };
  if (overrides && typeof overrides === "object") {
    for (const [k, v] of Object.entries(overrides)) {
      if (k.startsWith("--lux-") && v !== undefined && v !== null) {
        applied[k] = String(v);
      }
    }
  }

  const style = root?.style;
  if (style && typeof style.setProperty === "function") {
    for (const [token, value] of Object.entries(applied)) {
      style.setProperty(token, value);
    }
  }

  return applied;
}
