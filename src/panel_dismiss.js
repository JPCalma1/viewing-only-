/**
 * Panel dismiss — Close (×) on every drawer panel + hide floating overlays
 * on stage change so employees never need a hard refresh to reach another tab.
 */

import { tr } from "./i18n.js";

/**
 * Attach a header Close (×) that hides the panel.
 * Spine-rehosted panels also set data-spine-dismissed (CSS hides them;
 * removing .visible alone is a no-op under display:flex !important).
 * @param {HTMLElement} panelEl
 * @param {HTMLElement} headerEl  flex row that receives the button (margin-left:auto)
 * @param {{ onClose?: () => void, document?: Document }} [opts]
 * @returns {HTMLButtonElement|null}
 */
export function attachPanelCloseButton(panelEl, headerEl, opts = {}) {
  if (!panelEl || !headerEl) return null;
  const doc = opts.document || panelEl.ownerDocument || document;
  if (headerEl.querySelector("[data-panel-close]")) {
    return headerEl.querySelector("[data-panel-close]");
  }
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "step-dec-close";
  btn.dataset.panelClose = "1";
  btn.setAttribute("aria-label", tr("Close"));
  btn.title = tr("Close panel");
  btn.textContent = "×";
  btn.style.cssText =
    "margin-left:auto;background:transparent;border:0;color:#9aa0a6;font-size:1.2rem;cursor:pointer;line-height:1;padding:2px 6px;flex:0 0 auto";
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    panelEl.classList.remove("visible");
    if (panelEl.classList.contains("spine-rehosted")) {
      panelEl.dataset.spineDismissed = "1";
    }
    try {
      opts.onClose?.();
    } catch {
      /* best-effort */
    }
  });
  headerEl.appendChild(btn);
  return btn;
}

/**
 * Ensure a drawer panel has a Close (×). Idempotent per panel.
 * @param {HTMLElement|null|undefined} panelEl
 * @param {{ label?: string, document?: Document }} [opts]
 * @returns {HTMLButtonElement|null}
 */
export function ensurePanelCloseChrome(panelEl, opts = {}) {
  if (!panelEl || !(panelEl instanceof HTMLElement)) return null;
  if (panelEl.querySelector("[data-panel-close]")) {
    return panelEl.querySelector("[data-panel-close]");
  }
  const doc = opts.document || panelEl.ownerDocument || document;
  const existing =
    panelEl.querySelector("[data-versions-header]") ||
    panelEl.querySelector(".ea-header") ||
    panelEl.querySelector(".versions-header-row") ||
    panelEl.querySelector(".help-header-row") ||
    panelEl.querySelector(".doc-header-row") ||
    panelEl.querySelector(".step-dec-head") ||
    panelEl.querySelector(".archive-header-row") ||
    panelEl.querySelector("[data-panel-close-host]");
  if (existing instanceof HTMLElement) {
    existing.style.display = existing.style.display || "flex";
    existing.style.alignItems = existing.style.alignItems || "center";
    existing.style.gap = existing.style.gap || "8px";
    return attachPanelCloseButton(panelEl, existing, opts);
  }
  const bar = doc.createElement("div");
  bar.dataset.panelCloseHost = "1";
  bar.style.cssText =
    "display:flex;align-items:center;justify-content:flex-end;gap:8px;flex:0 0 auto;margin:0 0 4px";
  panelEl.insertBefore(bar, panelEl.firstChild);
  return attachPanelCloseButton(panelEl, bar, opts);
}

/** Clear spine-dismissed when a panel is force-opened again. */
export function clearSpineDismissed(panelEl) {
  if (panelEl instanceof HTMLElement) delete panelEl.dataset.spineDismissed;
}

export { dismissVisibleLegacyPanels as dismissFloatingPanels } from "./legacy_panels.js";
