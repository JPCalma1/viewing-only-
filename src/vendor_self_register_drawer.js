/**
 * Thin drawer registration for vendor self-register.
 * Kept out of drawer.js (frozen) and vendor_self_register_panel.js (boot graph).
 */

import { loadDrawerPanelModules } from "./drawer_panel_load.js";

/** One-call drawer registration — panel chunk loads on first open. */
export function registerVendorSelfRegisterDrawer(register, p) {
  register({
    id: "vendor_self_register",
    label: "Register vendor",
    toggleBtnId: "toggle_vendor_self_register",
    panelEl:
      typeof document !== "undefined"
        ? document.getElementById("vendor_self_register_panel")
        : null,
    mount: async ({ panelEl, toggleBtn }) => {
      if (!panelEl) return null;
      const { mountVendorSelfRegisterPanel } = await loadDrawerPanelModules();
      return mountVendorSelfRegisterPanel({
        panelEl,
        toggleBtn,
        getActivePrefix: p.getKeyPrefix || (() => ""),
      });
    },
  });
}
