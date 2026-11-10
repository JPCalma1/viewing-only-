/**
 * Phase 38 W7 — the vendor self-service door. A bound vendor quotes an RFQ
 * (POST /v1/vendors/me/quotes) and uploads its catalog CSV (POST /v1/vendors/me/catalog)
 * from the mounted "Register vendor" panel. Until W7 both forms lived only on the
 * unmounted vendor dashboard. The server stays the authority: binding and
 * accreditation are checked on every write, and its refusal names the fix.
 *
 * W8: "Your open RFQs" (vendor_rfq_list.js) sits above the quote form; "Quote this RFQ"
 * rebuilds the form with the RFQ id and project path prefilled.
 *
 * Each form loads as its own chunk. A chunk that does not load (a tab opened before a
 * deploy) says so and carries Reload — never an empty slot.
 */

import { tr } from "./i18n.js";

function _reloadNote(slot, reloadPage) {
  const doc = slot.ownerDocument || document;
  const note = doc.createElement("div");
  note.className = "vendor-door-reload";
  note.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);margin:6px 0;";
  note.textContent = tr("This section did not load (the app was updated). Reload the page.");
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "step-dec-btn";
  btn.style.marginLeft = "6px";
  btn.textContent = tr("Reload page");
  btn.addEventListener("click", () => reloadPage());
  note.appendChild(btn);
  slot.replaceChildren(note);
}

async function _fill(slot, load, build, reloadPage) {
  try {
    const mod = await load();
    slot.replaceChildren(build(mod));
  } catch {
    _reloadNote(slot, reloadPage);
  }
}

/**
 * Paint the door into ``host`` for a vendor the server says is bound (GET /v1/vendors/me ok).
 *
 * @param {HTMLElement} host
 * @param {{
 *   profile?: object,
 *   loadQuote?: () => Promise<any>,
 *   loadCatalog?: () => Promise<any>,
 *   loadRfqs?: () => Promise<any>,
 *   fetchRfqs?: () => Promise<object>,
 *   reloadPage?: () => void,
 * }} [opts]
 */
export async function mountVendorSelfServiceDoor(host, opts = {}) {
  const doc = host.ownerDocument || document;
  const loadQuote = opts.loadQuote || (() => import("./vendor_self_quote_form.js"));
  const loadCatalog = opts.loadCatalog || (() => import("./vendor_self_catalog_form.js"));
  const loadRfqs = opts.loadRfqs || (() => import("./vendor_rfq_list.js"));
  const reloadPage = opts.reloadPage || (() => doc.defaultView?.location.reload());

  const box = doc.createElement("div");
  box.className = "vendor-self-service-door";
  const head = doc.createElement("h4");
  head.textContent = tr("Vendor self-service");
  box.appendChild(head);
  const vid = String(opts.profile?.vendor_id || "").trim();
  const intro = doc.createElement("div");
  intro.className = "step-dec-subtitle";
  intro.textContent = vid
    ? `${tr("Signed in as vendor")} ${vid}. ${tr("Quote an RFQ or upload your catalog — both need accreditation by an MDCC admin.")}`
    : tr("Quote an RFQ or upload your catalog — both need accreditation by an MDCC admin.");
  box.appendChild(intro);

  const rfqSlot = doc.createElement("div");
  const quoteSlot = doc.createElement("div");
  const catalogSlot = doc.createElement("div");
  box.append(rfqSlot, quoteSlot, catalogSlot);
  host.replaceChildren(box);

  const quoteFrom = (rfq) => {
    const lines = Array.isArray(rfq?.lines) ? rfq.lines : [];
    const one = lines.length === 1 ? lines[0] : null;
    const prefill = { order_id: rfq?.order_id, key_prefix: rfq?.key_prefix,
      line_id: one?.line_id, description: one?.description, qty: one?.qty };
    void _fill(quoteSlot, loadQuote, (m) => m.buildSelfQuoteSection({ prefill }), reloadPage).then(() => {
      quoteSlot.querySelector('[name="unit_price_php"]')?.focus();
    });
  };

  await Promise.all([
    _fill(rfqSlot, loadRfqs, (m) => m.buildVendorRfqList({ fetchRfqs: opts.fetchRfqs, onQuote: quoteFrom }), reloadPage),
    _fill(quoteSlot, loadQuote, (m) => m.buildSelfQuoteSection(), reloadPage),
    _fill(catalogSlot, loadCatalog, (m) => m.buildSelfCatalogUploadSection(), reloadPage),
  ]);
}

export default { mountVendorSelfServiceDoor };
