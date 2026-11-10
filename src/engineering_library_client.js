/** Catalog reads and explicit, audited supplier candidates on the pinned bid. */
import { listVendorPage } from "./vendor_catalog_pages.js";
import { _getVendor } from "./vendor_catalog_client.js";
import { bidScopedFetch } from "./bid_scoped_fetch.js";
import { parseBidPrefixForViewer } from "./versions_bid_helpers.js";

function candidateBase(context) {
  const parts = parseBidPrefixForViewer(context.prefix);
  if (!parts?.project || !parts.bid || parts.bid === "_legacy") throw new Error("Open a named bid in Versions first.");
  return `/v1/projects/${encodeURIComponent(parts.project)}/bids/${encodeURIComponent(parts.bid)}/supply-candidates`;
}

async function candidateRequest(context, path, getPrefix, body, key) {
  const response = await bidScopedFetch(candidateBase(context) + path, {
    method: body ? "POST" : "GET",
    ...(body ? { body: JSON.stringify(body), headers: { "Idempotency-Key": key } } : {}),
  }, getPrefix);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(typeof data.detail === "string" ? data.detail : `Supplier candidate request failed (HTTP ${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return data;
}

export const libraryClient = {
  vendors: listVendorPage,
  vendor: _getVendor,
  candidates(context, caseId, getPrefix) {
    const query = new URLSearchParams({ run: context.run, case_id: caseId });
    return candidateRequest(context, `?${query}`, getPrefix);
  },
  candidate(context, entryId, getPrefix) {
    return candidateRequest(context, `/${encodeURIComponent(entryId)}`, getPrefix);
  },
  saveCandidate(context, item, supplier, getPrefix, key) {
    return candidateRequest(context, "", getPrefix, { run: context.run, case_id: item.case_id,
      vendor_id: supplier.vendor_id, sku: supplier.sku, catalog_revision: supplier.revision }, key);
  },
  assessCandidate(context, item, entryId, getPrefix, key) {
    return candidateRequest(context, `/${encodeURIComponent(entryId)}/evaluate`, getPrefix,
      { run: context.run, case_id: item.case_id }, key);
  },
  reconcileCandidate(context, item, entryId, getPrefix, key) {
    return candidateRequest(context, `/${encodeURIComponent(entryId)}/reconcile`, getPrefix,
      { run: context.run, case_id: item.case_id }, key);
  },
  async cases(context, getPrefix) {
    const parts = parseBidPrefixForViewer(context.prefix);
    if (!parts?.project || !parts.bid || parts.bid === "_legacy") throw new Error("Open a named bid in Versions first.");
    const query = new URLSearchParams({ run: context.run });
    if (context.manifest) query.set("manifest", context.manifest);
    const response = await bidScopedFetch(
      `/v1/projects/${encodeURIComponent(parts.project)}/bids/${encodeURIComponent(parts.bid)}/intent-review?${query}`,
      { method: "GET" }, getPrefix,
    );
    if (!response.ok) throw new Error(`Project evidence unavailable (HTTP ${response.status}).`);
    return response.json();
  },
};
