/**
 * Default drawer-panel registrations (TARGET_STATE P5 T3).
 *
 * Eight labels stay on this file: Help, Chat, Bid Upload, Versions, Files,
 * STEP library, Loop Monitor, and Decision Space. Panels past those eight
 * register from drawer_panel_advanced.js and open from More panels.
 * Every legacy mount*Panel is import()ed on first open.
 */

import { loadDrawerPanelModules } from "./drawer_panel_load.js";
import { registerVendorCatalogDrawer } from "./vendor_catalog_drawer.js";
import { registerVendorSelfRegisterDrawer } from "./vendor_self_register_drawer.js";
import { registerLiveBoardDrawer } from "./live_board_drawer.js";
import { registerManufacturingDashboardDrawer } from "./manufacturing_dashboard_drawer.js";
import { registerOnmDrawer } from "./onm_drawer.js";

/**
 * @param {{
 *   register: (entry: object) => void,
 *   p: object,
 *   clickToggle: (toggleBtnId: string) => void,
 *   setChatInput: (prompt: string) => void,
 * }} opts
 * @returns {{
 *   docs: { current: object|null },
 *   versions: { current: object|null },
 *   files: { current: object|null },
 *   ea: { current: object|null },
 *   step_decisions: { current: object|null },
 *   vendor_links: { current: object|null },
 *   procurement: { current: object|null },
 *   withdraw: { current: object|null },
 * }}
 */
