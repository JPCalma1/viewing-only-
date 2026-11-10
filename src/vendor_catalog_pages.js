/**
 * Vendor Catalog / Factories list pages — GET /v1/vendors is limit 50, max 200.
 * A first page that looks complete is not the whole catalog.
 */

import { bidScopedFetch } from "./bid_scoped_fetch.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { bidContext } from "./state/stores.js";
import { makeButton } from "./ui/buttons.js";
import { tr } from "./i18n.js";

export const VENDOR_LIST_PAGE = 50;

function _catalogBid() {
  try {
    return selectBidPrefix();
  } catch {
    return "";
  }
}

function _gatewayFetch(path, init = {}) {
  return bidScopedFetch(path, init, _catalogBid);
}

/** One page. Never a silent whole-catalog read. */
export async function listVendorPage(opts = {}) {
  const limit = Math.min(200, Math.max(1, Number(opts.limit) || VENDOR_LIST_PAGE));
  const cursor = String(opts.cursor || "").trim();
  let path = `/v1/vendors?limit=${limit}`;
  if (cursor) path += `&cursor=${encodeURIComponent(cursor)}`;
  const r = await _gatewayFetch(path);
  if (r.status === 404) {
    return { vendors: [], disabled: true, has_more: false, next_cursor: "" };
  }
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  const body = await r.json();
  return {
    vendors: Array.isArray(body?.vendors) ? body.vendors : [],
    disabled: false,
    has_more: Boolean(body?.has_more),
    next_cursor: String(body?.next_cursor || ""),
  };
}

/** One Factories page. 401/403 stay Sign in — never a silent empty catalog. */
export async function listFactoryPage(opts = {}) {
  const limit = Math.min(200, Math.max(1, Number(opts.limit) || VENDOR_LIST_PAGE));
  const cursor = String(opts.cursor || "").trim();
  let path = `/v1/vendors?kind=fabricator&limit=${limit}`;
  if (cursor) path += `&cursor=${encodeURIComponent(cursor)}`;
  const r = await _gatewayFetch(path);
  if (r.status === 404) {
    return { vendors: [], disabled: true, authRequired: false, has_more: false, next_cursor: "" };
  }
  if (r.status === 401 || r.status === 403) {
    return { vendors: [], disabled: false, authRequired: true, has_more: false, next_cursor: "" };
  }
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  const body = await r.json();
  const raw = Array.isArray(body?.vendors) ? body.vendors : [];
  const vendors = raw.filter((v) => {
    const k = String(v?.kind || "").toLowerCase();
    return !k || k === "fabricator";
  });
  return {
    vendors,
    disabled: false,
    authRequired: false,
    has_more: Boolean(body?.has_more),
    next_cursor: String(body?.next_cursor || ""),
  };
}

export function createVendorListPages(listPage = listVendorPage) {
  let vendors = [];
  let nextCursor = "";
  let hasMore = false;
  let disabled = false;
  let authRequired = false;

  function snap() {
    return {
      vendors,
      has_more: hasMore,
      next_cursor: nextCursor,
      disabled,
      authRequired,
    };
  }

  async function apply(page, append) {
    disabled = Boolean(page?.disabled);
    authRequired = Boolean(page?.authRequired);
    if (disabled || authRequired) {
      if (!append) vendors = [];
      hasMore = false;
      nextCursor = "";
      return snap();
    }
    const rows = Array.isArray(page?.vendors) ? page.vendors : [];
    vendors = append ? vendors.concat(rows) : rows;
    hasMore = Boolean(page?.has_more);
    nextCursor = String(page?.next_cursor || "");
    return snap();
  }

  return {
    snap,
    async reset() {
      return apply(await listPage({ limit: VENDOR_LIST_PAGE, cursor: "" }), false);
    },
    async more() {
      if (!hasMore || disabled) return snap();
      return apply(await listPage({ limit: VENDOR_LIST_PAGE, cursor: nextCursor }), true);
    },
  };
}

export function vendorListLeadText(count, hasMore) {
  const n = Number(count) || 0;
  if (hasMore) {
    return tr("{n} vendor(s) on this page — more remain.").replace("{n}", String(n));
  }
  return `${n} vendor(s) · declared master data (read open to all; curate as admin).`;
}

export function appendVendorListLead(host, { count, hasMore, onMore } = {}) {
  if (!host) return;
  const lead = document.createElement("div");
  lead.className = "step-dec-summary";
  lead.textContent = vendorListLeadText(count, hasMore);
  host.appendChild(lead);
  if (!hasMore || typeof onMore !== "function") return;
  const btn = makeButton({
    label: tr("Load more vendors →"),
    variant: "secondary",
    className: "vcat-more",
    onClick: onMore,
  });
  if (!btn) return;
  btn.setAttribute("data-vcat-more", "");
  btn.style.minHeight = "44px";
  host.appendChild(btn);
}

export function factoryListLeadText(count, hasMore) {
  const n = Number(count) || 0;
  if (hasMore) {
    return tr("{n} factor(ies) on this page — more remain.").replace("{n}", String(n));
  }
  return tr("{n} factor(ies) onboarded.").replace("{n}", String(n));
}

export function appendFactoryListLead(host, { count, hasMore, onMore } = {}) {
  if (!host) return;
  const lead = document.createElement("div");
  lead.className = "step-dec-summary";
  lead.textContent = factoryListLeadText(count, hasMore);
  host.appendChild(lead);
  if (!hasMore || typeof onMore !== "function") return;
  const btn = makeButton({
    label: tr("Load more factories →"),
    variant: "secondary",
    className: "fact-more",
    onClick: onMore,
  });
  if (!btn) return;
  btn.setAttribute("data-fact-more", "");
  btn.style.minHeight = "44px";
  host.appendChild(btn);
}
