/**
 * NS-19 (03 §2.6): Region manager — dock, show, hide with region occupancy enforcement.
 * Publishes layout:slot_changed and layout:refused via event_bus.js.
 * Train 1 ships as a pure leaf under src/layout/ without touching viewer_shell.js.
 */

import { publish } from "../event_bus.js";
import { bindRegionManager } from "./region_dock.js";
import { BANNER_PRIORITY, REGIONS, REGION_IDS, resolveRegionId } from "./regions.js";

export const LAYOUT_SLOT_CHANGED = "layout:slot_changed";
export const LAYOUT_REFUSED = "layout:refused";

const BANNER_RANK = Object.freeze(
  Object.fromEntries(
    BANNER_PRIORITY.map((kind, idx) => [kind, (BANNER_PRIORITY.length - idx) * 10]),
  ),
);

function resolvePriority(region, spec) {
  if (Number.isFinite(Number(spec?.priority))) return Number(spec.priority);
  if (region === "band" && (spec?.kind === "banner" || spec?.slot === "banner")) {
    const bKind = String(spec?.bannerKind || spec?.id || "").trim();
    if (Object.prototype.hasOwnProperty.call(BANNER_RANK, bKind)) return BANNER_RANK[bKind];
  }
  return 0;
}

function insideShoelace(el) {
  let node = el?.parentElement;
  while (node) {
    if (String(node.localName || "").startsWith("sl-")) return true;
    node = node.parentElement;
  }
  return false;
}

function makeRefusal(id, region, holder, reason, fix, extra = {}) {
  const refused = { holder: holder ?? null, reason, fix };
  return { shown: false, id, region, ...refused, refused, ...extra };
}

