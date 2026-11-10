/**
 * Thin drawer registration for Live board.
 * Kept out of drawer.js (frozen) and live_board_panel.js (boot graph).
 */

import { loadDrawerPanelModules } from "./drawer_panel_load.js";

/** One-call drawer registration — panel chunk loads on first open. */
export function registerLiveBoardDrawer(register, p) {
  register({
    id: "live_board",
    label: "Live board",
    toggleBtnId: "toggle_live_board",
    panelEl: typeof document !== "undefined" ? document.getElementById("live_board_panel") : null,
    mount: async ({ panelEl, toggleBtn }) => {
      if (!panelEl) return null;
      const { mountLiveBoardPanel } = await loadDrawerPanelModules();
      return mountLiveBoardPanel({
        panelEl,
        toggleBtn,
        getActivePrefix: p.getKeyPrefix || (() => ""),
      });
    },
  });
}
