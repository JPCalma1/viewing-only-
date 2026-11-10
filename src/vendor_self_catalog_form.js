/**
 * Bound-vendor self-serve catalog CSV upload (POST /v1/vendors/me/catalog).
 * Mounted on the vendor dashboard — coach #catalog-upload target.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { _uploadMyCatalog } from "./vendor_catalog_client.js";
import { refreshVendorClimbState } from "./vendor_climb_probe.js";
import * as eventBus from "./event_bus.js";

/**
 * @param {{
 *   upload?: typeof _uploadMyCatalog,
 *   onDone?: (profile: object) => void,
 * }} [opts]
 * @returns {HTMLElement}
 */
export function buildSelfCatalogUploadSection(opts = {}) {
  const upload = opts.upload || _uploadMyCatalog;
  const section = document.createElement("div");
  section.className = "vendor-dashboard-section vendor-catalog-upload";
  section.id = "catalog-upload";

  const header = document.createElement("h3");
  header.textContent = tr("Upload price/spec catalog");
  header.style.cssText =
    "margin:0 0 8px 0;font-size:var(--lux-fs-sm, 0.875rem);font-weight:600;color:var(--lux-text,#e8eaed);";
  section.appendChild(header);

  const hint = document.createElement("div");
  hint.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#9aa0a6);margin-bottom:8px;";
  hint.textContent = tr(
    "Paste your CSV (sku, description, unit_price, …). Requires provisional or accredited status. Re-ingest snapshots the prior revision.",
  );
  section.appendChild(hint);

  const ta = document.createElement("textarea");
  ta.className = "vcat-textarea";
  ta.rows = 6;
  ta.placeholder = "sku,description,unit_price,uom\nRHS-100,RHS 100x100x6,1250,length";
  ta.style.cssText = "width:100%;box-sizing:border-box;margin-bottom:6px;";
  section.appendChild(ta);

  const revIn = document.createElement("input");
  revIn.type = "text";
  revIn.className = "vcat-input";
  revIn.placeholder = tr("Revision tag (optional)");
  revIn.style.cssText = "width:100%;box-sizing:border-box;margin-bottom:6px;";
  section.appendChild(revIn);

  const status = document.createElement("div");
  status.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);margin:4px 0 8px;min-height:1.2em;";
  section.appendChild(status);

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "step-dec-btn step-dec-btn-approve";
  btn.textContent = tr("Ingest catalog");
  btn.addEventListener("click", () => {
    const csv = ta.value.trim();
    if (!csv) {
      status.textContent = tr("Paste a CSV price/spec list first.");
      status.style.color = "var(--lux-warn-fg, #f0c674)";
      return;
    }
    btn.disabled = true;
    status.textContent = tr("Uploading…");
    status.style.color = "var(--lux-text-muted, #9aa0a6)";
    void (async () => {
      try {
        const res = await upload(csv, revIn.value.trim());
        const n = Array.isArray(res?.products) ? res.products.length : 0;
        status.textContent = `Ingested — ${n} product(s), rev ${res?.catalog_revision ?? "?"}.`;
        status.style.color = "var(--lux-go-fg, #8fd4a8)";
        ta.value = "";
        try {
          eventBus.publish("ingest:row_added", {
            source: "vendor_catalog",
            vendorId: res?.vendor_id || res?.id || null,
            productCount: n,
            catalogRevision: res?.catalog_revision ?? null,
          });
        } catch {
          /* best-effort */
        }
        void refreshVendorClimbState();
        if (typeof opts.onDone === "function") opts.onDone(res);
      } catch (e) {
        status.textContent = `${tr("Ingest failed")}: ${e?.message || e}`;
        status.style.color = "var(--lux-fail-fg, #f28b82)";
      } finally {
        btn.disabled = false;
      }
    })();
  });
  section.appendChild(btn);

  const pathways = document.createElement("div");
  pathways.style.cssText = "margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;";
  pathways.appendChild(pathwayButton(tr("Open Vendors →"), { id: "vendor_catalog" }));
  pathways.appendChild(pathwayButton(tr("Open Vendor Links →"), { id: "vendor_links" }));
  section.appendChild(pathways);

  return section;
}
