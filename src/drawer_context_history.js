/**
 * Payload-aware contextual history for drawer navigation (18 §3.3 B2).
 */

import { createBackChip } from "./drawer_back_chip.js";
import { spineStageForDrawerTarget } from "./spine_drawer_nav.js";
import { prefixFromBidContext } from "./active_bid_prefix.js";
import { navWideEnabled, writeAddress } from "./state/address.js";
import { TOPICS } from "./event_topics.js";
import * as eventBus from "./event_bus.js";

const _STAGE = {
  bring_in: "Arrive",
  arrive: "Arrive",
  understand: "Climb",
  climb: "Climb",
  decide: "Decide",
  issue: "Return",
  return: "Return",
};

export function formatWorkTrail(c) {
  if (!c || (!c.panelId && !c.label)) return "";
  const s = _STAGE[String(c.stage || "").toLowerCase()] || "Arrive";
  const v = c.label || c.panelId || "";
  const p = c.payload || {};
  const r = String(p.entity || p.instance_id || p.entry_id || p.orderId || p.vendorId || p.docId || p.row || "").trim();
  return r ? `${s} › ${v} › ${r}` : `${s} › ${v}`;
}

function _paintTrailAndLive(c) {
  const b = typeof document !== "undefined" && document.body;
  if (!b) return;
  const t = formatWorkTrail(c);
  const ensure = (sel, key, attrs) => {
    let el = document.querySelector(sel);
    if (!el) {
      el = document.createElement("div");
      el.dataset[key] = "";
      if (attrs) for (const [k, v] of attrs) el.setAttribute(k, v);
      b.appendChild(el);
    }
    return el;
  };
  const trail = ensure("[data-work-trail]", "workTrail");
  trail.textContent = t;
  trail.hidden = !t;
  ensure("[data-band-live]", "bandLive", [
    ["role", "status"],
    ["aria-live", "polite"],
    ["aria-atomic", "true"],
  ]).textContent = t;
}

export function focusViewHeading(panelEl) {
  const h = panelEl?.querySelector?.("h1, h2, h3, [role='heading'], [data-panel-heading]");
  if (h?.focus) {
    if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
    h.focus({ preventScroll: true });
  }
}

let _activePop = null;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", (e) => _activePop?.(e));
}

