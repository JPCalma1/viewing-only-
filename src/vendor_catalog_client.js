/**
 * Vendor Catalog gateway client — the `/v1/vendors` + `/v1/vendor-part-options`
 * HTTP calls used by ``vendor_catalog_panel.js``.
 *
 * Split out of ``vendor_catalog_panel.js`` to keep that file within the line
 * budget (the same reason ``vendor_accreditation_ui.js`` is a sibling rather
 * than more code in that file). Pure data-access — no DOM, no rendering.
 */

import { selectBidPrefix } from "./state/prefix_selector.js";
import { bidContext } from "./state/stores.js";

function _catalogBid() {
  try {
    return selectBidPrefix();
  } catch {
    return "";
  }
}

function _gatewayFetch(path, init = {}) {
  // Dynamic so the entry graph, which already imports this client, does not
  // carry the helper. Drawer panels import it statically.
  return import("./bid_scoped_fetch.js").then(({ bidScopedFetch }) =>
    bidScopedFetch(path, init, _catalogBid),
  );
}

/** GET /v1/vendors → { vendors, disabled, has_more }. 404 = flag off. */
export async function _listVendors() {
  const r = await _gatewayFetch("/v1/vendors");
  if (r.status === 404) return { vendors: [], disabled: true, has_more: false };
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  const body = await r.json();
  return {
    vendors: Array.isArray(body?.vendors) ? body.vendors : [],
    disabled: false,
    has_more: Boolean(body?.has_more),
  };
}

/** POST /v1/vendors/factory-match → { matches, disabled }. Advisory FO-3 routing. */
export async function _factoryMatch(requirement) {
  const r = await _gatewayFetch("/v1/vendors/factory-match", {
    method: "POST",
    body: JSON.stringify(requirement),
  });
  if (r.status === 404) return { matches: [], disabled: true };
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  const body = await r.json();
  return { matches: Array.isArray(body?.matches) ? body.matches : [], disabled: false };
}

export async function _getVendor(vendorId) {
  const r = await _gatewayFetch(`/v1/vendors/${encodeURIComponent(vendorId)}`);
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

export async function _partOptions(partTypeId) {
  const r = await _gatewayFetch(`/v1/vendor-part-options/${encodeURIComponent(partTypeId)}`);
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

export async function _deactivate(vendorId) {
  const r = await _gatewayFetch(`/v1/vendors/${encodeURIComponent(vendorId)}/deactivate`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

export async function _unlink(vendorId, sku, partTypeId) {
  const r = await _gatewayFetch(
    `/v1/vendors/${encodeURIComponent(vendorId)}/products/${encodeURIComponent(sku)}/unlink`,
    { method: "POST", body: JSON.stringify({ part_type_id: partTypeId }) },
  );
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

/** POST /v1/vendors — create a vendor master record (admin). */
export async function _createVendor(payload) {
  const r = await _gatewayFetch("/v1/vendors", { method: "POST", body: JSON.stringify(payload) });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

/** POST /v1/vendors/{id}/catalog/ingest — parse inline CSV into the catalogue (admin). */
export async function _ingestCsv(vendorId, csvText, revisionTag) {
  const r = await _gatewayFetch(`/v1/vendors/${encodeURIComponent(vendorId)}/catalog/ingest`, {
    method: "POST",
    body: JSON.stringify({
      csv_text: csvText,
      file_format: "csv",
      provenance: { source: "manual", revision_tag: revisionTag || "" },
    }),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

/**
 * POST /v1/vendors/me/catalog — bound vendor self-uploads price/spec CSV.
 * Requires accreditation provisional|accredited (server authority).
 */
export async function _uploadMyCatalog(csvText, revisionTag) {
  const r = await _gatewayFetch("/v1/vendors/me/catalog", {
    method: "POST",
    body: JSON.stringify({
      csv_text: csvText,
      file_format: "csv",
      provenance: { source: "manual", revision_tag: revisionTag || "" },
    }),
  });
  if (r.status === 404) {
    const detail = await r.text().catch(() => "");
    throw new Error(
      detail || "No vendor linked to this account (or catalog self-service is off).",
    );
  }
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

/**
 * Phase 5: per-session `/v1/vendors/me` 404 cache — the answer is this
 * session's state, not a per-bid state. `_probeVendorMe` lives in
 * vendor_me_probe.js (lazy); this shared flag also feeds self-registration.
 */
let _vendorMeProbeCache = "";

export const _vendorMeProbeCached = () => _vendorMeProbeCache || null;
export const _setVendorMeProbeCache = (r) => (_vendorMeProbeCache = String(r || ""));
export const _resetVendorMeProbeForTests = () => (_vendorMeProbeCache = "");

/**
 * GET /v1/vendors/{id}/precedent-map — cold-start join (P4): declared SKUs ×
 * precedented type demand across the book of work. Best-effort: null on any
 * failure or when the corpus/flag is unavailable (the chip simply stays off).
 */
export async function _precedentMap(vendorId) {
  try {
    const r = await _gatewayFetch(
      `/v1/vendors/${encodeURIComponent(vendorId)}/precedent-map`,
    );
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

/** GET /v1/vendors/{id}/revisions → { revisions: number[] }. */
export async function _listRevisions(vendorId) {
  const r = await _gatewayFetch(
    `/v1/vendors/${encodeURIComponent(vendorId)}/revisions`,
  );
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  const body = await r.json();
  return {
    vendorId: String(body?.vendor_id || vendorId),
    revisions: Array.isArray(body?.revisions) ? body.revisions : [],
  };
}

/** GET /v1/vendors/{id}/revisions/{rev} → prior profile snapshot. */
export async function _getRevision(vendorId, rev) {
  const r = await _gatewayFetch(
    `/v1/vendors/${encodeURIComponent(vendorId)}/revisions/${encodeURIComponent(String(rev))}`,
  );
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

export function _csvList(value) {
  return String(value || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}
