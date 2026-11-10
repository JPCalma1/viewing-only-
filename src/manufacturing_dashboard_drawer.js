/**
 * Thin drawer registration for Platform Command.
 * Kept out of drawer.js (frozen) and manufacturing_dashboard_panel.js (boot graph).
 */

import { loadDrawerPanelModules } from "./drawer_panel_load.js";

/** One-call drawer registration — panel chunk loads on first open. */
export function registerManufacturingDashboardDrawer(register, p) {
  register({
    id: "manufacturing",
    label: "Platform Command",
    toggleBtnId: "toggle_manufacturing",
    panelEl:
      typeof document !== "undefined"
        ? document.getElementById("manufacturing_panel")
        : null,
    mount: async ({ panelEl, toggleBtn }) => {
      if (!panelEl) return null;
      const { mountManufacturingDashboardPanel } = await loadDrawerPanelModules();
      return mountManufacturingDashboardPanel({
        panelEl,
        toggleBtn,
        getActivePrefix: p.getKeyPrefix || (() => ""),
      });
    },
  });
}
