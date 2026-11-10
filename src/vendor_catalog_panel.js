/**
 * Vendor Catalog panel (global master data — "Bring in" group).
 *
 * The browse + curate surface for the global Vendor Catalog
 * (VENDOR_CATALOG_INGEST.md §7.5): each vendor's **declared** products, prices,
 * specs, and product↔part links. Unlike the bid-scoped panels this is **global**
 * master data — it is the same record across every project/bid and survives every
 * publish.
 *
 * Read is open to everyone with gateway access (`GET /v1/vendors`,
 * `GET /v1/vendors/{id}`, and `GET /v1/vendor-part-options/{part_type_id}` are
 * viewer-read), so estimators see real declared prices instead of historical
 * guesses. Mutations are admin-only and the server is the authority:
 *
 *   * `POST /v1/vendors/{id}/deactivate`                 (admin)
 *   * `POST /v1/vendors/{id}/products/{sku}/unlink`      (admin)
 *
 * Per-part price lookup: clicking a product's linked ``part_type_id`` calls the
 * cross-vendor `vendor-part-options` endpoint and lists the declared options
 * cheapest-first — the "what does this part cost across vendors" chip, shown
 * where the part identity actually lives.
 */

import { onSettingsChange } from "./gateway_settings.js";
import { truthChip } from "./truth_chip.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { bidContext } from "./state/stores.js";
import * as eventBus from "./event_bus.js";
import { pathwayButton } from "./pathway_button.js";
import { paintFailStatus } from "./status_pathway.js";
import { paintVendorCatalogFace } from "./vendor_catalog_vacant.js";
import { paintAsk } from "./ui/ask.js";
import { attachClimbStrip } from "./climb_strip.js";
import { attachRecommendedVendorFace } from "./vendor_recommended_face.js";
import { appendStakeholderCircuitFace } from "./stakeholder_circuit_face.js";
import { tr } from "./i18n.js";
import {
  accountBindSection,
  accreditationBadge,
  accreditationSection,
  priceStatusChip,
  productMediaCell,
} from "./vendor_accreditation_ui.js";
import { pegThumb } from "./vendor_peg_thumb.js";
import { stageLabel } from "./factory_match_ui.js";
import {
  _createVendor,
  _csvList,
  _deactivate,
  _getVendor,
  _ingestCsv,
  _partOptions,
  _precedentMap,
  _unlink,
} from "./vendor_catalog_client.js";
import { appendVendorListLead, createVendorListPages } from "./vendor_catalog_pages.js";
import { buildFactoryFinder } from "./vendor_factory_finder.js";
import { buildRevisionsBlock } from "./vendor_catalog_revisions_ui.js";
import { buildEquivalenceBlock } from "./vendor_equivalence_ui.js";
import { mountVendorClimbChip } from "./vendor_climb_chip.js";
import { refreshVendorClimbState } from "./vendor_climb_probe.js";
import { mountFernaneSharepointStrip } from "./fernane_sharepoint_ui.js";
import {
  mountVendorMessageDropsStrip,
  mountVendorQuarantineStrip,
} from "./vendor_quarantine_ui.js";
import { mountVendorDropInboxStrip } from "./vendor_drop_inbox_ui.js";
import { mountVendorOnboardingStrip } from "./vendor_onboarding_strip.js";
import { paintStepDecLuxonPill } from "./step_dec_luxon_pill.js";

import { focusVendorRow } from "./vendor_catalog_focus.js";
export { focusVendorRow };

/** Unlinked SKU count from a vendor list summary (0 when field absent). */
export function unlinkedProductCount(v) {
  return Math.max(0, Number(v?.unlinked_product_count ?? 0) || 0);
}

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

/**
 * Run an (async) action with the button disabled for its duration, so a
 * double-click can't create two vendors or ingest a price list twice.
 * @param {HTMLButtonElement} btn
 * @param {() => unknown} run
 */
async function _guarded(btn, run) {
  if (btn.disabled) return;
  btn.disabled = true;
  try {
    await Promise.resolve(run());
  } finally {
    btn.disabled = false;
  }
}

/** Small pill marking a vendor as a Factory (with onboarding stage) or Supplier. */
function _kindBadge(v) {
  const isFab = String(v.kind || "") === "fabricator";
  const badge = el("span", {
    cls: "vcat-kind-badge",
    text: isFab ? `Factory · ${stageLabel(v.onboarding_stage)}` : "Supplier",
  });
  badge.setAttribute(
    "class",
    `vcat-kind-badge luxon-pill ${isFab ? "luxon-pill--go" : "luxon-pill--idle"}`,
  );
  badge.style.cssText = "margin-left:var(--lux-sp-2)";
  return badge;
}

