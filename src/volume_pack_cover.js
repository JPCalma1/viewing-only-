/**
 * L9 — pack KING cover line a QS reads first. Pure.
 * room · N lines · Accepted SKU or none · as of · lab.
 * CSV bytes stay the mill's. Never a sum or a %.
 */
import { tr } from "./i18n.js";
import { clipVolumeReaderLine, VOLUME_AS_OF, VOLUME_AS_OF_UNREAD } from "./volume_reader.js";

export const PACK_COVER_LAB = "{place} (lab)";
export const PACK_COVER_LINES = "{n} lines";
export const PACK_COVER_LINES_UNREAD = "lines unread";
export const PACK_COVER_SKU = "Accepted SKU {sku}";
export const PACK_COVER_SKU_NONE = "Accepted SKU none";

function _bit(value) {
  return String(value ?? "").trim();
}

function _fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => _bit(vars[key]));
}

function _volumes(state) {
  if (!state || typeof state !== "object") return null;
  const catchBlock = state.catch && typeof state.catch === "object" ? state.catch : null;
  if (catchBlock && catchBlock.volumes && typeof catchBlock.volumes === "object") {
    return catchBlock.volumes;
  }
  if (state.volumes && typeof state.volumes === "object") return state.volumes;
  return null;
}

function _place(vol) {
  const boq = vol && vol.boq_pack && typeof vol.boq_pack === "object" ? vol.boq_pack : {};
  const vendor = vol && vol.vendor_pack && typeof vol.vendor_pack === "object" ? vol.vendor_pack : {};
  const named = _bit(boq.place || vendor.place);
  if (named) return named;
  const nodes = vol && Array.isArray(vol.nodes) ? vol.nodes : [];
  const king = nodes.find((n) => _bit(n && n.name).toUpperCase() === "GUESTROOM KING");
  return _bit(king && king.name);
}

function _lines(vol) {
  const boq = vol && vol.boq_pack && typeof vol.boq_pack === "object" ? vol.boq_pack : null;
  if (!boq || !Object.prototype.hasOwnProperty.call(boq, "lines_n")) return "";
  const n = _bit(boq.lines_n);
  if (!n || /%/.test(n)) return "";
  return n;
}

function _skus(vol) {
  const vendor = vol && vol.vendor_pack && typeof vol.vendor_pack === "object" ? vol.vendor_pack : {};
  const rows = Array.isArray(vendor.accepted) ? vendor.accepted : [];
  const seen = [];
  for (const row of rows) {
    const sku = _bit(row && row.sku);
    if (!sku || /%/.test(sku) || seen.includes(sku)) continue;
    seen.push(sku);
  }
  return seen;
}

function _asOf(vol) {
  const catchIssue = vol && vol.issue && typeof vol.issue === "object" ? vol.issue : {};
  const boq = vol && vol.boq_pack && typeof vol.boq_pack === "object" ? vol.boq_pack : {};
  const vendor = vol && vol.vendor_pack && typeof vol.vendor_pack === "object" ? vol.vendor_pack : {};
  const rev = _bit(boq.as_of || vendor.as_of || catchIssue.as_of);
  return rev && !/%/.test(rev) ? rev : "";
}

function _hasPack(vol) {
  const boq = vol && vol.boq_pack && typeof vol.boq_pack === "object" ? vol.boq_pack : null;
  const vendor = vol && vol.vendor_pack && typeof vol.vendor_pack === "object" ? vol.vendor_pack : null;
  return Boolean(boq || vendor);
}

/**
 * @param {object|null|undefined} state
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function volumePackCoverLine(state, tr_ = tr) {
  const vol = _volumes(state);
  const place = _place(vol);
  if (!place || /%/.test(place) || !_hasPack(vol)) return "";
  const n = _lines(vol);
  const skus = _skus(vol);
  const skuBit = skus.length
    ? _fill(tr_(PACK_COVER_SKU), { sku: skus.join(" · ") })
    : tr_(PACK_COVER_SKU_NONE);
  const rev = _asOf(vol);
  const bits = [
    _fill(tr_(PACK_COVER_LAB), { place }),
    n ? _fill(tr_(PACK_COVER_LINES), { n }) : tr_(PACK_COVER_LINES_UNREAD),
    skuBit,
    rev ? _fill(tr_(VOLUME_AS_OF), { rev }) : tr_(VOLUME_AS_OF_UNREAD),
  ];
  const line = bits.join(" · ");
  if (/%/.test(line)) return "";
  return clipVolumeReaderLine(line, tr_);
}

export default { volumePackCoverLine, PACK_COVER_SKU_NONE };
