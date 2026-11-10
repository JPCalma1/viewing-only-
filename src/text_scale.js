/**
 * Luxon clarity magnifier — one product-wide text-size lever.
 *
 * The complaint this answers: "the text is too small." Rather than hand-tune
 * dozens of font sizes (and re-tune them forever), this scales the whole UI
 * at the root. Every surface sizes its text in `rem`, so multiplying the root
 * font-size scales panels, tables, pills, chips, and menus *together*. The
 * lever is the `--luxon-ui-scale` custom property defined in `ui/tokens.js`;
 * this module reads/writes it, remembers the choice, and renders the visible
 * A-/A+ control (the "magnifier") that sits in the always-present top bar.
 *
 * Why root font-size (not browser zoom or CSS `zoom`):
 *   - The 3D viewer canvas is sized in *device pixels*, not rem, so scaling
 *     the font leaves the model crisp and correctly laid out — unlike browser
 *     zoom, which reflows and re-rasterises the canvas.
 *   - `font-size: calc(100% * var(--luxon-ui-scale))` composes *with* the
 *     user's own OS/browser zoom instead of fighting it.
 *
 * Surface budget: adds no shell region and no drawer panel — it is a single
 * compact control hosted inside the existing top-bar cluster, so it does not
 * touch the UI_SURFACE_INVENTORY budget (guarded by ui_surface_budget.spec).
 */

import { syncDensityWithScale } from "./ui_density.js";

export const STORAGE_KEY = "luxon.uiScale";
export const SCALE_VAR = "--luxon-ui-scale";

/**
 * Discrete rungs for A− / A+. Includes sub-100% so a full laptop UI fits
 * without browser zoom to ~50% (employee report). Prefer A− / Fit over
 * browser zoom — canvas stays crisp and text stays readable.
 */
export const SCALE_STEPS = Object.freeze([0.85, 0.9, 1, 1.1, 1.25, 1.4, 1.6]);
export const MIN_SCALE = SCALE_STEPS[0];
export const MAX_SCALE = SCALE_STEPS[SCALE_STEPS.length - 1];

/**
 * First-run baseline when the viewport is roomy. Tight laptops use
 * {@link FIT_SCALE} on first run (see defaultScaleForViewport) so operators
 * never need browser zoom 50% (which makes text unreadably small).
 */
export const DEFAULT_SCALE = 1;

/** Prefer this over browser zoom ~50% — text stays readable; density tightens spacing. */
export const FIT_SCALE = 0.9;

/**
 * First-run default: Fit (90%) on short/narrow viewports, else 100%.
 * @param {{ innerWidth?: number, innerHeight?: number }|null} [vp]
 */
export function defaultScaleForViewport(vp = typeof window !== "undefined" ? window : null) {
  const w = Number(vp?.innerWidth);
  const h = Number(vp?.innerHeight);
  if ((Number.isFinite(w) && w > 0 && w < 1360) || (Number.isFinite(h) && h > 0 && h < 860)) {
    return FIT_SCALE;
  }
  return DEFAULT_SCALE;
}

const STYLE_ID = "luxon-text-scale-styles";
const _listeners = new Set();

function _clamp(v) {
  if (!Number.isFinite(v)) return DEFAULT_SCALE;
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, v));
}

function _round2(v) {
  return Math.round(v * 100) / 100;
}

function _readStored() {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw == null) return null;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function _writeStored(v) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(STORAGE_KEY, String(v));
  } catch {
    /* storage disabled (private mode / quota) — scaling still works for the session */
  }
}

/** Current effective scale: the remembered value, or the viewport-aware default. */
export function getScale() {
  const stored = _readStored();
  return _round2(_clamp(stored == null ? defaultScaleForViewport() : stored));
}

/** Index of the rung closest to `v` (used by the stepper). */
export function nearestStepIndex(v) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < SCALE_STEPS.length; i += 1) {
    const d = Math.abs(SCALE_STEPS[i] - v);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

/** Push the scale onto the document root so the whole UI re-sizes. */
export function applyScale(v) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (root && root.style) root.style.setProperty(SCALE_VAR, String(v));
}