/** Admin-only collapsible form to create a new vendor master record. */
function buildCreateVendorForm(onCreate) {
  const wrap = el("details", { cls: "vcat-form" });
  wrap.appendChild(el("summary", { text: "+ New vendor" }));
  const idIn = el("input", { cls: "vcat-input", attrs: { type: "text", placeholder: "vendor_id (e.g. acme-steel)" } });
  const nameIn = el("input", { cls: "vcat-input", attrs: { type: "text", placeholder: "Display name (optional)" } });
  const procIn = el("input", { cls: "vcat-input", attrs: { type: "text", placeholder: "Declared processes (comma-separated)" } });
  const matIn = el("input", { cls: "vcat-input", attrs: { type: "text", placeholder: "Declared materials (comma-separated)" } });
  const btn = el("button", { cls: "step-dec-btn step-dec-btn-approve", text: "Create vendor", attrs: { type: "button" } });
  btn.addEventListener("click", () => {
    const vendorId = idIn.value.trim();
    if (!vendorId) return;
    void _guarded(btn, () =>
      onCreate(
        {
          vendor_id: vendorId,
          display_name: nameIn.value.trim(),
          declared_processes: _csvList(procIn.value),
          declared_materials: _csvList(matIn.value),
        },
        () => {
          idIn.value = "";
          nameIn.value = "";
          procIn.value = "";
          matIn.value = "";
          wrap.open = false;
        },
      ),
    );
  });
  wrap.append(idIn, nameIn, procIn, matIn, btn);
  return wrap;
}

/** Admin-only collapsible form to ingest a price/spec CSV for one vendor. */
function buildIngestForm(onIngest) {
  const wrap = el("details", { cls: "vcat-form" });
  wrap.appendChild(el("summary", { text: "Ingest price/spec list (CSV)" }));
  wrap.appendChild(
    el("div", {
      cls: "vcat-form-hint",
      text: "Header row, e.g.: sku,description,unit_price,currency,uom,lead_time_days — unrecognised columns are kept as specs.",
    }),
  );
  const ta = el("textarea", {
    cls: "vcat-textarea",
    attrs: { rows: "6", placeholder: "sku,description,unit_price,uom\nRHS-100,RHS 100x100x6,1250,length" },
  });
  const revIn = el("input", { cls: "vcat-input", attrs: { type: "text", placeholder: "Revision tag (optional, e.g. 2026-Q2)" } });
  const btn = el("button", { cls: "step-dec-btn step-dec-btn-approve", text: "Ingest", attrs: { type: "button" } });
  btn.addEventListener("click", () => {
    const csv = ta.value.trim();
    if (!csv) return;
    void _guarded(btn, () =>
      onIngest(csv, revIn.value.trim(), () => {
        ta.value = "";
      }),
    );
  });
  wrap.append(ta, revIn, btn);
  return wrap;
}

