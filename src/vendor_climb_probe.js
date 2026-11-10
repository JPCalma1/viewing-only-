/**
 * Light probe that feeds vendorClimbState for the planner / Suggested next.
 * Mount once (via bid_context_strip); refreshes on bid + vendor ingest bus events.
 */

import * as eventBus from "./event_bus.js";
import { bidContext, setVendorClimbState } from "./state/stores.js";
import { _listVendors, _resetVendorMeProbeForTests } from "./vendor_catalog_client.js";
import { deriveVendorClimbSnapshot } from "./vendor_climb.js";

const SELF_REG_KEY = "luxon.vendorSelfReg.pending.v1";
let _climbGen = 0;

function _selfRegPending() {
  try {
    return Boolean(
      typeof localStorage !== "undefined" && localStorage.getItem(SELF_REG_KEY),
    );
  } catch {
    return false;
  }
}

function _bidOpen(ctx) {
  if (!ctx || typeof ctx !== "object") return false;
  return Boolean(
    String(ctx.project || "").trim() ||
      String(ctx.bid || "").trim() ||
      String(ctx.keyPrefix || "").trim(),
  );
}

export function buildVendorClimbState(parts = {}) {
  const snap = deriveVendorClimbSnapshot({
    vendors: parts.vendors,
    disabled: parts.disabled,
    selfRegPending: parts.selfRegPending,
    bidOpen: parts.bidOpen,
    hasPartOptions: parts.hasPartOptions,
  });
  return {
    ...snap,
    selfRegPending: Boolean(parts.selfRegPending),
    probedAt: parts.probedAt ?? Date.now(),
    vendorCount: Array.isArray(parts.vendors) ? parts.vendors.length : 0,
  };
}

function _leftoverCatalog(state, hasMore) {
  const r = state?.rungs;
  if (!hasMore || r?.catalog_ingested?.status !== "fail" || r?.identity?.status === "fail") {
    return state;
  }
  const warn = { status: "warning", notes: "More vendors remain — catalog not proven empty." };
  r.catalog_ingested = warn;
  if (r.product_part_links?.status === "fail") r.product_part_links = warn;
  if (r.priced_ready?.status === "fail") r.priced_ready = warn;
  state.status = "warning";
  state.notes = warn.notes;
  return state;
}

export async function refreshVendorClimbState(deps = {}) {
  const my = ++_climbGen;
  const listVendors = deps.listVendors || _listVendors;
  // Lazy chunk import sits inside probeMe so a stale tab (chunk gone after a
  // deploy) degrades to `me = null` below, never an unhandled rejection.
  const probeMe = deps.probeMe || (async () => (await import("./vendor_me_probe.js"))._probeVendorMe());
  const getBid = deps.getBidContext || (() => bidContext.get());
  const stale = () => my !== _climbGen;
  try {
    const listed = await listVendors();
    if (stale()) return null;
    const vendors = Array.isArray(listed?.vendors) ? listed.vendors : [];
    const disabled = Boolean(listed?.disabled);
    const hasMore = Boolean(listed?.has_more);
    let me = null;
    try {
      me = await probeMe();
    } catch {
      me = null;
    }
    if (stale()) return null;
    const state = _leftoverCatalog(
      buildVendorClimbState({
        vendors,
        disabled,
        selfRegPending: _selfRegPending() || Boolean(me?.pending),
        bidOpen: _bidOpen(getBid()),
        hasPartOptions: null,
        probedAt: Date.now(),
      }),
      hasMore,
    );
    setVendorClimbState(state);
    return state;
  } catch (e) {
    if (stale()) return null;
    const state = buildVendorClimbState({
      vendors: [],
      disabled: false,
      selfRegPending: _selfRegPending(),
      bidOpen: _bidOpen(getBid()),
      probedAt: Date.now(),
    });
    state.notes = String(e?.message || e || "Vendor climb probe failed");
    state.status = "warning";
    setVendorClimbState(state);
    return state;
  }
}

let _mounted = false;

/**
 * Idempotent mount — bus-driven refresh; safe to call from bid_context_strip.
 * @param {{ subscribe?: typeof eventBus.subscribe }} [opts]
 * @returns {() => void}
 */
export function mountVendorClimbProbe(opts = {}) {
  if (_mounted) return () => {};
  _mounted = true;
  const subscribe = opts.subscribe || eventBus.subscribe;
  const kick = () => {
    void refreshVendorClimbState();
  };
  kick();
  const unsubs = [
    subscribe("bid:context_changed", kick),
    subscribe("ingest:row_added", (payload) => {
      const src = String(payload?.source || "");
      if (!src || src === "vendor_catalog" || src.includes("vendor")) kick();
    }),
    subscribe("decision:row_added", (payload) => {
      const src = String(payload?.source || "");
      if (src === "vendor_catalog" || src === "vendor_links" || src.includes("vendor")) {
        kick();
      }
    }),
  ];
  return () => {
    _mounted = false;
    for (const u of unsubs) {
      try {
        u();
      } catch {
        /* idempotent */
      }
    }
  };
}

/**
 * Test isolation: unmount the probe and clear the per-session
 * `/v1/vendors/me` unbound cache so a fresh `fetch` mock is always hit.
 */
export function _resetVendorClimbProbeForTests() {
  _mounted = false;
  _climbGen += 1;
  _resetVendorMeProbeForTests();
}
