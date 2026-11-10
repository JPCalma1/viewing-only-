/**
 * GPU vendor-drop catalog face — yield on the existing quarantine strip.
 * Draft ≠ live. Omit zeros. No new drawer.
 */

import { tr } from "./i18n.js";
import { slugifyVendorId, VENDOR_ID_RE } from "./vendor_registration.js";

/** Company on the drop → vendor_id the commit API will accept (63-char cap). */
export function suggestCatalogVendorId(company) {
  const slug = slugifyVendorId(company).slice(0, 63);
  return VENDOR_ID_RE.test(slug) ? slug : "";
}

/** @type {{ status?: string, vendorId?: string, skuCount?: number, unreadCount?: number, engine?: string }|null} */
let _last = null;

export function catalogDraftYieldLine(draft) {
  const d = draft && typeof draft === "object" ? draft : {};
  const sku = Number(d.sku_count);
  const unread = Number(d.unread_count);
  const bits = [];
  if (Number.isFinite(sku) && sku > 0) bits.push(tr("{n} SKU proposed").replace("{n}", String(sku)));
  if (Number.isFinite(unread) && unread > 0) bits.push(tr("{n} unread").replace("{n}", String(unread)));
  const engine = String(d.engine || "").trim().toLowerCase();
  if (bits.length && (engine === "gpu" || engine === "cpu")) bits.push(engine.toUpperCase());
  return bits.join(" · ");
}

/** Paid listing ticket — GPU queued. Omit when the draft already read GPU. */
export function catalogTicketYieldLine(ticket, draft) {
  const t = ticket && typeof ticket === "object" ? ticket : {};
  if (String(t.status || "").toLowerCase() !== "queued") return "";
  const engine = String(draft?.engine || "").trim().toLowerCase();
  if (engine === "gpu") return "";
  return tr("Listing ticket paid — GPU queued");
}

export function noteCatalogDrop(src) {
  _last = src && typeof src === "object" ? { ...src } : null;
  return _last;
}

export function lastCatalogDrop() {
  return _last ? { ..._last } : null;
}

export function clearCatalogDrop() {
  _last = null;
}

export default {
  catalogDraftYieldLine,
  catalogTicketYieldLine,
  clearCatalogDrop,
  lastCatalogDrop,
  noteCatalogDrop,
  suggestCatalogVendorId,
};
