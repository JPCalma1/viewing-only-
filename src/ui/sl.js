/**
 * Lazy Shoelace adapter — Track A of `app/docs/UI_SDK_ADOPTION_PLAN.md`.
 *
 * Why lazy: the viewer deliberately keeps its 3D engine OUT of the entry
 * chunk so the shell paints instantly (see the `main.js` header + guard
 * G2 in the adoption plan). Shoelace gets the same treatment — every
 * component import lives INSIDE `ensureShoelace()`, so importing this
 * module is a free no-op and Vite emits the components as their own
 * long-cached chunk fetched on first use.
 *
 * License note: Shoelace is MIT (unlike the AGPL `@xeokit/xeokit-sdk`),
 * so bundling it for hosted users carries no source-disclosure duty.
 *
 * Scope: toast + confirm helpers only. Both create elements on demand and
 * append to <body>, so they never mutate existing DOM at rest — existing
 * unit/e2e selectors stay intact. Adoption is opt-in via the `?toasts=1`
 * flag wired in `main.js`; default builds behave exactly as before.
 */

import { followRegionDock, regionDockEnabled } from "../layout/region_dock.js";

let _toastSerial = 0;

let _ready = null;

/**
 * Lazily load + register the curated Shoelace component set (alert,
 * dialog, button) and the dark theme. Cached: resolves once, reused
 * thereafter. Returns a promise that settles when the elements are
 * defined.
 * @returns {Promise<boolean>}
 */
export function ensureShoelace() {
  if (!_ready) {
    _ready = Promise.all([
      import("@shoelace-style/shoelace/dist/themes/dark.css"),
      import("@shoelace-style/shoelace/dist/components/alert/alert.js"),
      import("@shoelace-style/shoelace/dist/components/dialog/dialog.js"),
      import("@shoelace-style/shoelace/dist/components/button/button.js"),
    ]).then(() => {
      // Scope the dark palette to Shoelace's own custom elements. The
      // viewer chrome is already dark, so this only themes the toasts /
      // dialogs we add — it does not restyle the host page.
      try {
        document.documentElement.classList.add("sl-theme-dark");
      } catch {
        /* non-DOM env (unit tests never reach here) */
      }
      return true;
    });
  }
  return _ready;
}

let _shellReady = null;

/**
 * Lazily load the Shoelace chrome used by the DFMA spine shell
 * (`spine_shell.js`): the stage `tab-group`/`tab`/`tab-panel`, the co-pilot
 * `drawer`, and `tooltip`s — plus the dark theme. Same lazy discipline as
 * {@link ensureShoelace}: nothing here enters the entry chunk, and the
 * spine only calls this behind `?shell=spine`. Cached: resolves once.
 * @returns {Promise<boolean>}
 */
export function ensureShoelaceShell() {
  if (!_shellReady) {
    _shellReady = Promise.all([
      import("@shoelace-style/shoelace/dist/themes/dark.css"),
      import("@shoelace-style/shoelace/dist/components/tab-group/tab-group.js"),
      import("@shoelace-style/shoelace/dist/components/tab/tab.js"),
      import("@shoelace-style/shoelace/dist/components/tab-panel/tab-panel.js"),
      import("@shoelace-style/shoelace/dist/components/drawer/drawer.js"),
      import("@shoelace-style/shoelace/dist/components/tooltip/tooltip.js"),
    ]).then(() => {
      try {
        document.documentElement.classList.add("sl-theme-dark");
      } catch {
        /* non-DOM env (unit tests never reach here) */
      }
      return true;
    });
  }
  return _shellReady;
}

/** Known Shoelace alert/button variants. */
export const TOAST_VARIANTS = Object.freeze([
  "primary",
  "success",
  "neutral",
  "warning",
  "danger",
]);

/**
 * Coerce an arbitrary variant string to a known Shoelace variant so a
 * typo can never produce an invalid attribute. Unknown → "neutral".
 * @param {string} variant
 * @returns {string}
 */
export function normalizeVariant(variant) {
  const v = String(variant || "").toLowerCase().trim();
  return TOAST_VARIANTS.includes(v) ? v : "neutral";
}

/**
 * Clamp a toast duration (ms) into a sane [800, 20000] window. Non-finite
 * or non-positive input falls back to `fallback`.
 * @param {number} ms
 * @param {number} [fallback=4000]
 * @returns {number}
 */
