/**
 * Stamp pack · consume · join with the KING BOQ slice.
 * import() from tuesday_rail_pack_paint / consume — not on the entry graph.
 * Quotes lines · qty by unit. Never a sum. Lab stays lab.
 */

export const BOQ_PACK_PLACE_ATTR = "boq-place";
export const BOQ_PACK_QTY_ATTR = "boq-qty";
export const BOQ_PACK_SOURCE_ATTR = "boq-source";
export const BOQ_PACK_DEST_ATTR = "boq-dest";
export const BOQ_PACK_AS_OF_ATTR = "boq-as-of";
export const BOQ_PACK_LAB_ATTR = "boq-lab";

function _attr(kind, name) {
  return `data-${kind}-volume-${name}`;
}

function _clear(el, kind) {
  for (const name of [
    BOQ_PACK_PLACE_ATTR,
    BOQ_PACK_QTY_ATTR,
    BOQ_PACK_SOURCE_ATTR,
    BOQ_PACK_DEST_ATTR,
    BOQ_PACK_AS_OF_ATTR,
    BOQ_PACK_LAB_ATTR,
  ]) {
    el.removeAttribute(_attr(kind, name));
  }
  return el;
}

export function paintVolumeBoqPack(el, vol, kind) {
  if (!el || !kind) return el;
  const rec = vol && vol.boq_pack && typeof vol.boq_pack === "object" ? vol.boq_pack : {};
  const place = String(rec.place || "").trim();
  const src = String(rec.source || "").trim();
  const dest = String(rec.dest || "").trim();
  const asOf = String(rec.as_of || "").trim();
  const qty = rec.qty && typeof rec.qty === "object" ? rec.qty : {};
  const bits = Object.keys(qty)
    .flatMap((unit) => (Array.isArray(qty[unit]) ? qty[unit] : []).map((q) => `${q} ${unit}`))
    .filter(Boolean);
  if (!place && !bits.length) return _clear(el, kind);
  if (place) el.setAttribute(_attr(kind, BOQ_PACK_PLACE_ATTR), place);
  else el.removeAttribute(_attr(kind, BOQ_PACK_PLACE_ATTR));
  if (bits.length) el.setAttribute(_attr(kind, BOQ_PACK_QTY_ATTR), bits.join(" · "));
  else el.removeAttribute(_attr(kind, BOQ_PACK_QTY_ATTR));
  if (src) el.setAttribute(_attr(kind, BOQ_PACK_SOURCE_ATTR), src);
  else el.removeAttribute(_attr(kind, BOQ_PACK_SOURCE_ATTR));
  if (dest) el.setAttribute(_attr(kind, BOQ_PACK_DEST_ATTR), dest);
  else el.removeAttribute(_attr(kind, BOQ_PACK_DEST_ATTR));
  if (asOf) el.setAttribute(_attr(kind, BOQ_PACK_AS_OF_ATTR), asOf);
  else el.removeAttribute(_attr(kind, BOQ_PACK_AS_OF_ATTR));
  el.setAttribute(_attr(kind, BOQ_PACK_LAB_ATTR), "1");
  return el;
}

export default { paintVolumeBoqPack };
