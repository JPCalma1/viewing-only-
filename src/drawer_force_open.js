import { clearSpineDismissed, ensurePanelCloseChrome } from "./panel_dismiss.js";
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";

/**
 * Force-open a drawer registry entry without toggle-close races.
 * Prefer mountResult.open(); fall back to the legacy toggle click.
 *
 * @param {{
 *   toggleBtn?: HTMLElement|null,
 *   panelEl?: HTMLElement|null,
 *   mountResult?: { open?: () => void, refresh?: () => void }|null,
 * }|null|undefined} entry
 * @param {{
 *   drawerId: string,
 *   onNavigate?: (id: string) => void,
 * }} opts
 * @returns {boolean}
 */
export function forceOpenDrawerEntry(entry, opts = {}) {
  if (!entry?.toggleBtn) return false;
  const drawerId = String(opts.drawerId || "").trim();
  const panelEl = entry.panelEl;
  if (typeof opts.closeOtherPanels === "function") opts.closeOtherPanels(drawerId);
  if (panelEl instanceof HTMLElement) {
    clearSpineDismissed(panelEl);
    ensurePanelCloseChrome(panelEl);
  }
  const reveal = (loaded) => {
    Promise.resolve(loaded).then(() => {
      if (!panelEl?.closest?.(".spine-pane")) return;
      panelEl.ownerDocument.defaultView?.requestAnimationFrame(() => {
        if (panelEl.isConnected && panelEl.getClientRects().length) {
          scrollIntoViewRespectingMotion(panelEl, { block: "start", inline: "nearest" });
        }
      });
    }, () => {});
  };
  const already =
    panelEl instanceof HTMLElement && panelEl.classList.contains("visible");
  if (already) {
    if (typeof entry.mountResult?.open === "function") reveal(entry.mountResult.open());
    else if (typeof entry.mountResult?.refresh === "function") {
      reveal(entry.mountResult.refresh());
    }
    return true;
  }
  if (typeof entry.mountResult?.open === "function") {
    try {
      opts.onNavigate?.(drawerId);
    } catch {
      /* navigation hint is best-effort */
    }
    reveal(entry.mountResult.open());
    // Force-open must mean VISIBLE: legacy mounts (withdraw, chat) return an
    // open() that only loads data — their visible class was historically
    // added by the toggle's own click handler, so every pathway deep-link
    // ("Open Deliverables →", "Open Chat settings →") landed on a mounted
    // but invisible panel. Caught by the first mission walk (MISSION_PROOF).
    if (panelEl instanceof HTMLElement && !panelEl.classList.contains("visible")) {
      panelEl.classList.add("visible");
    }
    return true;
  }
  entry.toggleBtn.click();
  reveal();
  return true;
}
