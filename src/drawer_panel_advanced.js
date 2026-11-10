/**
 * Drawer panels past the eight default menu labels.
 *
 * They stay registered and open from More panels (advanced). Every mount
 * is still import()ed on first open.
 */

import { loadDrawerPanelModules } from "./drawer_panel_load.js";

/**
 * @param {{
 *   register: (entry: object) => void,
 *   providers: object,
 *   clickToggle: (toggleBtnId: string) => void,
 *   setChatInput: (prompt: string) => void,
 *   noop: () => void,
 *   stubPrefix: () => string,
 *   handles: {
 *     docsHandle: { current: object|null },
 *     filesHandle: { current: object|null },
 *     componentsHandle: { current: object|null },
 *     versionsHandle: { current: object|null },
 *     eaHandle: { current: object|null },
 *     stepDecisionsHandle: { current: object|null },
 *     vendorLinksHandle: { current: object|null },
 *     procurementHandle: { current: object|null },
 *     withdrawHandle: { current: object|null },
 *   },
 * }} opts
 */
export function registerAdvancedDrawerPanels({
  register,
  providers,
  clickToggle,
  setChatInput,
  noop,
  stubPrefix,
  handles,
}) {
  const {
    docsHandle,
    filesHandle,
    componentsHandle,
    versionsHandle,
    eaHandle,
    stepDecisionsHandle,
    vendorLinksHandle,
    procurementHandle,
    withdrawHandle,
  } = handles;

  register({
    id: "data",
    label: "BOQ & scope",
    toggleBtnId: "toggle_data",
    panelEl: document.getElementById("side_panel"),
    mount: ({ panelEl, toggleBtn }) => {
      if (!panelEl) return null;
      toggleBtn.addEventListener("click", () => {
        panelEl.classList.toggle("visible");
      });
      return null;
    },
  });

  register({
    id: "docs",
    label: "Document Control",
    toggleBtnId: "toggle_docs",
    panelEl: document.getElementById("docs_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      const { mountDocumentControlPanel } = await loadDrawerPanelModules();
      docsHandle.current = mountDocumentControlPanel({
        panelEl,
        toggleBtn,
        getPrefix: providers.getKeyPrefix || stubPrefix,
        onOpenSettings: providers.onOpenSettings || noop,
        onOpenVersions: () => clickToggle("toggle_versions"),
        onOpenComponents: () => clickToggle("toggle_components"),
        onOpenFiles: () => {
          clickToggle("toggle_files");
          filesHandle.current?.refresh?.();
        },
        onAskChat: (prompt = "") => {
          clickToggle("toggle_chat");
          setChatInput(prompt);
        },
        onAddToTray: providers.onAddToTray || noop,
        getCatalogue: providers.getPartsBankCatalogue || undefined,
        getImagesForDoc: providers.getWorkspaceImagesForDoc || undefined,
        onOpenImages: (docId) => {
          clickToggle("toggle_components");
          componentsHandle.current?.focusImagesDoc?.(docId);
        },
      });
      return docsHandle.current;
    },
  });

  register({
    id: "archive",
    label: "Archive",
    toggleBtnId: "toggle_archive",
    panelEl: document.getElementById("archive_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      const { mountArchivePanel } = await loadDrawerPanelModules();
      return mountArchivePanel({
        panelEl,
        toggleBtn,
        onBackToIngest: providers.onBackToIngest || noop,
      });
    },
  });

  register({
    id: "rcd",
    label: "Reference Conditions",
    toggleBtnId: "toggle_rcd",
    panelEl: document.getElementById("rcd_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      const { mountRcdPanel } = await loadDrawerPanelModules();
      return mountRcdPanel({
        panelEl,
        toggleBtn,
        hasRole: providers.hasRole || (() => false),
        getActivePrefix: providers.getKeyPrefix || (() => ""),
      });
    },
  });

  register({
    id: "reuse_galaxy",
    label: "Reuse galaxy",
    toggleBtnId: "toggle_reuse_galaxy",
    panelEl: document.getElementById("reuse_galaxy_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      const { mountReuseGalaxyPanel } = await loadDrawerPanelModules();
      return mountReuseGalaxyPanel({
        panelEl,
        toggleBtn,
        getReuseCatalogueUrl: providers.getReuseCatalogueUrl || (() => ""),
        getPartVendorUrl: providers.getPartVendorUrl || (() => ""),
        getAssemblyCatalogueUrl: providers.getAssemblyCatalogueUrl || (() => ""),
      });
    },
  });

  register({
    id: "ea",
    label: "Release sign-off (founder)",
    hideFromMenu: true,
    toggleBtnId: "toggle_ea",
    panelEl: document.getElementById("ea_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      const { mountEaPanel } = await loadDrawerPanelModules();
      eaHandle.current = mountEaPanel({
        panelEl,
        toggleBtn,
        spine: Boolean(providers.spine),
        getUrls: providers.getEaUrls || (() => ({})),
        getSceneContract: providers.getSceneContract || (() => ({})),
        getWorkspaceSession: providers.getWorkspaceSession || (() => ({})),
        getOrchestratorSnapshot: providers.getOrchestratorSnapshot || (() => ({})),
        onOpenVersions: () => {
          clickToggle("toggle_versions");
          versionsHandle.current?.open?.();
        },
        onOpenDocs: () => {
          clickToggle("toggle_docs");
          docsHandle.current?.refresh?.();
        },
        onOpenFiles: () => {
          clickToggle("toggle_files");
          filesHandle.current?.refresh?.();
        },
        onAskChat: (prompt = "") => {
          clickToggle("toggle_chat");
          setChatInput(prompt);
        },
        onRunSelect: providers.onRunSelect || noop,
        onExecuteLanes: providers.onExecuteLanes || (async () => ({ ok: false })),
        onSignDownload: providers.onSignDownload || (async () => ""),
        canExecute: providers.canExecute || (() => false),
        canApprove: providers.canApprove || (() => false),
        canAdmin: providers.canAdmin || (() => false),
        getKeyPrefix: providers.getKeyPrefix || stubPrefix,
        onSceneSelect: providers.onSceneSelect || noop,
        getEntityCentroid: providers.getEntityCentroid || null,
        onNotify: providers.onNotify || null,
        onHighlightInScene: providers.onHighlightInScene || null,
        mountRegister: providers.mountRegisterCard || null,
      });
      return eaHandle.current;
    },
  });

  register({
    id: "step_decisions",
    label: "STEP Decisions",
    toggleBtnId: "toggle_step_decisions",
    panelEl: document.getElementById("step_decisions_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      const { mountStepDecisionsPanel } = await loadDrawerPanelModules();
      stepDecisionsHandle.current = mountStepDecisionsPanel({
        panelEl,
        toggleBtn,
        getActivePrefix: providers.getKeyPrefix || stubPrefix,
        hasRole: providers.hasRole || (() => false),
        onHighlight: providers.onHighlightInScene || null,
      });
      return stepDecisionsHandle.current;
    },
  });

  register({
    id: "vendor_links",
    label: "Vendor Links",
    toggleBtnId: "toggle_vendor_links",
    panelEl: document.getElementById("vendor_links_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      if (!panelEl) return null;
      const { mountVendorAutolinkPanel } = await loadDrawerPanelModules();
      vendorLinksHandle.current = mountVendorAutolinkPanel({
        panelEl,
        toggleBtn,
        getActivePrefix: providers.getKeyPrefix || stubPrefix,
        hasRole: providers.hasRole || (() => false),
      });
      return vendorLinksHandle.current;
    },
  });

  register({
    id: "factories",
    label: "Factories",
    toggleBtnId: "toggle_factories",
    panelEl: document.getElementById("factories_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      if (!panelEl) return null;
      const { mountFactoryOnboardingPanel } = await loadDrawerPanelModules();
      return mountFactoryOnboardingPanel({
        panelEl,
        toggleBtn,
        hasRole: providers.hasRole || (() => false),
      });
    },
  });

  register({
    id: "outputs",
    label: "Outputs",
    toggleBtnId: "toggle_outputs",
    panelEl: document.getElementById("outputs_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      if (!panelEl) return null;
      const { mountOutputsPanel } = await loadDrawerPanelModules();
      return mountOutputsPanel({
        panelEl,
        toggleBtn,
        getActivePrefix: providers.getKeyPrefix || stubPrefix,
        hasRole: providers.hasRole || (() => false),
      });
    },
  });

  register({
    id: "procurement",
    label: "Purchase Orders",
    toggleBtnId: "toggle_procurement",
    panelEl: document.getElementById("procurement_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      if (!panelEl) return null;
      const { mountProcurementPanel } = await loadDrawerPanelModules();
      procurementHandle.current = mountProcurementPanel({
        panelEl,
        toggleBtn,
        getActivePrefix: providers.getKeyPrefix || stubPrefix,
        hasRole: providers.hasRole || (() => false),
      });
      return procurementHandle.current;
    },
  });

  register({
    id: "cpc_dashboard",
    label: "CPC — retired",
    toggleBtnId: "toggle_cpc_dashboard",
    hideFromMenu: true,
    panelEl: document.getElementById("cpc_dashboard_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      if (!panelEl) return null;
      const { mountCpcDashboardPanel } = await loadDrawerPanelModules();
      return mountCpcDashboardPanel({
        panelEl,
        toggleBtn,
        getActivePrefix: providers.getKeyPrefix || stubPrefix,
      });
    },
  });

  register({
    id: "withdraw",
    label: "Deliverables",
    toggleBtnId: "toggle_withdraw",
    panelEl: document.getElementById("withdraw_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      const { mountWithdrawPanel } = await loadDrawerPanelModules();
      const handle = mountWithdrawPanel(panelEl, {
        getActivePrefix: providers.getKeyPrefix || stubPrefix,
        refreshOrchestrator: () => eaHandle.current?.refreshOrchestratorIfOpen?.(),
        hasRole: providers.hasRole || (() => false),
      });
      withdrawHandle.current = handle;
      toggleBtn.addEventListener("click", () => {
        const panelDiv = document.getElementById("withdraw_panel");
        if (!panelDiv) return;
        panelDiv.classList.toggle("visible");
        if (panelDiv.classList.contains("visible")) {
          handle?.open?.();
        }
      });
      return handle;
    },
  });
}
