/**
 * Thin drawer registration for ONM.
 * Kept out of drawer.js (frozen) and onm_panel.js (boot graph).
 */

import { loadDrawerPanelModules } from "./drawer_panel_load.js";

/** One-call drawer registration — panel chunk loads on first open. */
export function registerOnmDrawer(register, p) {
  register({
    id: "onm",
    label: "ONM",
    toggleBtnId: "toggle_onm",
    panelEl: typeof document !== "undefined" ? document.getElementById("onm_panel") : null,
    mount: async ({ panelEl, toggleBtn }) => {
      if (!panelEl) return null;
      const { mountOnmPanel } = await loadDrawerPanelModules();
      return mountOnmPanel({
        panelEl,
        toggleBtn,
        getActivePrefix: p.getKeyPrefix || (() => ""),
        hasRole: p.hasRole || (() => false),
      });
    },
  });
}
