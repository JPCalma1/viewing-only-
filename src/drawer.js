// AEP AI viewer drawer — single "More" button hosting every legacy panel
// without touching the legacy panel files (charter:
// app/docs/UI_AND_ENGINE_SPRINT.md §2–3). Each legacy `mountXxxPanel(...)`
// gets a manufactured toggleBtn; the flyout renders those same buttons, so
// clicking a menu entry runs the legacy mount's own toggle — no duplicate
// logic. `notify(...)` passes through for panels upgraded off console.error.
// §5 acceptance: every legacy panel stays reachable from the flyout.

import { forceOpenDrawerEntry } from "./drawer_force_open.js";
import { createDrawerContextHistory } from "./drawer_context_history.js";
import { attachLazyMount } from "./drawer_lazy_mount.js";
import { registerDefaultDrawerPanels } from "./drawer_panel_registry.js";
import { tr } from "./i18n.js";
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";
import {
  SOS_DRAWER_GROUPS,
  SOS_MENU_LAUNCHER_TITLE,
  applySosMenuChrome,
} from "./sos_menu_map.js";

// Menu IA groups — SOS-reconciled contract lives in sos_menu_map.js.
export const DRAWER_GROUPS = SOS_DRAWER_GROUPS;

// Flyout group → spine stage ("Help & AI" is not a spine stage).
export const GROUP_TITLE_TO_STAGE = Object.freeze({
  "Bring in": "bring_in",
  Understand: "understand",
  Decide: "decide",
  "Issue · Platform Command": "issue",
});
const DRAWER_STYLE_ID = "luxon-drawer-styles";
const DRAWER_CSS = `.luxon-drawer-launcher,.luxon-drawer-flyout{font-size:var(--lux-fs-xs,0.8rem);color:#e8eaed}.luxon-drawer-launcher{position:relative;z-index:110;background:#2a2d35;border:1px solid #3a3f48;border-radius:6px;padding:.35rem .7rem;cursor:pointer;display:inline-flex;align-items:center;gap:.35rem}.luxon-drawer-launcher[aria-expanded="true"],.luxon-drawer-flyout button.is-active{background:#1f4f8a;border-color:#4a90e2}.luxon-drawer-flyout{position:absolute;top:100%;right:0;z-index:111;margin-top:.35rem;min-width:220px;background:#14161cfa;border:1px solid #2c2f36;border-radius:6px;padding:.45rem;display:none;flex-direction:column;gap:.15rem;max-height:70vh;overflow-y:auto}.luxon-drawer-group{font-weight:600;text-transform:uppercase;color:#7a818c;padding:.4rem .6rem}body.has-disclaimer-banner:not(.has-spine) .luxon-drawer-flyout{margin-top:2.6rem}.luxon-drawer-flyout[data-open="true"]{display:flex}.luxon-drawer-flyout button{display:flex;align-items:center;width:100%;min-height:1.9rem;background:none;color:inherit;border:1px solid transparent;border-radius:4px;padding:.3rem .5rem;font:inherit;cursor:pointer}.luxon-drawer-flyout button:hover:not(.is-active){background:#2a2d35;border-color:#4d6ea8}.luxon-drawer-flyout button[data-drawer-reload]{min-height:44px;border-color:#4d6ea8}`;

function _ensureDrawerStyles() {
  if (document.getElementById(DRAWER_STYLE_ID)) return;
  const styleEl = document.createElement("style");
  styleEl.id = DRAWER_STYLE_ID;
  styleEl.textContent = DRAWER_CSS;
  document.head.appendChild(styleEl);
}

/**
 * Mount the legacy-panel drawer.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.container — the shell's `drawer` region.
 * @param {object}      opts.host      — shell host (for `notify()` etc).
 * @param {object}      opts.providers — callbacks the legacy panels need.
 *
 * The `providers` shape mirrors the call sites that lived in the old
 * `main.js`. Every field is optional; legacy panels degrade gracefully
 * when a callback is omitted.
 *
 * @returns {{
 *   register: (entry: object) => void,
 *   unregister: (id: string) => void,
 *   open: () => void,
 *   close: () => void,
 *   listIds: () => string[],
 * }}
 */
