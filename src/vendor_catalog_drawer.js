/**
 * Thin drawer registration for the Vendors panel.
 * Kept out of drawer.js (frozen) and vendor_catalog_panel.js (boot graph).
 */

import { tr } from "./i18n.js";

import { loadDrawerPanelModules } from "./drawer_panel_load.js";

/** One-call drawer registration — panel chunk loads on first open. */
export function registerVendorCatalogDrawer(register, p) {
  register({
    id: "vendor_catalog",
    label: "Vendors",
    toggleBtnId: "toggle_vendor_catalog",
    panelEl: typeof document !== "undefined" ? document.getElementById("vendor_catalog_panel") : null,
    mount: async ({ panelEl, toggleBtn }) => {
      if (!panelEl) return null;
      const { mountVendorCatalogPanel } = await loadDrawerPanelModules();
      const catalog = mountVendorCatalogPanel({
        panelEl,
        toggleBtn,
        hasRole: p.hasRole || (() => false),
      });
      const entry = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = tr("Engineering Library — components, interfaces and methods");
      summary.style.cssText = "cursor:pointer;min-height:44px;padding:12px;font-size:var(--lux-fs-md, 1rem)";
      entry.append(summary);
      panelEl.prepend(entry);
      let workspace = null, opening = false;
      entry.addEventListener("toggle", async () => {
        if (!entry.open) { workspace?.dispose(); workspace = null; return; }
        if (workspace || opening) return;
        opening = true;
        try {
          const { mountEngineeringLibrary } = await import("./engineering_library_workspace.js");
          if (entry.open) workspace = mountEngineeringLibrary(entry);
        } catch {
          summary.textContent = tr("Library could not load. Close and reopen to retry.");
        } finally { opening = false; }
      });
      return catalog;
    },
  });
}