export function createRegionManager(opts = {}) {
  const busPublish = typeof opts.publish === "function" ? opts.publish : publish;
  const surfaces = new Map();
  const workBackStack = [];

  const visibleEntries = (region) =>
    [...surfaces.values()].filter((e) => e.region === region && e.visible);
  const visibleIds = (region) => visibleEntries(region).map((e) => e.id);

  function syncDomVisibility(entry, isVisible) {
    const el = entry?.el;
    if (!el || typeof el !== "object") return;
    if (entry.useHidden !== false) el.hidden = !isVisible;
    if (entry.openDatasetKey && el.dataset) {
      el.dataset[entry.openDatasetKey] = isVisible ? "1" : "0";
    }
    if (entry.visibleClass && el.classList) {
      el.classList.toggle(entry.visibleClass, Boolean(isVisible));
    }
    if (el.dataset) {
      el.dataset.regionId = entry.region;
      el.dataset.regionVisible = isVisible ? "1" : "0";
    }
  }

  function refuse(id, region, holder, reason, fix, extra = {}) {
    const res = makeRefusal(id, region, holder, reason, fix, extra);
    busPublish(LAYOUT_REFUSED, { id, region, holder: res.holder, reason, fix });
    return res;
  }

  function unmount(id) {
    const key = String(id || "").trim();
    const entry = surfaces.get(key);
    if (!entry) return false;
    const wasVisible = entry.visible;
    entry.visible = false;
    syncDomVisibility(entry, false);
    surfaces.delete(key);
    if (wasVisible) {
      busPublish(LAYOUT_SLOT_CHANGED, {
        region: entry.region,
        id: key,
        action: "unmount",
        occupants: visibleIds(entry.region),
      });
    }
    return true;
  }

  function dock(regionId, spec) {
    const region = resolveRegionId(regionId);
    if (!region || !Object.prototype.hasOwnProperty.call(REGIONS, region)) {
      throw new Error(`dock: unknown region "${regionId}" (valid: ${REGION_IDS.join(", ")})`);
    }
    if (!spec || typeof spec !== "object") throw new Error("dock: spec must be an object");
    const id = String(spec.id || "").trim();
    if (!id) throw new Error("dock: spec.id is required");
    const same = surfaces.get(id);
    if (same && spec.el && same.el === spec.el && same.region === region) {
      return Object.freeze({
        id,
        region,
        kind: same.kind,
        priority: same.priority,
        show: (address) => show(id, address),
        hide: () => hide(id),
        unmount: () => unmount(id),
      });
    }
    if (surfaces.has(id)) unmount(id);

    const entry = {
      id,
      region,
      kind: String(spec.kind || "panel").trim(),
      slot: spec.slot ? String(spec.slot).trim() : null,
      bannerKind: spec.bannerKind ? String(spec.bannerKind).trim() : null,
      priority: resolvePriority(region, spec),
      mount: typeof spec.mount === "function" ? spec.mount : null,
      el: spec.el || null,
      useHidden: spec.useHidden !== undefined ? Boolean(spec.useHidden) : true,
      openDatasetKey: spec.openDatasetKey ? String(spec.openDatasetKey).trim() : null,
      visibleClass: spec.visibleClass ? String(spec.visibleClass).trim() : null,
      visible: false,
      address: null,
      mountResult: null,
    };

    const doc = spec.document || entry.el?.ownerDocument || (typeof document !== "undefined" ? document : null);
    const rootEl = opts.roots?.[region] || doc?.querySelector?.(`[data-lux-region="${region}"]`) || null;
    if (entry.mount && rootEl) {
      entry.mountResult = entry.mount({ container: rootEl, region, id });
    } else if (entry.el && rootEl && entry.el.parentNode !== rootEl && !insideShoelace(entry.el)) {
      rootEl.appendChild(entry.el);
    }

    surfaces.set(id, entry);
    return Object.freeze({
      id,
      region,
      kind: entry.kind,
      priority: entry.priority,
      show: (address) => show(id, address),
      hide: () => hide(id),
      unmount: () => unmount(id),
    });
  }

  function show(id, address = null) {
    const key = String(id || "").trim();
    const entry = surfaces.get(key);
    if (!entry) {
      return refuse(
        key,
        null,
        null,
        "surface_not_docked",
        `Dock "${key}" in a valid region before calling show().`,
      );
    }

    const region = entry.region;
    const regionSpec = REGIONS[region];
    const active = visibleEntries(region).filter((e) => e.id !== key);
    let displacedId = null;

    if (region === "work" || region === "sheet" || regionSpec.replaceOnShow) {
      if (active.length > 0) {
        const prev = active[0];
        prev.visible = false;
        syncDomVisibility(prev, false);
        displacedId = prev.id;
        if (region === "work") workBackStack.push({ id: prev.id, address: prev.address });
      }
    } else if (region === "band") {
      const isBanner = entry.kind === "banner" || entry.slot === "banner";
      if (isBanner) {
        const activeBanner = active.find((e) => e.kind === "banner" || e.slot === "banner");
        if (activeBanner) {
          if (entry.priority > activeBanner.priority) {
            activeBanner.visible = false;
            syncDomVisibility(activeBanner, false);
            displacedId = activeBanner.id;
          } else {
            return refuse(
              key,
              region,
              activeBanner.id,
              "banner_slot_occupied",
              `Dismiss "${activeBanner.id}" before showing "${key}" in band.`,
            );
          }
        }
      } else {
        const conflict = entry.slot ? active.find((e) => e.slot === entry.slot) : null;
        if (conflict || active.length >= regionSpec.maxVisible) {
          const holder = (conflict || active[0]).id;
          return refuse(
            key,
            region,
            holder,
            "region_occupied",
            `Close "${holder}" before showing "${key}" in ${region}.`,
          );
        }
      }
    } else if (region === "canvas") {
      const isChip = entry.kind === "chip" || entry.slot === "corner";
      if (isChip) {
        const chips = active.filter((e) => e.kind === "chip" || e.slot === "corner");
        const maxChips = regionSpec.maxCornerChips || 2;
        if (chips.length >= maxChips) {
          const holder = chips[0].id;
          return refuse(
            key,
            region,
            holder,
            "corner_stack_full",
            `Hide "${holder}" before showing "${key}" in canvas corner stack (max ${maxChips}).`,
            { holders: chips.map((c) => c.id) },
          );
        }
      } else {
        const activeView = active.find((e) => e.kind !== "chip" && e.slot !== "corner");
        if (activeView) {
          return refuse(
            key,
            region,
            activeView.id,
            "region_occupied",
            `Hide "${activeView.id}" before showing "${key}" in canvas.`,
          );
        }
      }
    } else {
      const conflict = entry.slot ? active.find((e) => e.slot === entry.slot) : null;
      if (conflict || active.length >= regionSpec.maxVisible) {
        const holder = (conflict || active[0]).id;
        return refuse(
          key,
          region,
          holder,
          "region_occupied",
          `Close "${holder}" before opening "${key}" in ${region}.`,
        );
      }
    }

    entry.visible = true;
    if (address !== undefined && address !== null) entry.address = String(address);
    syncDomVisibility(entry, true);

    const occupants = visibleIds(region);
    const payload = {
      region,
      id: key,
      action: "show",
      replaced: displacedId,
      address: entry.address,
      occupants,
      ...(region === "work" ? { backStack: [...workBackStack] } : {}),
    };
    busPublish(LAYOUT_SLOT_CHANGED, payload);

    return { shown: true, ...payload };
  }

  function hide(id) {
    const key = String(id || "").trim();
    const entry = surfaces.get(key);
    if (!entry || !entry.visible) {
      return { hidden: false, id: key, region: entry?.region || null };
    }
    entry.visible = false;
    syncDomVisibility(entry, false);
    const occupants = visibleIds(entry.region);
    busPublish(LAYOUT_SLOT_CHANGED, { region: entry.region, id: key, action: "hide", occupants });
    return { hidden: true, id: key, region: entry.region, occupants };
  }

  function popBack() {
    if (workBackStack.length === 0) return null;
    const prev = workBackStack.pop();
    for (const cur of visibleEntries("work")) {
      cur.visible = false;
      syncDomVisibility(cur, false);
    }
    const target = surfaces.get(prev.id);
    if (!target) return null;
    target.visible = true;
    target.address = prev.address;
    syncDomVisibility(target, true);
    const occupants = visibleIds("work");
    const backStack = [...workBackStack];
    busPublish(LAYOUT_SLOT_CHANGED, {
      region: "work",
      id: target.id,
      action: "back",
      address: target.address,
      occupants,
      backStack,
    });
    return { shown: true, id: target.id, region: "work", address: target.address, backStack };
  }

  function getRegionState(regionId) {
    const region = resolveRegionId(regionId);
    if (!region) return null;
    return {
      region,
      spec: REGIONS[region],
      occupants: visibleIds(region),
      docked: [...surfaces.values()].filter((e) => e.region === region).map((e) => e.id),
    };
  }

  const getBackStack = () => [...workBackStack];
  const reset = () => {
    surfaces.clear();
    workBackStack.length = 0;
  };

  return { dock, show, hide, unmount, popBack, getRegionState, getBackStack, reset };
}

const _defaultManager = createRegionManager();
bindRegionManager(_defaultManager);

export const dock = (regionId, spec) => _defaultManager.dock(regionId, spec);
export const show = (id, address = null) => _defaultManager.show(id, address);
export const hide = (id) => _defaultManager.hide(id);
export const unmount = (id) => _defaultManager.unmount(id);
export const popBack = () => _defaultManager.popBack();
export const getRegionState = (regionId) => _defaultManager.getRegionState(regionId);
export const getBackStack = () => _defaultManager.getBackStack();
export const resetRegionManager = () => _defaultManager.reset();