export function mountDrawer({ container, host, providers = {}, onNavigate, reloadPage = () => container.ownerDocument.defaultView?.location.reload() } = {}) {
  if (!(container instanceof HTMLElement)) throw new Error("mountDrawer: container must be an HTMLElement");
  void import("./process_wait_persist.js");
  _ensureDrawerStyles();

  const launcher = document.createElement("button");
  launcher.type = "button";
  launcher.className = "luxon-drawer-launcher";
  launcher.setAttribute("aria-expanded", "false");
  launcher.setAttribute("aria-haspopup", "menu");
  launcher.setAttribute("aria-label", tr("Menu"));
  launcher.title = tr(SOS_MENU_LAUNCHER_TITLE);
  launcher.innerHTML = `<span aria-hidden="true">≡</span><span>${tr("Menu")}</span>`;

  const flyout = document.createElement("div");
  flyout.className = "luxon-drawer-flyout";
  flyout.setAttribute("role", "menu");
  flyout.dataset.open = "false";

  const hiddenHost = document.createElement("div");
  hiddenHost.className = "luxon-drawer-hidden-host";
  hiddenHost.hidden = true;

  const wrap = document.createElement("div");
  wrap.style.position = "relative";
  wrap.style.zIndex = "120";
  wrap.append(launcher, flyout);
  container.append(wrap, hiddenHost);

  function _dismissOpenLegacyPanels() {
    if (typeof p.dismissLegacyPanels === "function") return p.dismissLegacyPanels();
    for (const el of document.getElementById("luxon_legacy_panels")?.querySelectorAll(".visible") || []) {
      el.classList.remove("visible");
    }
  }

  const setOpen = (v) => {
    flyout.dataset.open = v;
    launcher.setAttribute("aria-expanded", v);
  };
  function open() {
    void import("./drawer_navigation_tools.js").then(({ openDrawerNavigation }) => openDrawerNavigation({ flyout, launcher, close, tr })).catch(() => {});
    setOpen("true");
  }
  const close = () => setOpen("false");

  function handleEscape() {
    if (flyout.dataset.open === "true") {
      close();
      return true;
    }
    const openEntry = registry.get(_openPanelId());
    if (openEntry) {
      openEntry.panelEl.classList.remove("visible");
      contextHistory.closed();
      return true;
    }
    return false;
  }
  let ignoreOutsideClick = false;
  launcher.addEventListener("click", (e) => {
    e.stopPropagation();
    ignoreOutsideClick = true;
    if (flyout.dataset.open === "true") close();
    else open();
    window.setTimeout(() => { ignoreOutsideClick = false; }, 0);
  });
  document.addEventListener("click", (e) => {
    if (!ignoreOutsideClick && flyout.dataset.open === "true" && !wrap.contains(e.target)) close();
  });
  document.addEventListener("keydown", (e) => {
    if (wrap.isConnected && e.key === "Escape" && !e.defaultPrevented && handleEscape()) e.preventDefault();
  });

  const registry = new Map(); // id -> { toggleBtn, menuItem, mountResult, panelEl, label }

  /** A registered panel element that is currently showing (`.visible`). */
  const _shows = (el) => el instanceof HTMLElement && el.classList.contains("visible");

  function _syncMenuState() {
    for (const entry of registry.values()) {
      const active = _shows(entry.panelEl);
      entry.toggleBtn.classList.toggle("is-active", active);
      entry.toggleBtn.setAttribute("aria-current", String(active));
    }
  }

  function _closeOtherPanels(currentId) {
    for (const [id, entry] of registry) {
      if (id !== currentId && _shows(entry.panelEl)) entry.panelEl.classList.remove("visible");
    }
  }

  /**
   * Id of the first registered panel whose element passes `shows` — by
   * default the one currently showing (`.visible`) — or "".
   */
  function _openPanelId(shows = _shows) {
    for (const [id, { panelEl }] of registry) {
      if (panelEl instanceof HTMLElement && shows(panelEl)) return id;
    }
    return "";
  }

  const contextHistory = createDrawerContextHistory({ registry });
  contextHistory.watchMenu(flyout, () => _openPanelId());

  function _restoreFocusToLauncher(row) {
    const active = document.activeElement;
    if (!active || active === document.body || row.panelEl.contains(active)) {
      row.opener?.focus();
      if (document.activeElement === active) launcher.focus();
    }
    row.opener = null;
  }

  function register(entry) {
    const id = String(entry?.id || "").trim();
    if (!id) throw new Error("drawer.register: entry.id is required");
    if (registry.has(id)) {
      host?.notify?.("warning", `drawer: ignoring duplicate registration for "${id}"`);
      return;
    }
    const label = String(entry.label || id);
    const panelEl = typeof entry.panelEl === "string" ? document.getElementById(entry.panelEl) : entry.panelEl || null;
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    if (entry.toggleBtnId) toggleBtn.id = entry.toggleBtnId;
    toggleBtn.dataset.drawerToggle = id;
    toggleBtn.setAttribute("role", "menuitem");
    toggleBtn.textContent = tr(label);
    if (panelEl instanceof HTMLElement && panelEl.id) toggleBtn.setAttribute("data-drawer-panel", `#${panelEl.id}`);
    const hideFromMenu = Boolean(entry.hideFromMenu);
    (hideFromMenu ? hiddenHost : flyout).appendChild(toggleBtn);

    const row = { toggleBtn, label, mountResult: null, panelEl, panelObserver: null, hideFromMenu };
    attachLazyMount(row, {
      mount: entry.mount,
      panelEl,
      toggleBtn,
      host,
      onMountError: (err) => {
        host?.notify?.("error", `drawer: panel "${id}" failed to mount: ${err?.message || err}`, { panelId: id, error: err });
        if (!row.recovery) {
          const recovery = document.createElement("div");
          recovery.className = "luxon-drawer-recovery";
          const retry = document.createElement("button");
          retry.type = "button";
          retry.dataset.drawerReload = id;
          retry.setAttribute("role", "menuitem");
          retry.textContent = tr("Reload to retry →");
          retry.addEventListener("click", reloadPage);
          recovery.append(tr("This panel could not load. Reload the page to try again."), retry);
          row.recovery = recovery;
        }
        (flyout.querySelector(".luxon-drawer-items") || flyout).prepend(row.recovery);
        open();
      },
      onFirstAsyncOpen: () => {
        row.recovery?.remove();
        row.recovery = null;
        contextHistory.forceOpen(() => forceOpenDrawerEntry(row, { drawerId: id, onNavigate, closeOtherPanels: _closeOtherPanels }));
        _syncMenuState();
        row.openedAfterMount?.();
      },
    });

    if (typeof onNavigate === "function") {
      toggleBtn.addEventListener("click", () => { try { onNavigate(id); } catch {} }, { capture: true });
    }

    row.openedAfterMount = contextHistory.bindToggle({
      toggleBtn, id, panelEl,
      openPanelId: _openPanelId,
      closeOtherPanels: _closeOtherPanels,
      syncMenuState: _syncMenuState,
      closeDrawer: () => { if (!row.recovery) close(); },
    });

    if (panelEl instanceof HTMLElement && typeof MutationObserver !== "undefined") {
      let wasVisible = panelEl.classList.contains("visible");
      row.panelObserver = new MutationObserver(() => {
        _syncMenuState();
        const nowVisible = panelEl.classList.contains("visible");
        if (wasVisible && !nowVisible) _restoreFocusToLauncher(row);
        wasVisible = nowVisible;
      });
      row.panelObserver.observe(panelEl, { attributes: true, attributeFilter: ["class"] });
    }

    registry.set(id, row);
    _syncMenuState();
  }

  function unregister(id) {
    const entry = registry.get(id);
    if (!entry) return false;
    try { (entry.mountResult?.unmount || entry.mountResult?.destroy)?.call(entry.mountResult); } catch {}
    entry.recovery?.remove();
    entry.panelObserver?.disconnect?.();
    entry.toggleBtn.remove();
    registry.delete(id);
    _syncMenuState();
    return true;
  }

  const listIds = () => Array.from(registry.keys());
  const p = providers || {};
  const handles = registerDefaultDrawerPanels({ register, p, clickToggle: _clickToggle, setChatInput: _setChatInput });
  if (p.helpOpenByDefault) registry.get("help")?.ensureMounted?.();
  let advancedPending = typeof handles.advanced?.then === "function";
  if (advancedPending) {
    const settle = () => { advancedPending = false; };
    handles.advanced.then(settle, settle);
  }

  function _clickToggle(toggleBtnId) {
    const btn = flyout.querySelector(`#${CSS.escape(toggleBtnId)}`);
    if (btn instanceof HTMLElement) btn.click();
  }

  function _relayoutFlyout() {
    for (const header of flyout.querySelectorAll(".luxon-drawer-group")) header.remove();
    const placed = new Set();
    for (const group of DRAWER_GROUPS) {
      const ids = group.ids.filter((id) => registry.get(id)?.toggleBtn);
      if (!ids.length) continue;
      const header = document.createElement("div");
      header.className = "luxon-drawer-group";
      header.setAttribute("role", "presentation");
      header.textContent = tr(group.title);
      if (group.hint) header.title = tr(group.hint);
      flyout.appendChild(header);
      for (const id of ids) {
        flyout.appendChild(registry.get(id).toggleBtn);
        placed.add(id);
      }
    }
    for (const [id, entry] of registry) {
      if (!placed.has(id) && entry.toggleBtn && !entry.hideFromMenu) flyout.appendChild(entry.toggleBtn);
    }
    applySosMenuChrome(flyout, tr);
  }

  const ALIAS_TO_DRAWER = {
    proposals: "ea",
    orchestrator: "ea",
    run_governance: "ea",
    bid: "bid_upload",
    deliverables: "withdraw",
    vendors: "vendor_catalog",
    platform_command: "manufacturing",
    formed_formless: "data",
    boq: "data",
    parts_bank: "components",
    step_library: "components",
    components_schedule: "components",
    document_control: "docs",
  };
  const _drawerIdFor = (id) => ALIAS_TO_DRAWER[id] || id;

  function openPanel(target, opts = {}) {
    const id = String(target || "").trim().toLowerCase();
    if (!id) return false;
    if (advancedPending && id !== "ingest" && id !== "param" && !registry.has(_drawerIdFor(id))) {
      return handles.advanced.then(() => openPanel(target, opts), () => false);
    }
    const opener = document.activeElement;
    const fromId = _openPanelId() || _openPanelId((el) => el.contains(opener));
    const fromContext = contextHistory.capture(fromId);
    _dismissOpenLegacyPanels();

    if (id === "ingest" || id === "param") {
      const region = document.querySelector(`[data-shell-region="${id}"]`);
      if (region instanceof HTMLElement) {
        try { onNavigate?.(id); } catch {}
        region.focus({ preventScroll: true });
        scrollIntoViewRespectingMotion(region, { block: "nearest" });
      }
      if (region) contextHistory.opened(id, opts, fromId, fromContext);
      close();
      return Boolean(region);
    }

    const drawerId = _drawerIdFor(id);
    const entry = registry.get(drawerId);
    if (!entry?.toggleBtn) return false;
    entry.opener = opener;

    const finishOpen = () => {
      entry.recovery?.remove();
      entry.recovery = null;
      if (drawerId === "versions") entry.mountResult?.wantProject?.(opts.project);
      contextHistory.forceOpen(() => {
        forceOpenDrawerEntry(entry, { drawerId, onNavigate, closeOtherPanels: _closeOtherPanels });
      });
      _syncMenuState();
      if (drawerId === "ea") {
        const section = (id === "proposals" ? "proposals" : id === "orchestrator" || id === "run_governance" ? "orchestrator" : String(opts.eaSection || "").trim());
        if (section) handles.ea.current?.openSection?.(section, opts);
      }
      contextHistory.opened(drawerId, opts, fromId, fromContext);
      close();
      return true;
    };

    const ready = entry.ensureMounted?.();
    return typeof ready?.then === "function" ? ready.then(finishOpen) : finishOpen();
  }

  function _setChatInput(prompt) {
    const input = prompt && document.getElementById("chat_panel")?.querySelector(".llm-input");
    if (input instanceof HTMLTextAreaElement || input instanceof HTMLInputElement) {
      input.value = prompt;
      input.focus();
    }
  }

  _relayoutFlyout();
  handles.advanced?.then?.(_relayoutFlyout);
  // expose handles for the small data-fan-out cases composers depend on
  return {
    register,
    unregister,
    open,
    close,
    handleEscape,
    openPanel,
    listIds,
    handles,
  };
}