export function createDrawerContextHistory({ registry } = {}) {
  let current = null;
  let bidPrefix = "";
  let programmaticOpen = false;

  const contextFor = (panelId, payload = {}) => {
    const id = String(panelId || "").trim();
    return {
      panelId: id,
      label: registry?.get(id)?.label || id,
      payload: { ...payload, id },
      stage: spineStageForDrawerTarget(id),
      bidPrefix,
    };
  };
  const contextFrom = (panelId) =>
    current?.panelId === panelId ? current : contextFor(panelId);
  const announce = (context) => {
    _paintTrailAndLive(context);
    eventBus.publish(TOPICS.NAVIGATION_PANEL_CHANGED, context || {
      panelId: "",
      payload: {},
      stage: null,
      bidPrefix,
    });
  };
  const syncUrl = (ctx, replace) => {
    // NS-191 history writes are opt-in (navWideEnabled, default off): off, opening a panel writes no history.
    if (!ctx?.panelId || !navWideEnabled()) return;
    // NS-191 round 1 (11-09 audit B1): `panel` is written only with a bid prefix;
    // without one the address keeps no panel (a prefix-less panel= would refuse on reload).
    const prefix = ctx.bidPrefix || bidPrefix || "";
    writeAddress(
      {
        prefix: prefix || undefined,
        stage: ctx.stage || "",
        panel: prefix ? ctx.panelId : "",
        entity: ctx.payload?.entity || ctx.payload?.instance_id || "",
      },
      { replace, state: { luxonWork: ctx } },
    );
  };

  const triggerBack = (context) => {
    if (!context?.panelId) return;
    syncUrl(context, true);
    eventBus.publish(TOPICS.REQUEST_OPEN_PANEL, {
      ...context.payload,
      id: context.panelId,
      fromBack: true,
      source: "contextual_back",
      // NS-191 round 1 (11-09 audit B1): the reopened view keeps its own back-chain so
      // a later popstate can rebuild the chip stack and keep going forward.
      back: context.back || null,
    });
  };

  const backChip = createBackChip({ maxDepth: 5, onBack: triggerBack });

  // NS-191 round 1 (11-09 audit B1): popstate drives from the entry the browser
  // landed on (e.state.luxonWork), never from the Back chip — the chip only ever
  // points backwards, so Forward must not click it. The landed entry is reopened
  // with replace semantics (syncUrl inside triggerBack) and the chip stack is
  // rebuilt from the entry's back-chain so Back and Forward both land right.
  const syncChipStack = (ctx) => {
    const chain = [];
    let cur = ctx?.back;
    while (cur?.panelId && chain.length < 5) {
      chain.unshift(cur);
      cur = cur.back;
    }
    backChip.clear();
    for (const c of chain) backChip.push(c);
  };

  _activePop = (e) => {
    if (!navWideEnabled()) return;
    const ctx = e?.state?.luxonWork;
    if (ctx?.panelId) {
      syncChipStack(ctx);
      triggerBack(ctx);
    }
  };

  eventBus.subscribe(TOPICS.BID_CONTEXT_CHANGED, (bid) => {
    const next = prefixFromBidContext(bid);
    if (bidPrefix && next !== bidPrefix) {
      current = null;
      backChip.clear();
      announce(null);
    }
    bidPrefix = next;
  });

  let leaving = "";
  function opened(panelId, payload = {}, fromId = "", fromContext = null) {
    const id = String(panelId || "").trim();
    leaving = "";
    if (!payload.fromBack && fromId && fromId !== id) {
      backChip.push(fromContext || contextFrom(fromId));
    } else if (!payload.fromBack && !fromId) {
      backChip.clear();
    }
    const priorBack = current?.back ?? null;
    current = contextFor(id, payload);
    // NS-191 round 1 (11-09 audit B1): every view remembers the view it was opened
    // from, so popstate can rebuild the chip stack for Back AND Forward. A same-view
    // update keeps the chain it had; a fromBack reopen keeps the back it carried.
    let inherited = null;
    if (!payload.fromBack) {
      if (fromId && fromId === id) inherited = priorBack;
      else inherited = fromContext || (fromId ? contextFrom(fromId) : null);
    }
    current.back = payload.back || inherited || null;
    if (id) syncUrl(current, Boolean(payload.fromBack || fromId === id));
    focusViewHeading(registry?.get(id)?.panelEl);
    announce(current);
  }

  function closed() {
    leaving = "";
    backChip.clear();
    current = null;
    announce(null);
  }

  function watchMenu(menu, openPanelId) {
    menu.addEventListener("click", (e) => {
      if (!programmaticOpen && e.target.closest?.("[data-drawer-toggle]")) leaving = openPanelId();
    }, true);
  }

  function forceOpen(fn) {
    programmaticOpen = true;
    try {
      return fn();
    } finally {
      programmaticOpen = false;
    }
  }

  function bindToggle({ toggleBtn, id, panelEl, openPanelId, closeOtherPanels, syncMenuState, closeDrawer }) {
    let fromId = "", fromContext = null, skip = false, pending = null;
    toggleBtn.addEventListener("click", () => {
      if (programmaticOpen) { skip = true; return; }
      pending = null;
      fromId = leaving || openPanelId();
      leaving = "";
      fromContext = contextFrom(fromId);
      closeOtherPanels(id);
    }, { capture: true });
    toggleBtn.addEventListener("click", () => {
      if (skip) { skip = false; return; }
      const [pId, pCtx] = [fromId, fromContext];
      fromId = "";
      fromContext = null;
      window.setTimeout(() => {
        syncMenuState();
        closeDrawer();
        if (panelEl?.classList?.contains("visible")) opened(id, {}, pId, pCtx);
        else { closed(); pending = [pId, pCtx]; }
      }, 0);
    });
    return () => window.setTimeout(() => {
      if (pending) opened(id, {}, ...pending);
      pending = null;
    }, 0);
  }

  return {
    bindToggle,
    watchMenu,
    capture: contextFrom,
    closed,
    opened,
    forceOpen,
  };
}
