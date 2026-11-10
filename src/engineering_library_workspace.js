/** Catalog exploration and explicit project candidate actions. Reads never adopt supply. */
import "./engineering_library.css";
import { tr } from "./i18n.js";
import { bidContext } from "./state/stores.js";
import { onSettingsChange } from "./gateway_settings.js";
import { prefixFromBidContext } from "./open_stamps.js";
import { pathwayButton, connectPathwayButton } from "./pathway_button.js";
import { libraryClient } from "./engineering_library_client.js";
import { libraryContext, libraryScope, matchesLibraryQuery, productsOnPage, productKey, caseBelongsToContext } from "./engineering_library_model.js";
import { libraryText as text, libraryButton as button, paintLibraryProduct, paintLibraryCase } from "./engineering_library_detail.js";
import { mountLibrarySupply } from "./engineering_library_supply.js";

function field(host, caption, tag = "input") {
  const label = text(host, "label", tr(caption));
  const control = document.createElement(tag);
  control.setAttribute("aria-label", tr(caption));
  label.append(control);
  return control;
}

export function mountEngineeringLibrary(host, options = {}) {
  const client = options.client || libraryClient;
  const getContext = options.getContext || (() => bidContext.get());
  const getHref = options.getHref || (() => location.href);
  const root = document.createElement("section");
  root.className = "engineering-library";
  root.setAttribute("aria-label", tr("Engineering Library"));
  host.append(root);
  text(root, "h3", tr("Engineering Library"));
  text(root, "p", tr("Explore declared components, then inspect their fit against a pinned project case."));
  const toolbar = text(root, "div", ""); toolbar.className = "elib-toolbar";
  const notice = text(root, "p", ""); notice.setAttribute("role", "status");
  const recovery = text(root, "div", "");
  const contextLabel = text(root, "p", "");
  const catalog = text(root, "section", "");
  const project = text(root, "section", "");
  const detail = text(root, "section", ""); detail.dataset.libraryProduct = "";
  const review = text(root, "section", ""); review.dataset.libraryReview = "";
  let epoch = 0, vendorEpoch = 0, caseEpoch = 0, alive = true, scope = "";
  let profile = null, candidate = null, cases = [], selectedCase = null, productPage = 0;
  let query = "", filter = "all", nextCursor = "", vendors = [];
  let projectLoaded = false;
  let supply = null;

  function context() { return libraryContext(getContext(), getHref()); }
  function valid(token) { return alive && token === epoch && scope === libraryScope(getContext(), getHref()); }
  function tell(message) { notice.textContent = tr(message); }
  function refreshReview() {
    supply?.dispose(); supply = null;
    review.replaceChildren();
    if (selectedCase && caseBelongsToContext(selectedCase, context())) {
      paintLibraryCase(review, selectedCase, candidate);
      const token = epoch, item = selectedCase, supplier = candidate;
      supply = mountLibrarySupply(review, { client, item, supplier, context: context(),
        getPrefix: () => prefixFromBidContext(getContext()),
        isCurrent: () => valid(token) && selectedCase === item && candidate === supplier });
    }
  }
  function reset() {
    epoch += 1; vendorEpoch += 1; caseEpoch += 1; recovery.replaceChildren();
    supply?.dispose(); supply = null;
    scope = libraryScope(getContext(), getHref());
    profile = candidate = selectedCase = null; cases = []; vendors = []; nextCursor = "";
    projectLoaded = false;
    catalog.replaceChildren(); project.replaceChildren(); detail.replaceChildren(); review.replaceChildren();
    const pin = context();
    contextLabel.textContent = pin ? `${pin.prefix} · ${pin.run}` : tr("Open a snapshot in Versions to inspect project engineering cases.");
    tell("Choose a vendor page or load the opened project's cases. Navigation does not start processing.");
  }
  async function currentRead(promise, token, current) {
    try { return await promise; }
    catch (error) { if (valid(token) && current()) throw error; return null; }
  }
  async function task(action) {
    const token = epoch; recovery.replaceChildren();
    try { await action(token); }
    catch (error) {
      if (valid(token)) {
        tell(`${tr("Could not read library records. Retry the read or open Versions.")} ${error.message || error}`);
        if (/401|403|configured|sign in/i.test(String(error.message || error))) recovery.append(connectPathwayButton());
      }
    }
  }

  function paintProducts(host) {
    host.replaceChildren();
    const page = productsOnPage(profile, query, filter, productPage);
    productPage = page.page;
    text(host, "p", `${page.count} · ${tr("matching products in this vendor record")} · ${page.page + 1}/${page.pages}`);
    const results = text(host, "div", ""); results.className = "elib-results";
    for (const product of page.rows) {
      const open = button(results, `${product.sku} · ${product.description || ""}`, () => {
        candidate = { vendor_id: profile.vendor_id, sku: product.sku, revision: profile.catalog_revision };
        paintLibraryProduct(detail, profile, product); refreshReview();
        detail.tabIndex = -1; detail.focus({ preventScroll: true });
      });
      open.dataset.productKey = productKey(profile, product);
    }
    if (!page.count) text(host, "p", tr("No matching products in this vendor record. Change the filter or choose another vendor."));
    const prev = button(host, "Previous products", () => { productPage -= 1; paintProducts(host); });
    const next = button(host, "Next products", () => { productPage += 1; paintProducts(host); });
    prev.disabled = page.page === 0; next.disabled = page.page + 1 >= page.pages;
  }

  async function chooseVendor(id, token) {
    const request = ++vendorEpoch;
    profile = candidate = null; detail.replaceChildren(); refreshReview();
    const products = catalog.querySelector("[data-library-products]");
    products?.replaceChildren(); tell("Reading selected vendor…");
    const result = await currentRead(client.vendor(id), token, () => request === vendorEpoch);
    if (!valid(token) || request !== vendorEpoch) return;
    if (String(result.vendor_id || "") !== id) throw new Error("Vendor identity does not match the requested record.");
    profile = result; query = ""; filter = "all"; productPage = 0;
    const controls = catalog.querySelector("[data-library-product-controls]"); controls.replaceChildren();
    const search = field(controls, "Search this vendor's products and properties"); search.type = "search";
    const select = field(controls, "Evidence filter", "select");
    for (const [value, label] of [["all", "All declared products"], ["properties", "With declared properties"], ["sources", "With source references or files"]]) {
      const opt = text(select, "option", tr(label)); opt.value = value;
    }
    search.addEventListener("input", () => { query = search.value; productPage = 0; paintProducts(products); });
    select.addEventListener("change", () => { filter = select.value; productPage = 0; paintProducts(products); });
    paintProducts(products); tell("Catalog loaded. Supplier declarations are not engineering approval.");
  }

  async function loadVendors(cursor = "") {
    await task(async (token) => {
      const request = ++vendorEpoch;
      tell("Reading vendor page…");
      const page = await currentRead(client.vendors({ limit: 50, cursor }), token, () => request === vendorEpoch);
      if (!valid(token) || request !== vendorEpoch) return;
      catalog.replaceChildren(); profile = candidate = null; detail.replaceChildren(); refreshReview();
      vendors = page.vendors || []; nextCursor = page.next_cursor || "";
      if (page.disabled) { tell("Vendor catalog is unavailable. Open Vendors for setup."); return; }
      text(catalog, "h4", tr("Declared vendor components"));
      text(catalog, "p", tr("Search covers this vendor page. Choose a vendor to search its products; other catalogs are not scanned."));
      const search = field(catalog, "Filter vendors on this page"); search.type = "search";
      const select = field(catalog, "Choose vendor", "select");
      const fill = () => {
        select.replaceChildren(); const blank = text(select, "option", tr("Choose vendor")); blank.value = "";
        for (const vendor of vendors.filter((v) => matchesLibraryQuery(v, search.value))) {
          const opt = text(select, "option", vendor.display_name || vendor.vendor_id); opt.value = vendor.vendor_id;
        }
      };
      search.addEventListener("input", () => {
        vendorEpoch += 1; profile = candidate = null; detail.replaceChildren(); refreshReview();
        catalog.querySelector("[data-library-product-controls]").replaceChildren();
        catalog.querySelector("[data-library-products]").replaceChildren(); fill();
      }); fill();
      select.addEventListener("change", () => {
        vendorEpoch += 1; profile = candidate = null; detail.replaceChildren(); refreshReview();
        catalog.querySelector("[data-library-product-controls]").replaceChildren();
        catalog.querySelector("[data-library-products]").replaceChildren();
        if (select.value) void task((t) => chooseVendor(select.value, t));
      });
      const more = button(catalog, "Next vendor page", () => loadVendors(nextCursor));
      more.disabled = !page.has_more || !nextCursor;
      if (page.has_more && !nextCursor) text(catalog, "p", tr("More vendors remain, but the server supplied no next cursor. Refresh the first page."));
      const controls = text(catalog, "div", ""); controls.dataset.libraryProductControls = "";
      const products = text(catalog, "section", ""); products.dataset.libraryProducts = "";
      tell(vendors.length ? "Vendor page loaded." : "No vendors on this page. Open Vendors to add declared catalog records.");
    });
  }

  function paintCases(gaps) {
    project.replaceChildren(); text(project, "h4", tr("Opened project cases"));
    text(project, "p", tr("Only cases returned for this pinned snapshot are shown. Missing or limited evidence is not a complete project library."));
    if (gaps.length) text(project, "p", gaps.join("; "));
    const search = field(project, "Search loaded project cases and properties"); search.type = "search";
    const select = field(project, "Choose exact project instance", "select");
    function fill() {
      select.replaceChildren(); const blank = text(select, "option", tr("Choose exact project instance")); blank.value = "";
      for (const item of cases.filter((c) => matchesLibraryQuery(c, search.value))) {
        const opt = text(select, "option", `${item.identity.instance_id} · ${item.entry_id || item.case_id}`); opt.value = item.case_id;
      }
    }
    search.addEventListener("input", () => { selectedCase = null; refreshReview(); fill(); }); fill();
    select.addEventListener("change", () => { selectedCase = cases.find((c) => c.case_id === select.value) || null; refreshReview(); });
    if (!cases.length) {
      text(project, "p", tr("No pinned engineering cases were returned. Inspect this snapshot in Versions; no project case has been invented."));
      project.append(pathwayButton("Open Versions", { id: "versions" }));
    }
  }

  async function loadCases() {
    await task(async (token) => {
      const pin = context();
      if (!pin) { tell("Open a snapshot in Versions to inspect project engineering cases."); return; }
      const request = ++caseEpoch; tell("Reading pinned project cases…");
      selectedCase = null; cases = []; project.replaceChildren(); review.replaceChildren();
      const reading = await currentRead(client.cases(pin, () => prefixFromBidContext(getContext())), token, () => request === caseEpoch);
      if (!valid(token) || request !== caseEpoch) return;
      const library = reading.library;
      const received = library?.version === 1 && Array.isArray(library.cases) ? library.cases : [];
      cases = received.filter((c) => caseBelongsToContext(c, pin));
      const gaps = [...(library?.gaps || []), ...(reading.gaps || []).map((g) => g.code || String(g))];
      if (cases.length !== received.length) gaps.push("case_context_mismatch");
      if (library?.version !== 1) gaps.push("library_contract_unavailable");
      paintCases(gaps); projectLoaded = true;
      tell("Project cases loaded from the pinned run. Choose an exact instance to inspect its basis.");
    });
  }

  button(toolbar, "Refresh first vendor page", () => loadVendors());
  button(toolbar, "Load opened project cases", loadCases);
  toolbar.append(pathwayButton("Open Versions", { id: "versions" }));
  reset();
  const changed = () => { if (alive && scope !== libraryScope(getContext(), getHref())) reset(); };
  const unsub = options.subscribe ? options.subscribe(reset) : bidContext.listen(changed);
  const unsubSettings = options.subscribe ? null : onSettingsChange(reset);
  window.addEventListener("popstate", changed);
  return {
    refresh: () => { reset(); return loadVendors(); },
    loadCases,
    dispose() { alive = false; epoch += 1; supply?.dispose(); unsub?.(); if (typeof unsubSettings === "function") unsubSettings(); window.removeEventListener("popstate", changed); root.remove(); },
    get state() { return { projectLoaded, cases: cases.length }; },
  };
}
