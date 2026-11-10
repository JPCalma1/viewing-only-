/** Read projections only. A supplier SKU never becomes a project instance. */
import { prefixFromBidContext } from "./open_stamps.js";
import { pinnedReviewContext } from "./review_preview_face.js";
import { currentAuthEpoch } from "./credential_session.js";

export function libraryContext(ctx, href) {
  const prefix = prefixFromBidContext(ctx);
  const pinned = pinnedReviewContext(href);
  if (pinned) return pinned.prefix === prefix && pinned.run ? pinned : null;
  const run = String(ctx?.computeRunId || "");
  return prefix && run ? { prefix, run, manifest: String(ctx?.manifestUrl || "") } : null;
}

export function libraryScope(ctx, href) {
  return JSON.stringify([prefixFromBidContext(ctx), libraryContext(ctx, href), currentAuthEpoch()]);
}

export function supplyCandidateForCase(entry, item, context) {
  const saved = entry?.payload?.supply_candidate;
  return Boolean(caseBelongsToContext(item, context) && /^supply-[a-f0-9]{32}$/.test(entry?.entry_id || "") &&
    saved?.version === 1 && saved.candidate_id === entry.entry_id && saved.context?.key_prefix === context.prefix &&
    saved.context?.run_id === context.run && saved.context?.case_id === item.case_id &&
    saved.supplier?.vendor_id && saved.supplier?.sku && Number.isInteger(saved.supplier?.catalog_revision) &&
    /^[a-f0-9]{64}$/.test(saved.supplier?.product_sha256 || "") && /^[a-f0-9]{64}$/.test(saved.supplier?.profile_sha256 || ""));
}

export function matchesLibraryQuery(value, query) {
  const text = JSON.stringify(value ?? {}).toLocaleLowerCase();
  return String(query || "").trim().toLocaleLowerCase().split(/\s+/).every((word) => text.includes(word));
}

export function productKey(profile, product) {
  return JSON.stringify([profile.vendor_id, product.sku, profile.catalog_revision ?? null]);
}

export function safeLibraryUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

export function caseBelongsToContext(item, context) {
  return Boolean(context && item?.case_id && item?.identity?.instance_id &&
    item.context?.key_prefix === context.prefix && item.context?.run_id === context.run);
}

export function productsOnPage(profile, query, filter, page = 0) {
  const products = (Array.isArray(profile?.products) ? profile.products : []).filter((item) =>
    matchesLibraryQuery(item, query) &&
    (filter !== "properties" || Object.keys(item.specs || {}).length > 0) &&
    (filter !== "sources" || Boolean(item.provenance?.upload_key || item.media?.length)));
  const pages = Math.max(1, Math.ceil(products.length / 20));
  const current = Math.max(0, Math.min(page, pages - 1));
  return { rows: products.slice(current * 20, (current + 1) * 20), count: products.length, pages, page: current };
}