function _money(value, currency) {
  if (value == null || value === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return `${currency || "PHP"} ${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function _statusPill(status) {
  const s = String(status || "").trim().toLowerCase();
  if (s === "active") return { cls: "step-dec-pill step-dec-pill-decided", text: "active" };
  if (s === "inactive" || s === "deactivated") return { cls: "step-dec-pill", text: s };
  return { cls: "step-dec-pill step-dec-pill-proposed", text: s || "—" };
}

function _shortId(id) {
  const s = String(id || "");
  return s.length > 20 ? `${s.slice(0, 17)}…` : s;
}

/** Inline cross-vendor price list for one part_type_id (cheapest-first). */
function renderPartOptions(host, body) {
  host.innerHTML = "";
  const opts = Array.isArray(body?.options) ? body.options : [];
  if (body?.unproven) {
    host.appendChild(el("div", { cls: "vcat-options-unproven", text: String(body.line || "Leftover catalogues not proven unmatched."), attrs: { "data-vcat-options-unproven": "" } }));
  }
  if (!opts.length) {
    if (!body?.unproven) host.appendChild(el("div", { cls: "vcat-options-empty", text: "No declared options for this part." }));
    return;
  }
  for (const o of opts) {
    host.appendChild(
      el("div", { cls: "vcat-option-row" }, [
        pegThumb(o.primary_image_url, { alt: String(o.sku || o.vendor_id || "peg") }),
        el("span", { cls: "vcat-option-price", text: _money(o.unit_price, o.currency) }),
        el("span", { cls: "vcat-option-vendor", text: ` ${o.vendor_id || ""}` }),
        el("code", { text: ` ${o.sku || ""}` }),
        o.uom ? el("span", { cls: "vcat-option-uom", text: ` /${o.uom}` }) : null,
        // Part-file bridge (§7.7): this vendor's servable STEP for the part,
        // if one was attached and geometry-extracted — the payoff moment
        // where "cheapest declared price" also means "here's the model".
        o.step_model_url
          ? el("a", {
              cls: "luxon-pill vcat-step-link",
              text: "⬇ STEP",
              attrs: { href: o.step_model_url, target: "_blank", rel: "noopener", "data-vcat": "" },
            })
          : null,
      ]),
    );
  }
}

function renderProducts(host, detail, opts) {
  const products = Array.isArray(detail?.products) ? detail.products : [];
  const links = detail?.product_links && typeof detail.product_links === "object" ? detail.product_links : {};
  const vendorId = String(detail?.vendor_id || detail?.id || "");

  const meta = el("div", { cls: "vcat-meta" });
  const procs = Array.isArray(detail?.declared_processes) ? detail.declared_processes : [];
  const mats = Array.isArray(detail?.declared_materials) ? detail.declared_materials : [];
  if (procs.length) meta.appendChild(el("span", { cls: "luxon-pill", text: `processes: ${procs.join(", ")}`, attrs: { "data-vcat": "" } }));
  if (mats.length) meta.appendChild(el("span", { cls: "luxon-pill", text: `materials: ${mats.join(", ")}`, attrs: { "data-vcat": "" } }));
  if (detail?.catalog_revision)
    meta.appendChild(el("span", { cls: "luxon-pill", text: `rev ${detail.catalog_revision}`, attrs: { "data-vcat": "" } }));
  if (meta.childNodes.length) host.appendChild(meta);
  if (vendorId) {
    host.appendChild(buildRevisionsBlock(vendorId, detail?.catalog_revision));
    host.appendChild(buildEquivalenceBlock(vendorId)); // RCD_VACUUM.md — what other vendors carry for these items
  }

  if (!products.length) {
    paintVendorCatalogFace(host, {
      does: "No products yet — ingest a price/spec list for this vendor (admin), or use the bound-vendor dashboard upload (#catalog-upload).",
      pathways:
        opts.canAdmin && opts.onIngest
          ? []
          : [
              [tr("Register as vendor →"), { id: "vendor_self_register" }],
              [tr("Open Vendor Links →"), { id: "vendor_links" }],
            ],
    });
    if (opts.canAdmin && opts.onIngest) host.appendChild(buildIngestForm(opts.onIngest));
    return;
  }

  const table = el("table", { cls: "step-dec-table vcat-products" });
  const thead = el("thead");
  const thr = el("tr");
  for (const label of ["SKU", "Description", "Price", "Files", "Lead", "Linked parts"]) {
    thr.appendChild(el("th", { text: label }));
  }
  thead.appendChild(thr);
  table.appendChild(thead);
  const mediaCtx = opts.mediaCtx || { canAdmin: false, vendorId, run: () => {} };

  const tbody = el("tbody");
  for (const p of products) {
    const tr = el("tr");
    tr.appendChild(el("td", {}, [el("code", { text: String(p.sku || "") })]));
    const specKeys = p.specs && typeof p.specs === "object" ? Object.keys(p.specs) : [];
    const descTd = el("td", { text: String(p.description || "") });
    if (specKeys.length) {
      descTd.appendChild(
        el("div", {
          cls: "vcat-specs",
          text: specKeys.slice(0, 4).map((k) => `${k}=${p.specs[k]}`).join(" · "),
        }),
      );
    }
    tr.appendChild(descTd);
    const priceTd = el("td", { text: `${_money(p.unit_price, p.currency)}${p.uom ? ` /${p.uom}` : ""}` });
    const pChip = priceStatusChip(p);
    if (pChip) priceTd.appendChild(pChip);
    const sourceFile = String(p.provenance?.path || "");
    const query = sourceFile.startsWith("vendor-drop/_quarantine/") ? `file_key=${encodeURIComponent(sourceFile)}` : `subject=${encodeURIComponent(`vendor-drop · ${vendorId} · ${p.sku || ""} · price`)}`;
    priceTd.appendChild(truthChip({ prefix: "vendor-drop", path: `/v1/vendor-drop/truth?${query}` }));
    tr.appendChild(priceTd);
    tr.appendChild(el("td", {}, [productMediaCell(p, mediaCtx)]));
    tr.appendChild(el("td", { text: p.lead_time_days != null ? `${p.lead_time_days}d` : "—" }));

    const linkedParts = Array.isArray(links[p.sku]) ? links[p.sku] : [];
    const partsTd = el("td", { cls: "vcat-linked" });
    if (!linkedParts.length) {
      partsTd.appendChild(el("span", { cls: "vcat-unlinked", text: "— (procurable, unlinked)" }));
    } else {
      for (const ptid of linkedParts) {
        const chip = el("span", { cls: "luxon-pill" });
        const priceBtn = el("button", {
          cls: "vcat-part-link",
          text: _shortId(ptid),
          title: `${ptid} — show cross-vendor declared prices`,
          attrs: { type: "button" },
        });
        priceBtn.addEventListener("click", () => opts.onLookup(ptid, chip));
        chip.appendChild(priceBtn);
        // Vendors → procurement seam: draft an RFQ for this part with this
        // vendor prefilled, so a priced/linked part is one click from an order.
        const rfqBtn = el("button", {
          cls: "vcat-part-link",
          text: "RFQ",
          title: "Draft a purchase order for this part",
          attrs: { type: "button" },
        });
        rfqBtn.addEventListener("click", () => {
          try {
            eventBus.publish("request:open_panel", {
              id: "procurement",
              draftLine: {
                vendor_id: vendorId,
                ref_kind: "part_type",
                ref_id: String(ptid),
                description: "",
              },
            });
          } catch {
            /* deep-link is best-effort */
          }
        });
        chip.appendChild(rfqBtn);
        if (opts.canAdmin) {
          const unlinkBtn = el("button", {
            cls: "vcat-unlink-btn",
            text: "×",
            title: "Unlink this product from the part",
            attrs: { type: "button" },
          });
          unlinkBtn.addEventListener("click", () => opts.onUnlink(p.sku, ptid));
          chip.appendChild(unlinkBtn);
        }
        partsTd.appendChild(chip);
      }
    }
    tr.appendChild(partsTd);
    tbody.appendChild(tr);

    // A hidden options row that the price lookup fills in below this product.
    const optRow = el("tr", { cls: "vcat-options-tr", attrs: { hidden: "hidden" } });
    const optCell = el("td", { attrs: { colspan: "6" }, cls: "vcat-options-cell" });
    optRow.appendChild(optCell);
    tbody.appendChild(optRow);
    // Stash for the lookup handler.
    tr._optCell = optCell;
    tr._optRow = optRow;
  }
  table.appendChild(tbody);
  host.appendChild(table);
  if (opts.canAdmin && opts.onIngest) host.appendChild(buildIngestForm(opts.onIngest));
}

/**
 * Mount the Vendor Catalog panel.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl
 * @param {HTMLButtonElement} [opts.toggleBtn]
 * @param {(role: string) => boolean} [opts.hasRole]
 * @returns {{ open(): void, refresh(): Promise<void> }}
 */
export function mountVendorCatalogPanel(opts) {
  const { panelEl, toggleBtn, hasRole, getActivePrefix } = opts;
  if (!panelEl) return { open() {}, refresh: async () => {} };
  panelEl.innerHTML = "";

  // Prefer explicit getter (tests); else live bidContext — avoids growing
  // frozen drawer.js just to thread getActivePrefix.
  function _activePrefix() {
    if (typeof getActivePrefix === "function") {
      const p = String(getActivePrefix() || "").trim();
      if (p) return p;
    }
    try {
      return String(bidContext.get()?.prefix || "").trim();
    } catch {
      return "";
    }
  }

  const pages = createVendorListPages();

  const header = el("div", { cls: "step-dec-header" });
  header.appendChild(el("h4", { text: "Vendors" }));
  panelEl.appendChild(header);
  const climbHost = el("div", { cls: "vcat-climb-host", style: "margin:var(--lux-sp-1, 4px) 0 var(--lux-sp-2, 8px)" });
  panelEl.appendChild(climbHost);
  mountVendorClimbChip(climbHost);
  // Harness map S6: the active bid's climb note beside the vendor climb chip.
  const climbStrip = attachClimbStrip({ host: panelEl, getPrefix: _activePrefix });
  const recommendedFace = attachRecommendedVendorFace({ host: panelEl, getPrefix: _activePrefix });
  panelEl.appendChild(
    el("div", {
      cls: "step-dec-subtitle",
      text:
        "Global vendor master data — declared products, prices, and specs. Curated by admins; " +
        "shared across every bid and survives every publish. Click a linked part to see prices across vendors.",
    }),
  );
  // How vendors participate — a reading on existing doors, never a seat.
  appendStakeholderCircuitFace(panelEl, { kind: "vendor" });
  const fernaneHost = el("div", { cls: "vcat-fernane-host" });
  panelEl.appendChild(fernaneHost);
  // Public quarantine gate (ARRIVALS_TRAY.md) — same panel, no new drawer.
  const quarantineHost = el("div", { cls: "vcat-quarantine-host" });
  panelEl.appendChild(quarantineHost);

  const status = el("div", { cls: "step-dec-status", attrs: { "aria-live": "polite", "aria-atomic": "true" } });
  panelEl.insertBefore(status, climbHost);
  const body = el("div", { cls: "step-dec-body" });
  panelEl.appendChild(body);

  function _setStatus(text, kind = "info") {
    status.textContent = text || "";
    status.dataset.kind = kind;
    if (kind === "error") paintFailStatus(status, "", text);
  }

  const canAdmin = () => (typeof hasRole === "function" ? Boolean(hasRole("admin")) : true);

  function _onCreate(payload, reset) {
    _setStatus(`Creating ${payload.vendor_id}…`);
    _createVendor(payload)
      .then(() => {
        _setStatus(`Vendor "${payload.vendor_id}" created. Expand it to ingest a price list.`, "ok");
        if (typeof reset === "function") reset();
        return refresh();
      })
      .catch((e) => _setStatus(`Create failed: ${e?.message || e}`, "error"));
  }

  async function _lookupInto(detailHost, partTypeId, anchorRow) {
    // Find the options row that follows the product row whose chip was clicked.
    const tr = anchorRow.closest("tr");
    const optRow = tr?._optRow;
    const optCell = tr?._optCell;
    if (!optRow || !optCell) return;
    if (!optRow.hidden && optCell.dataset.ptid === partTypeId) {
      optRow.hidden = true;
      return;
    }
    optCell.innerHTML = "";
    optCell.dataset.ptid = partTypeId;
    optCell.appendChild(el("div", { cls: "vcat-options-loading", text: `Loading prices for ${_shortId(partTypeId)}…` }));
    optRow.hidden = false;
    try {
      const data = await _partOptions(partTypeId);
      renderPartOptions(optCell, data);
    } catch (e) {
      optCell.innerHTML = "";
      paintFailStatus(optCell, "Could not load prices", e);
    }
  }

  async function _expand(vendorId, detailHost, headerRow) {
    if (detailHost.dataset.loaded === "1") {
      detailHost.hidden = !detailHost.hidden;
      headerRow.setAttribute("aria-expanded", String(!detailHost.hidden));
      return;
    }
    detailHost.hidden = false;
    headerRow.setAttribute("aria-expanded", "true");
    // Generation token: a reload or re-open invalidates in-flight side fetches
    // (precedent chip) so a stale response cannot decorate the new tree.
    const gen = String((Number(detailHost.dataset.gen) || 0) + 1);
    detailHost.dataset.gen = gen;
    detailHost.appendChild(el("div", { cls: "vcat-options-loading", text: "Loading…" }));
    try {
      const detail = await _getVendor(vendorId);
      detailHost.innerHTML = "";
      const reload = async () => {
        detailHost.dataset.loaded = "0";
        await _expand(vendorId, detailHost, headerRow);
        detailHost.dataset.loaded = "1";
      };
      const adminCtx = {
        canAdmin: canAdmin(),
        vendorId,
        run: async (fn, okMsg) => {
          _setStatus("Working…");
          try {
            await fn();
            _setStatus(okMsg || "Done.", "ok");
            await reload();
          } catch (e) {
            _setStatus(`Failed: ${e?.message || e}`, "error");
          }
        },
      };
      renderProducts(detailHost, detail, {
        canAdmin: canAdmin(),
        mediaCtx: adminCtx,
        onLookup: (ptid, anchor) => _lookupInto(detailHost, ptid, anchor),
        onUnlink: async (sku, ptid) => {
          _setStatus(`Unlinking ${sku} from ${_shortId(ptid)}…`);
          try {
            await _unlink(vendorId, sku, ptid);
            _setStatus("Unlinked.", "ok");
            try {
              eventBus.publish("decision:row_added", {
                source: "vendor_catalog",
                kind: "unlink",
                vendorId,
                sku,
                partTypeId: ptid,
              });
            } catch {
              /* pulse is best-effort */
            }
            detailHost.dataset.loaded = "0";
            await _expand(vendorId, detailHost, headerRow); // reload detail
            detailHost.dataset.loaded = "1";
          } catch (e) {
            _setStatus(`Failed: ${e?.message || e}`, "error");
          }
        },
        onIngest: async (csvText, revisionTag, reset) => {
          _setStatus("Ingesting price list…");
          try {
            const res = await _ingestCsv(vendorId, csvText, revisionTag);
            const n = Array.isArray(res?.products) ? res.products.length : 0;
            _setStatus(`Ingested — ${n} product(s), rev ${res?.catalog_revision ?? "?"}.`, "ok");
            try {
              eventBus.publish("ingest:row_added", {
                source: "vendor_catalog",
                vendorId,
                productCount: n,
                catalogRevision: res?.catalog_revision ?? null,
              });
            } catch {
              /* pulse is best-effort */
            }
            void refreshVendorClimbState();
            if (typeof reset === "function") reset();
            detailHost.dataset.loaded = "0";
            await _expand(vendorId, detailHost, headerRow); // reload detail with new products
            detailHost.dataset.loaded = "1";
          } catch (e) {
            _setStatus(`Ingest failed: ${e?.message || e}`, "error");
          }
        },
      });
      detailHost.appendChild(accreditationSection(detail, adminCtx));
      const bindBlock = accountBindSection(detail, adminCtx);
      if (bindBlock) detailHost.appendChild(bindBlock);
      // Phase 21 V2 — onboarding & catalog readiness bar on the open vendor.
      mountVendorOnboardingStrip({
        host: detailHost,
        vendorId,
        getActivePrefix: _activePrefix,
      });
      detailHost.dataset.loaded = "1";
      // Cold-start precedent map (P4) — best-effort chip; silent when the
      // corpus walk or flag is unavailable. Matching proposes; Accept gates.
      void _precedentMap(vendorId).then((m) => {
        if (!m || !Number(m.matched_types)) return;
        if (detailHost.dataset.gen !== gen || detailHost.dataset.loaded !== "1") return;
        detailHost.querySelector(".vcat-precedent-chip")?.remove();
        detailHost.prepend(
          el("span", {
            cls: "luxon-pill vcat-precedent-chip",
            text: `${tr("precedent map")}: ${m.matched_types} ${tr("matched types")} · ${m.precedented_types} ${tr("precedented (≥2 bids)")}`,
            attrs: { style: "display:inline-block;width:max-content;margin:var(--lux-sp-1, 4px) 0 var(--lux-sp-2, 8px)", "data-vcat": "" },
          }),
        );
      });
    } catch (e) {
      detailHost.innerHTML = "";
      const empty = el("div", { cls: "vcat-options-empty" });
      paintFailStatus(empty, tr("Could not load vendor"), e);
      detailHost.appendChild(empty);
    }
  }

  function renderVendorList(vendors, more = {}) {
    body.innerHTML = "";
    if (canAdmin()) body.appendChild(buildCreateVendorForm(_onCreate));
    const totalUnlinked = vendors.reduce((n, v) => n + unlinkedProductCount(v), 0);
    appendVendorListLead(body, {
      count: vendors.length,
      hasMore: more.hasMore,
      onMore: more.onMore,
    });
    if (totalUnlinked > 0) {
      const strip = el("div", {
        cls: "step-dec-summary",
        style: "margin-top:var(--lux-sp-2, 8px);margin-bottom:var(--lux-sp-2, 8px)",
      });
      strip.appendChild(
        el("div", {
          text: `${totalUnlinked} ${tr("unlinked SKU(s) — dump is in; link them to published parts next.")}`,
          style: "font-size:var(--lux-fs-xs, 0.8rem);margin-bottom:var(--lux-sp-1, 4px);opacity:0.85",
        }),
      );
      const prefix = _activePrefix();
      if (prefix) {
        strip.appendChild(pathwayButton("Open Vendor Links →", { id: "vendor_links" }));
      } else {
        strip.appendChild(
          el("div", {
            text: tr("Publish / open a bid first so Vendor Links has STEP-library types to match against."),
            style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:0.7;margin-bottom:var(--lux-sp-1, 4px)",
          }),
        );
        strip.appendChild(pathwayButton("Open Versions →", { id: "versions" }));
      }
      body.appendChild(strip);
    }
    body.appendChild(buildFactoryFinder());
    for (const v of vendors) {
      const wrap = el("div", { cls: "vcat-vendor" });
      const pill = _statusPill(v.status);
      const headerRow = el("button", {
        cls: "vcat-vendor-head",
        attrs: {
          type: "button",
          "aria-expanded": "false",
          "data-vendor-row": String(v.vendor_id || ""),
        },
      });
      headerRow.appendChild(el("span", { cls: "vcat-vendor-name", text: v.display_name || v.vendor_id }));
      headerRow.appendChild(el("code", { cls: "vcat-vendor-id", text: String(v.vendor_id || "") }));
      headerRow.appendChild(paintStepDecLuxonPill(pill));
      const unlinked = unlinkedProductCount(v);
      headerRow.appendChild(
        el("span", {
          cls: "vcat-vendor-count",
          text:
            unlinked > 0
              ? `${v.priced_product_count ?? 0}/${v.product_count ?? 0} priced · ${unlinked} unlinked`
              : `${v.priced_product_count ?? 0}/${v.product_count ?? 0} priced`,
        }),
      );
      headerRow.appendChild(_kindBadge(v));
      if (v.accreditation_tier || v.accreditation_status) {
        headerRow.appendChild(accreditationBadge(v));
      }
      wrap.appendChild(headerRow);

      const detailHost = el("div", { cls: "vcat-vendor-detail", attrs: { hidden: "hidden" } });
      headerRow.addEventListener("click", () => _expand(v.vendor_id, detailHost, headerRow));

      if (canAdmin() && String(v.status || "").toLowerCase() === "active") {
        const actions = el("div", { cls: "vcat-vendor-actions" });
        const deact = el("button", {
          cls: "step-dec-btn step-dec-btn-waive",
          text: "Deactivate",
          attrs: { type: "button" },
        });
        paintAsk({
          el: deact,
          label: "Deactivate",
          readyLabel: `Deactivate "${v.display_name || v.vendor_id}"? Click again.`,
          basis: "honest ask",
          onClick: (ev) => ev.stopPropagation(),
          onCommit: async () => {
            _setStatus(`Deactivating ${v.vendor_id}…`);
            try {
              await _deactivate(v.vendor_id);
              _setStatus("Deactivated.", "ok");
              await refresh();
            } catch (e) {
              _setStatus(`Failed: ${e?.message || e}`, "error");
            }
          },
        });
        actions.appendChild(deact);
        wrap.appendChild(actions);
      }

      wrap.appendChild(detailHost);
      body.appendChild(wrap);
    }
    _tryPendingDeepLink();
  }

  // U3-a — Procurement publishes `request:open_panel { id: "vendor_catalog",
  // vendorId, partTypeId? }` from the PO header and from individual PO lines.
  // The shell opens the panel on the same topic; once the vendor list has
  // rendered we land on that vendor's row, and — when the line referenced a
  // linked part — show the cross-vendor declared prices for it up top.
  let _pendingVendorId = "";
  let _pendingPartTypeId = "";
  function _tryPendingDeepLink() {
    // Only consume the part strip once the vendor list is actually in the
    // DOM — a refresh() in flight would wipe a strip prepended too early.
    if (_pendingPartTypeId && body.querySelector(".vcat-vendor")) {
      const ptid = _pendingPartTypeId;
      _pendingPartTypeId = "";
      void _showLineOptionsStrip(ptid);
    }
    if (_pendingVendorId && focusVendorRow(panelEl, _pendingVendorId)) {
      _pendingVendorId = "";
    }
  }
  async function _showLineOptionsStrip(partTypeId) {
    body.querySelector(".vcat-line-options")?.remove();
    const strip = el("div", { cls: "vcat-line-options" });
    strip.appendChild(
      el("div", {
        cls: "vlink-why",
        text: "Cross-vendor declared prices for the PO line you came from:",
      }),
    );
    strip.appendChild(el("code", { cls: "vcat-vendor-id", text: _shortId(partTypeId) }));
    // A deep-linked strip needs its own way out (no dead ends).
    const dismiss = el("button", {
      cls: "vcat-strip-dismiss",
      text: "Dismiss",
      title: "Hide this price strip and browse all vendors",
      attrs: { type: "button", "data-strip-dismiss": "" },
    });
    dismiss.style.cssText =
      "margin-left:var(--lux-sp-2, 8px);background:var(--lux-surface-raised,#1f232b);color:var(--lux-idle-fg,#c5c8cc);border:1px solid var(--lux-idle-border,#3a3f48);border-radius:var(--lux-r-card, 6px);padding:var(--lux-sp-1, 4px) var(--lux-sp-2, 8px);font-size:var(--lux-fs-xs, 0.8rem);cursor:pointer";
    dismiss.addEventListener("click", () => strip.remove());
    strip.appendChild(dismiss);
    const host = el("div");
    strip.appendChild(host);
    body.prepend(strip);
    host.appendChild(el("div", { cls: "vcat-options-loading", text: "Loading…" }));
    try {
      const data = await _partOptions(partTypeId);
      host.innerHTML = "";
      renderPartOptions(host, data);
    } catch (e) {
      host.innerHTML = "";
      host.appendChild(
        el("div", { cls: "vcat-options-empty", text: `Failed: ${e?.message || e}` }),
      );
    }
  }
  eventBus.subscribe("request:open_panel", (p) => {
    if (String(p?.id || p?.panel || "") !== "vendor_catalog") return;
    const vid = String(p?.vendorId || "").trim();
    const ptid = String(p?.partTypeId || "").trim();
    if (!vid && !ptid) return;
    _pendingVendorId = vid;
    _pendingPartTypeId = ptid;
    // Fallback for the "panel already open, list already rendered" path —
    // the renderVendorList hook covers the fresh-open (lazy fetch) path.
    setTimeout(_tryPendingDeepLink, 250);
  });

  async function refresh() {
    climbStrip.refresh();
    recommendedFace.refresh();
    _setStatus("Loading vendors…");
    try {
      const { vendors, disabled, has_more } = await pages.reset();
      if (disabled) {
        body.innerHTML = "";
        paintVendorCatalogFace(body, {
          does: "Vendor Catalog is disabled on this gateway (OPENCLAW_VENDOR_CATALOG_ENABLED).",
          kind: "fault",
          basis: "feature off",
          pathways: [["Open Chat settings →", { id: "chat" }]],
        });
        _setStatus("");
        return;
      }
      if (!vendors.length) {
        body.innerHTML = "";
        if (canAdmin()) body.appendChild(buildCreateVendorForm(_onCreate));
        paintVendorCatalogFace(body, {
          does: canAdmin()
            ? "No vendors yet — create one above, then ingest a price/spec CSV."
            : tr("Admin-ingested price lists. Register as vendor, or ask an admin to ingest. Drawings: Add Files → Live Bid Package."),
          pathways: canAdmin()
            ? [
                [tr("Open Vendor Links →"), { id: "vendor_links" }],
                [tr("Open Live Bid Package →"), { id: "bid_upload" }],
              ]
            : [
                [tr("Register as vendor →"), { id: "vendor_self_register" }],
                [tr("Open Live Bid Package →"), { id: "bid_upload" }],
              ],
        });
        _setStatus("");
        return;
      }
      const paint = (pack) => {
        renderVendorList(pack.vendors, {
          hasMore: pack.has_more,
          onMore: async () => paint(await pages.more()),
        });
      };
      paint({ vendors, has_more });
      _setStatus("");
    } catch (e) {
      if (e?.code === "bid_moved") return;
      body.innerHTML = "";
      _setStatus(`${tr("Could not load vendors")}: ${e?.message || e}`, "error");
    }
  }

  mountFernaneSharepointStrip({
    host: fernaneHost,
    hasRole,
    getActivePrefix: _activePrefix,
    onPulled: () => {
      void refresh();
    },
  });
  mountVendorQuarantineStrip({
    host: quarantineHost,
    hasRole,
    onCommitted: (pack) => {
      const vid = String(pack?.vendorId || "").trim();
      if (vid) _pendingVendorId = vid;
      void refresh();
    },
  });
  // Message drop-ins (sweep 2026-09-01): the main #vendor-drop notes were
  // invisible to employees — read-only list under the file quarantine.
  const messageDropsHost = el("div");
  quarantineHost.parentNode?.insertBefore(messageDropsHost, quarantineHost.nextSibling);
  mountVendorMessageDropsStrip({ host: messageDropsHost, hasRole });
  mountVendorDropInboxStrip({
    afterEl: messageDropsHost,
    hasRole,
    getActivePrefix: _activePrefix,
  });

  let didLoad = false;
  toggleBtn?.addEventListener("click", async () => {
    panelEl.classList.toggle("visible");
    if (panelEl.classList.contains("visible")) {
      didLoad = true;
      await refresh();
    }
  });

  onSettingsChange(() => {
    if (didLoad && panelEl.classList.contains("visible")) {
      void refresh();
    }
  });

  // S12 c4 — vendors are global but their part-type links read per-bid;
  // refetch when the active bid switches while the panel is open.
  subscribeBidContext({
    isVisible: () => panelEl.classList.contains("visible"),
    refresh,
    also: ["ingest:row_added"],
  });

  return {
    open() {
      panelEl.classList.add("visible");
      didLoad = true;
      void refresh();
    },
    refresh,
  };
}