export function registerDefaultDrawerPanels({ register, p, clickToggle, setChatInput }) {
  const noop = () => {};
  const stubPrefix = () => "";
  const providers = p || {};

  const docsHandle = { current: null };
  const versionsHandle = { current: null };
  const filesHandle = { current: null };
  const componentsHandle = { current: null };
  const eaHandle = { current: null };
  const stepDecisionsHandle = { current: null };
  const vendorLinksHandle = { current: null };
  const procurementHandle = { current: null };
  const decisionSpaceHandle = { current: null };
  const withdrawHandle = { current: null };

  register({
    id: "help",
    label: "Help & Organization Manual",
    toggleBtnId: "toggle_help",
    panelEl: document.getElementById("help_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      const { mountHelpPanel } = await loadDrawerPanelModules();
      return mountHelpPanel({
        panelEl,
        toggleBtn,
        openByDefault: Boolean(providers.helpOpenByDefault),
        isSignedIn: providers.isSignedIn,
        manualHref: providers.manualHref,
      });
    },
  });

  register({
    id: "chat",
    label: "Chat",
    toggleBtnId: "toggle_chat",
    panelEl: document.getElementById("chat_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      const { mountLLMPanel } = await loadDrawerPanelModules();
      return mountLLMPanel({
        panelEl,
        toggleBtn,
        getContext: async () =>
          providers.getLLMContext ? providers.getLLMContext() : {},
      });
    },
  });

  register({
    id: "bid_upload",
    label: "Bid Upload",
    toggleBtnId: "toggle_bid_upload",
    panelEl: document.getElementById("bid_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      const { mountBidUploadPanel } = await loadDrawerPanelModules();
      return mountBidUploadPanel({
        panelEl,
        toggleBtn,
        onBackToIngest: providers.onBackToIngest || noop,
        getWorkspaceSessionId: providers.getWorkspaceSessionId || (() => ""),
        onOrchestratorStarted: providers.onOrchestratorStarted || noop,
        workspacePull: providers.workspacePull,
      });
    },
  });

  register({
    id: "versions",
    label: "Versions",
    toggleBtnId: "toggle_versions",
    panelEl: document.getElementById("versions_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      const { mountVersionsPanel } = await loadDrawerPanelModules();
      versionsHandle.current = mountVersionsPanel({
        panelEl,
        toggleBtn,
        getCurrentPrefix: providers.getKeyPrefix || stubPrefix,
        onOpenSettings: providers.onOpenSettings || noop,
        onOpenAddFiles: providers.onOpenAddFiles || noop,
      });
      return versionsHandle.current;
    },
  });

  register({
    id: "files",
    label: "Files",
    toggleBtnId: "toggle_files",
    panelEl: document.getElementById("files_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      const { mountFilesPanel } = await loadDrawerPanelModules();
      filesHandle.current = mountFilesPanel({
        panelEl,
        toggleBtn,
        getCurrentPrefix: providers.getKeyPrefix || stubPrefix,
        onOpenSettings: providers.onOpenSettings || noop,
        onOpenAddFiles: providers.onOpenAddFiles || noop,
        onSignDownload: providers.onSignDownload || (async () => ""),
      });
      return filesHandle.current;
    },
  });

  register({
    id: "components",
    label: "STEP library",
    toggleBtnId: "toggle_components",
    panelEl: document.getElementById("components_panel"),
    mount: async ({ panelEl, toggleBtn, host }) => {
      const { mountComponentsPanel } = await loadDrawerPanelModules();
      componentsHandle.current = mountComponentsPanel({
        panelEl,
        toggleBtn,
        getComponentsUrl: providers.getComponentsUrl || (() => ""),
        getProductionScheduleUrl: providers.getProductionScheduleUrl || (() => ""),
        onOpenDocs: () => {
          clickToggle("toggle_docs");
          docsHandle.current?.refresh?.();
        },
        onOpenVersions: () => {
          clickToggle("toggle_versions");
          versionsHandle.current?.open?.();
        },
        onOpenEa: () => clickToggle("toggle_ea"),
        onAskChat: (prompt = "") => {
          clickToggle("toggle_chat");
          setChatInput(prompt);
        },
        onRowSelect: providers.onComponentsRowSelect || noop,
        onAddToTray: providers.onAddToTray || noop,
        discoverImages: providers.discoverWorkspaceImages,
        resolveThumb: providers.resolveWorkspaceImageThumb,
        onOpenImagePicker: providers.onOpenImagePicker,
        onUseImageInBuild: providers.onUseImageInBuild,
        notify: (kind, msg, meta) => host?.notify?.(kind, msg, meta),
      });
      return componentsHandle.current;
    },
  });

  register({
    id: "loop_monitor",
    label: "Loop Monitor",
    toggleBtnId: "toggle_loop_monitor",
    panelEl: document.getElementById("loop_monitor_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      if (!panelEl) return null;
      const { mountLoopMonitorPanel } = await loadDrawerPanelModules();
      return mountLoopMonitorPanel({
        panelEl,
        toggleBtn,
        getActivePrefix: providers.getKeyPrefix || stubPrefix,
        getAssemblyCatalogueUrl: providers.getAssemblyCatalogueUrl || (() => ""),
      });
    },
  });

  register({
    id: "decision_space",
    label: "Decision Space · Runtime loop",
    toggleBtnId: "toggle_decision_space",
    panelEl: document.getElementById("decision_space_panel"),
    mount: async ({ panelEl, toggleBtn }) => {
      if (!panelEl) return null;
      const { mountDecisionSpacePanel } = await loadDrawerPanelModules();
      decisionSpaceHandle.current = mountDecisionSpacePanel({
        panelEl,
        toggleBtn,
        getActivePrefix: providers.getKeyPrefix || stubPrefix,
        hasRole: providers.hasRole || (() => false),
      });
      return decisionSpaceHandle.current;
    },
  });

  registerVendorCatalogDrawer(register, providers);
  registerVendorSelfRegisterDrawer(register, providers);
  registerLiveBoardDrawer(register, providers);
  registerManufacturingDashboardDrawer(register, providers);
  registerOnmDrawer(register, providers);

  const advanced = import("./drawer_panel_advanced.js").then((mod) => {
    mod.registerAdvancedDrawerPanels({
      register,
      providers,
      clickToggle,
      setChatInput,
      noop,
      stubPrefix,
      handles: {
        docsHandle,
        filesHandle,
        componentsHandle,
        versionsHandle,
        eaHandle,
        stepDecisionsHandle,
        vendorLinksHandle,
        procurementHandle,
        withdrawHandle,
      },
    });
  });

  return {
    docs: docsHandle,
    versions: versionsHandle,
    files: filesHandle,
    ea: eaHandle,
    step_decisions: stepDecisionsHandle,
    vendor_links: vendorLinksHandle,
    procurement: procurementHandle,
    withdraw: withdrawHandle,
    advanced,
  };
}
