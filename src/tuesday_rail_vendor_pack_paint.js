/**
 * Stamp pack · consume · join with Accepted KING SKUs.
 * import() from tuesday_rail_pack_paint / consume — not on the entry graph.
 * Authored price per line. Never a total. Lab stays lab.
 */

export const VENDOR_PACK_SKU_ATTR = "vendor-sku";
export const VENDOR_PACK_VENDOR_ATTR = "vendor-id";
export const VENDOR_PACK_PRICE_ATTR = "vendor-price";
export const VENDOR_PACK_AS_OF_ATTR = "vendor-as-of";
export const VENDOR_PACK_STALE_ATTR = "vendor-stale";
export const VENDOR_PACK_LAB_ATTR = "vendor-lab";

function _attr(kind, name) {
  return `data-${kind}-volume-${name}`;
}

function _clear(el, kind) {
  for (const name of [
    VENDOR_PACK_SKU_ATTR,
    VENDOR_PACK_VENDOR_ATTR,
    VENDOR_PACK_PRICE_ATTR,
    VENDOR_PACK_AS_OF_ATTR,
    VENDOR_PACK_STALE_ATTR,
    VENDOR_PACK_LAB_ATTR,
  ]) {
    el.removeAttribute(_attr(kind, name));
  }
  return el;
}

export function paintVolumeVendorPack(el, vol, kind) {
  if (!el || !kind) return el;
  const rec = vol && vol.vendor_pack && typeof vol.vendor_pack === "object" ? vol.vendor_pack : {};
  const rows = Array.isArray(rec.accepted) ? rec.accepted : [];
  const skus = rows.map((r) => String((r && r.sku) || "").trim()).filter(Boolean);
  const vendors = [...new Set(rows.map((r) => String((r && r.vendor_id) || "").trim()).filter(Boolean))];
  const prices = rows.map((r) => String((r && r.unit_price) || "").trim()).filter(Boolean);
  if (!skus.length) return _clear(el, kind);
  el.setAttribute(_attr(kind, VENDOR_PACK_SKU_ATTR), skus.join(" · "));
  if (vendors.length) el.setAttribute(_attr(kind, VENDOR_PACK_VENDOR_ATTR), vendors.join(" · "));
  if (prices.length) el.setAttribute(_attr(kind, VENDOR_PACK_PRICE_ATTR), prices.join(" · "));
  const asOf = String(rec.as_of || "").trim();
  if (asOf) el.setAttribute(_attr(kind, VENDOR_PACK_AS_OF_ATTR), asOf);
  const stale = rows.map((r) => String((r && r.stale) || "").trim()).filter(Boolean);
  if (stale.length) el.setAttribute(_attr(kind, VENDOR_PACK_STALE_ATTR), stale.join(" · "));
  el.setAttribute(_attr(kind, VENDOR_PACK_LAB_ATTR), "1");
  return el;
}

export default { paintVolumeVendorPack };