export function clampDuration(ms, fallback = 4000) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.max(Math.round(n), 800), 20000);
}

/**
 * Show a transient toast. No-op (returns null) for empty messages or
 * outside a DOM env. Auto-dismisses; intentionally NOT closable so we
 * never need a Shoelace icon asset / base path (keeps the bundle
 * CDN-free).
 * @param {string} message
 * @param {{variant?: string, duration?: number}} [opts]
 * @returns {Promise<HTMLElement|null>}
 */
export async function toast(message, opts = {}) {
  const { variant = "neutral", duration = 4000, _ensureShoelace, _loadRegionManager } = opts;
  const text = String(message ?? "").trim();
  if (!text || typeof document === "undefined") return null;
  await (_ensureShoelace || ensureShoelace)();
  const el = document.createElement("sl-alert");
  el.setAttribute("variant", normalizeVariant(variant));
  el.setAttribute("duration", String(clampDuration(duration)));
  el.setAttribute("open", "");
  el.textContent = text;
  document.body.appendChild(el);
  if (regionDockEnabled()) {
    _toastSerial += 1;
    const spec = {
      region: "toast",
      id: `shoelace_alert_toast_${_toastSerial}`,
      kind: "toast",
      el,
      useHidden: false,
      openDatasetKey: "open",
      document,
    };
    const load = _loadRegionManager || (() => import("../layout/region_manager.js"));
    followRegionDock(spec, true, load);
    el.addEventListener("sl-after-hide", () => {
      followRegionDock(spec, false, load);
      try {
        el.remove();
      } catch {
        /* ignore */
      }
    });
  }
  try {
    if (typeof el.toast === "function") {
      await el.toast();
    }
  } catch {
    /* the inline <sl-alert open> is already appended as a fallback */
  }
  return el;
}

/**
 * Show a modal confirm dialog built from sl-dialog + sl-button (no icons,
 * so no base path needed). Resolves `true` on confirm, `false` on cancel
 * or dismiss. Outside a DOM env it resolves `false`.
 * @param {{title?: string, message?: string, confirmText?: string,
 *   cancelText?: string, variant?: string}} [opts]
 * @returns {Promise<boolean>}
 */
export async function confirmDialog({
  title = "Are you sure?",
  message = "",
  confirmText = "Confirm",
  cancelText = "Cancel",
  variant = "primary",
  _ensureShoelace,
  _loadRegionManager,
} = {}) {
  if (typeof document === "undefined") return false;
  await (_ensureShoelace || ensureShoelace)();
  return new Promise((resolve) => {
    const dialog = document.createElement("sl-dialog");
    dialog.setAttribute("label", String(title));
    if (message) {
      const p = document.createElement("p");
      p.textContent = String(message);
      dialog.appendChild(p);
    }
    const cancel = document.createElement("sl-button");
    cancel.setAttribute("slot", "footer");
    cancel.setAttribute("variant", "default");
    cancel.textContent = String(cancelText);
    const ok = document.createElement("sl-button");
    ok.setAttribute("slot", "footer");
    ok.setAttribute("variant", normalizeVariant(variant));
    ok.textContent = String(confirmText);

    let settled = false;
    const done = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
      try {
        dialog.hide();
      } catch {
        /* fall through to removal on sl-after-hide */
      }
    };
    cancel.addEventListener("click", () => done(false));
    ok.addEventListener("click", () => done(true));
    const docked = regionDockEnabled();
    const spec = docked
      ? {
          region: "modal",
          id: "shoelace_confirm",
          kind: "modal",
          el: dialog,
          useHidden: false,
          openDatasetKey: "open",
          document,
        }
      : null;
    const load = _loadRegionManager || (() => import("../layout/region_manager.js"));
    dialog.addEventListener("sl-after-hide", () => {
      if (spec) followRegionDock(spec, false, load);
      done(false);
      try {
        dialog.remove();
      } catch {
        /* ignore */
      }
    });
    dialog.appendChild(cancel);
    dialog.appendChild(ok);
    document.body.appendChild(dialog);
    if (spec) followRegionDock(spec, true, load);
    try {
      if (typeof dialog.show === "function") dialog.show();
      else dialog.setAttribute("open", "");
    } catch {
      dialog.setAttribute("open", "");
    }
  });
}
