/**
 * Decision Space list door — land on the same entry the See door named.
 * Same ledger. Never a second Accept. Does not grow the panel god-path.
 */
import { subscribe as subscribeBus } from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";

/**
 * @param {string} id
 * @returns {string}
 */
export function escapeDecisionEntryAttr(id) {
  const raw = String(id || "").trim();
  if (!raw) return "";
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") return CSS.escape(raw);
  return raw.replace(/["\\\]]/g, "\\$&");
}

/**
 * Scroll / expand the named row. Fail-soft when the list has not painted yet.
 * @param {HTMLElement|null} panelEl
 * @param {string} entryId
 * @returns {boolean}
 */
export function focusDecisionEntry(panelEl, entryId) {
  const id = String(entryId || "").trim();
  if (!panelEl || !id) return false;
  const esc = escapeDecisionEntryAttr(id);
  const wrap = /** @type {HTMLElement|null} */ (
    panelEl.querySelector(`[data-decision-entry="${esc}"]`)
  );
  if (!wrap) return false;
  for (const prior of panelEl.querySelectorAll("[data-decision-entry-focus]")) {
    if (prior !== wrap) delete /** @type {HTMLElement} */ (prior).dataset.decisionEntryFocus;
  }
  wrap.dataset.decisionEntryFocus = "1";
  const head = wrap.querySelector(".po-order-head");
  if (head && head.getAttribute("aria-expanded") !== "true") {
    try {
      head.click();
    } catch {
      /* expand is best-effort */
    }
  }
  try {
    head?.focus?.({ preventScroll: true });
  } catch {
    /* focus is best-effort */
  }
  try {
    scrollIntoViewRespectingMotion(wrap, { block: "nearest" });
  } catch {
    /* older DOM */
  }
  return true;
}

/**
 * Retry while Decision Space refresh paints the row.
 * @param {HTMLElement|null} panelEl
 * @param {string} entryId
 * @param {{ delays?: number[], now?: (fn: () => void, ms: number) => void }} [opts]
 * @returns {Promise<boolean>}
 */
export function focusDecisionEntryWhenReady(panelEl, entryId, opts = {}) {
  // Up to ~8s: Decision Space paints its rows only after four gateway reads (field 2026-10-14).
  const delays = Array.isArray(opts.delays) && opts.delays.length ? opts.delays : [0, 40, 160, 400, 800, 1500, 2500, 3000];
  const later =
    typeof opts.now === "function"
      ? opts.now
      : (fn, ms) => {
          setTimeout(fn, ms);
        };
  return new Promise((resolve) => {
    let i = 0;
    const tick = () => {
      if (focusDecisionEntry(panelEl, entryId)) {
        resolve(true);
        return;
      }
      i += 1;
      if (i >= delays.length) {
        resolve(false);
        return;
      }
      later(tick, delays[i]);
    };
    later(tick, delays[0]);
  });
}

let unbind = null;
let getPanelFn = () =>
  typeof document !== "undefined" ? document.getElementById("decision_space_panel") : null;
let bindOpts = {};

/**
 * Idempotent. Pathway `entry_id` lands on that row after the panel opens.
 * @param {{
 *   getPanel?: () => HTMLElement|null,
 *   delays?: number[],
 *   now?: (fn: () => void, ms: number) => void,
 * }} [opts]
 */
export function bindDecisionSpaceFocus(opts = {}) {
  if (typeof opts.getPanel === "function") getPanelFn = opts.getPanel;
  bindOpts = opts;
  if (unbind) return { bound: true };
  try {
    unbind = subscribeBus(TOPICS.REQUEST_OPEN_PANEL, (payload) => {
      const id = String(payload?.id || payload?.panel || "").trim();
      if (id !== "decision_space") return;
      const entryId = String(payload?.entry_id || payload?.entryId || payload?.entityId || "").trim();
      if (!entryId) return;
      void focusDecisionEntryWhenReady(getPanelFn(), entryId, bindOpts);
    });
  } catch {
    unbind = null;
  }
  return { bound: Boolean(unbind) };
}

/** Test hook — not used at runtime. */
export function _resetDecisionSpaceFocusBind() {
  try {
    unbind?.();
  } catch {
    /* ignore */
  }
  unbind = null;
  getPanelFn = () =>
    typeof document !== "undefined" ? document.getElementById("decision_space_panel") : null;
  bindOpts = {};
}

export default {
  escapeDecisionEntryAttr,
  focusDecisionEntry,
  focusDecisionEntryWhenReady,
  bindDecisionSpaceFocus,
};