/** Re-apply the remembered scale (call once at boot, before first paint). */
export function applySavedTextScale() {
  const v = getScale();
  applyScale(v);
  try {
    syncDensityWithScale(v);
  } catch {
    /* density is best-effort */
  }
}

/**
 * Set, clamp, persist, apply, and broadcast a new scale. Returns the value
 * actually applied (post-clamp) so callers can reflect it.
 */
export function setScale(v) {
  const next = _round2(_clamp(v));
  _writeStored(next);
  applyScale(next);
  try {
    syncDensityWithScale(next);
  } catch {
    /* density is best-effort */
  }
  for (const fn of _listeners) {
    try {
      fn(next);
    } catch {
      /* a stale control listener must never break scaling */
    }
  }
  return next;
}

/** Fit UI at 90% text + compact spacing — use instead of browser zoom 50%. */
export function fitScale() {
  return setScale(FIT_SCALE);
}

/** Move one rung up (dir > 0) or down (dir < 0). Returns the new scale. */
export function stepScale(dir) {
  const idx = nearestStepIndex(getScale());
  const nextIdx = Math.min(
    SCALE_STEPS.length - 1,
    Math.max(0, idx + (dir > 0 ? 1 : -1)),
  );
  return setScale(SCALE_STEPS[nextIdx]);
}

/** Back to true neutral (100%, no magnification). */
export function resetScale() {
  return setScale(1);
}

/** Subscribe to scale changes; returns an unsubscribe fn. */
export function onScaleChange(fn) {
  if (typeof fn === "function") _listeners.add(fn);
  return () => _listeners.delete(fn);
}

/* UX PUSH 1 — one font-size for the whole magnifier, riding the token scale
     (the A−/A+/% readout itself was 9.9–12.5px fixed). Kept as a JS comment:
     Vite does not minify template-string CSS. */
  const CONTROL_CSS = `
  .luxon-textscale {
    display: inline-flex;
    align-items: center;
    gap: 0.15rem;
    padding: 0.1rem 0.2rem;
    border: 1px solid var(--lux-border, #3a3f48);
    border-radius: 999px;
    background: var(--lux-surface-raised, #1f232b);
    color: var(--lux-text-2, #b9c1cc);
    font-size: var(--lux-fs-xs, 0.8rem);
    line-height: 1;
    user-select: none;
  }
  .luxon-textscale__icon {
    padding: 0 0.1rem 0 0.2rem;
    opacity: 0.85;
    filter: grayscale(1);
  }
  .luxon-textscale__btn,
  .luxon-textscale__val {
    font-family: inherit;
    border: none;
    background: transparent;
    color: inherit;
    cursor: pointer;
    border-radius: 999px;
    transition: background-color var(--luxon-motion-fast, 0.12s) ease,
      color var(--luxon-motion-fast, 0.12s) ease;
  }
  .luxon-textscale__btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 1.5rem;
    min-height: 1.5rem;
    font-weight: 700;
  }
  .luxon-textscale__btn:hover:not(:disabled) {
    background: rgba(74, 144, 226, 0.16);
    color: var(--lux-text, #e8eaed);
  }
  .luxon-textscale__btn:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .luxon-textscale__val {
    min-width: 2.4rem;
    padding: 0.1rem 0.1rem;
    text-align: center;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.01em;
    color: var(--lux-text-muted, #9aa0a6);
  }
  .luxon-textscale__val:hover {
    background: rgba(74, 144, 226, 0.16);
    color: var(--lux-text, #e8eaed);
  }
  .luxon-textscale__btn:focus-visible,
  .luxon-textscale__val:focus-visible {
    outline: 2px solid var(--lux-focus, #4a90e2);
    outline-offset: 1px;
  }
  .luxon-textscale__fit {
    font-weight: 700;
    letter-spacing: 0.02em;
    padding: 0 0.35rem;
    min-height: 1.5rem;
  }
`;

function injectTextScaleStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CONTROL_CSS;
  (document.head || document.documentElement).appendChild(style);
}

/**
 * Render the magnifier control (🔍 A− 110% A+) into `container`.
 *
 * @param {HTMLElement} container host element (an always-present bar slot)
 * @param {object} [opts]
 * @param {boolean} [opts.prepend=false] insert as first child instead of last
 * @returns {{ el: HTMLElement, refresh: () => void, dispose: () => void } | null}
 */
export function mountTextScaleControl(container, opts = {}) {
  if (typeof document === "undefined") return null;
  if (!container || typeof container.appendChild !== "function") return null;
  injectTextScaleStyles();

  const el = document.createElement("div");
  el.className = "luxon-textscale";
  el.setAttribute("role", "group");
  el.setAttribute("aria-label", "Text size");

  const icon = document.createElement("span");
  icon.className = "luxon-textscale__icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = "\u{1F50D}"; // magnifier

  const dec = document.createElement("button");
  dec.type = "button";
  dec.className = "luxon-textscale__btn";
  dec.dataset.act = "dec";
  dec.textContent = "A\u2212"; // A−
  dec.setAttribute("aria-label", "Smaller text");
  dec.title = "Smaller text";

  const val = document.createElement("button");
  val.type = "button";
  val.className = "luxon-textscale__val";
  val.dataset.act = "reset";
  val.setAttribute("aria-live", "polite");
  val.title =
    "Text size — click to reset to 100%. Prefer Fit / A− over browser zoom 50% (browser zoom makes text tiny).";

  const fit = document.createElement("button");
  fit.type = "button";
  fit.className = "luxon-textscale__btn luxon-textscale__fit";
  fit.dataset.act = "fit";
  fit.textContent = "Fit";
  fit.setAttribute("aria-label", "Fit UI — 90% text, compact spacing");
  fit.title =
    "Fit UI: 90% text + tighter spacing (Bring-in bid column stays wide on laptops). Reset browser zoom to 100% first — do not use browser 50% zoom. Use A+ if text feels small.";

  const inc = document.createElement("button");
  inc.type = "button";
  inc.className = "luxon-textscale__btn";
  inc.dataset.act = "inc";
  inc.textContent = "A+";
  inc.setAttribute("aria-label", "Larger text");
  inc.title = "Larger text";

  el.append(icon, dec, val, fit, inc);

  function refresh() {
    const v = getScale();
    val.textContent = `${Math.round(v * 100)}%`;
    dec.disabled = v <= MIN_SCALE + 1e-6;
    inc.disabled = v >= MAX_SCALE - 1e-6;
    fit.disabled = Math.abs(v - FIT_SCALE) < 1e-6;
  }

  dec.addEventListener("click", () => {
    stepScale(-1);
  });
  inc.addEventListener("click", () => {
    stepScale(1);
  });
  val.addEventListener("click", () => {
    resetScale();
  });
  fit.addEventListener("click", () => {
    fitScale();
  });

  const unsubscribe = onScaleChange(refresh);
  refresh();

  if (opts.prepend && container.firstChild) {
    container.insertBefore(el, container.firstChild);
  } else {
    container.appendChild(el);
  }

  return {
    el,
    refresh,
    dispose() {
      unsubscribe();
      el.remove();
    },
  };
}

export default {
  STORAGE_KEY,
  SCALE_VAR,
  SCALE_STEPS,
  MIN_SCALE,
  MAX_SCALE,
  DEFAULT_SCALE,
  FIT_SCALE,
  defaultScaleForViewport,
  getScale,
  setScale,
  fitScale,
  stepScale,
  resetScale,
  applyScale,
  applySavedTextScale,
  onScaleChange,
  nearestStepIndex,
  mountTextScaleControl,
};
