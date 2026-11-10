/**
 * S9 / S6 — recommended vendor on the catalog.
 * Existing payload: decision-space entry.payload.recommended_vendor_id.
 * Absent id → paint nothing. Land via focusVendorRow / open_panel vendorId.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { fetchSceneProposals } from "./viewer_climb_propose.js";

/**
 * @param {object[]|null|undefined} entries
 * @returns {string}
 */
export function firstRecommendedVendorId(entries) {
  for (const entry of Array.isArray(entries) ? entries : []) {
    const payload = entry && entry.payload && typeof entry.payload === "object" ? entry.payload : {};
    const id = String(payload.recommended_vendor_id || "").trim();
    if (id) return id;
  }
  return "";
}

/**
 * @param {HTMLElement} host
 * @param {string} vendorId
 * @returns {HTMLElement|null}
 */
export function paintRecommendedVendorFace(host, vendorId) {
  if (!host) return null;
  host.querySelector("[data-recommended-vendor]")?.remove();
  const id = String(vendorId || "").trim();
  if (!id) return null;
  const wrap = host.ownerDocument.createElement("div");
  wrap.dataset.recommendedVendor = id;
  wrap.style.cssText = "margin:4px 0 8px;";
  wrap.appendChild(
    pathwayButton(tr("Recommended vendor →"), { id: "vendor_catalog", vendorId: id }, {
      primary: true,
      next: true,
    }),
  );
  host.appendChild(wrap);
  return wrap;
}

/**
 * @param {{ host: HTMLElement, getPrefix: () => string, fetchImpl?: typeof fetch }} opts
 */
export function attachRecommendedVendorFace({ host, getPrefix, fetchImpl }) {
  async function refresh() {
    const prefix = String(getPrefix ? getPrefix() : "").trim();
    if (!prefix || !host) {
      host?.querySelector("[data-recommended-vendor]")?.remove();
      return;
    }
    const listed = await fetchSceneProposals(prefix, { fetchImpl });
    if (!listed || listed.disabled) {
      host.querySelector("[data-recommended-vendor]")?.remove();
      return;
    }
    paintRecommendedVendorFace(host, firstRecommendedVendorId(listed.entries));
  }
  return { refresh };
}

export default {
  firstRecommendedVendorId,
  paintRecommendedVendorFace,
  attachRecommendedVendorFace,
};
