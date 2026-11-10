/**
 * "Who can supply P3 on GUESTROOM KING" — zero-token recital of GET catch.volumes.
 * SKU · fit · basis · file · Catalog door. Unread stays said.
 * Never a price total. Never "the vendor is".
 */
import { lastRuntimeState } from "./runtime_state_face.js";

export const VENDOR_ASKS = Object.freeze([
  "who can supply",
  "sino ang supplier ng",
  "sino supplier ng",
]);

export const VENDOR_NOT_READ_YET =
  "No vendor read yet — open Platform Command; it names the SKUs on the place, their fit, the file, and the Catalog door.";

export const VENDOR_UNREAD = "no vendor read on";

const _KING = new Set(["KING", "GUESTROOM KING"]);

/**
 * @param {string} text
 */
export function matchVendorAsk(text) {
  const t = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
  if (!t) return false;
  if (/\bwho can supply\b/.test(t)) return true;
  if (/\bsino(?: ang)? supplier(?: ng)?\b/.test(t)) return true;
  return false;
}

/**
 * @param {string} text
 */
export function vendorPlaceFromAsk(text) {
  const t = String(text || "")
    .trim()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
  const on = t.match(/\b(?:on|sa)\s+(.+?)\s*$/i);
  if (on) {
    const raw = String(on[1] || "").trim();
    if (!raw || /%/.test(raw)) return "";
    const up = raw.toUpperCase();
    return _KING.has(up) ? "GUESTROOM KING" : up;
  }
  const tail = t.match(/\b(?:supply|supplier(?: ng)?)\s+(.+?)\s*$/i);
  const raw = tail ? String(tail[1] || "").trim() : "";
  if (!raw || /%/.test(raw)) return "";
  const up = raw.toUpperCase();
  if (_KING.has(up)) return "GUESTROOM KING";
  if (up === "CORRIDOR" || up === "BATHROOM") return up;
  return "";
}

/**
 * Exact code token after supply / supplier ng. Never a prefix match.
 * @param {string} text
 */
export function vendorCodeFromAsk(text) {
  const t = String(text || "")
    .trim()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
  const hit = t.match(/\b(?:supply|supplier(?: ng)?)\s+([a-z]{1,8}-?\d+[a-z0-9\-]*)\b/i);
  return hit ? String(hit[1] || "").trim().toUpperCase() : "";
}

function _itemsOn(vendor, code) {
  const rows = Array.isArray(vendor.rows) ? vendor.rows : [];
  const want = String(code || "").trim().toUpperCase();
  const out = [];
  for (const row of rows) {
    if (want && String((row && row.code) || "").trim().toUpperCase() !== want) continue;
    for (const it of Array.isArray(row && row.items) ? row.items : []) {
      const sku = String((it && it.sku) || "").trim();
      if (!sku) continue;
      out.push({
        sku,
        fit: String((it && it.fit) || "").trim(),
        basis: String((it && it.basis) || "").trim(),
      });
    }
  }
  return out;
}

/**
 * SKUs on the named place + fit + basis + file + Catalog door, or the unread line.
 * Empty only when the ask has no place or the GET was never painted.
 * Never a price. Never "the vendor is".
 * @param {(s: string) => string} [tr_]
 * @param {string} [ask]
 */
export function vendorRecital(tr_ = (s) => s, ask = "") {
  const place = vendorPlaceFromAsk(ask);
  if (!place) return "";
  const state = lastRuntimeState();
  const vol = state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
    ? state.catch.volumes
    : null;
  if (!vol) return "";
  const node = (Array.isArray(vol.nodes) ? vol.nodes : []).find(
    (n) => n && String(n.name || "").trim().toUpperCase() === place,
  );
  const vendor = node && node.vendor && typeof node.vendor === "object" ? node.vendor : null;
  const items = vendor ? _itemsOn(vendor, vendorCodeFromAsk(ask)) : [];
  if (!items.length) {
    const want = vendorCodeFromAsk(ask);
    const stamped = vol.vendor_corridor && typeof vol.vendor_corridor === "object" ? vol.vendor_corridor : {};
    const stampedSay = String(stamped.say || "").trim();
    const stampedCode = String(stamped.code || "").trim().toUpperCase();
    if (
      place === "CORRIDOR" &&
      !want &&
      stampedSay &&
      String(stamped.place || "").trim().toUpperCase() === "CORRIDOR" &&
      !/%/.test(stampedSay) &&
      !/\b(?:LAB-P3|KING|total|sum|php)\b/i.test(stampedSay)
    ) {
      return `${tr_("Vendor:")} ${stampedSay} · Catalog`;
    }
    const zeros = (Array.isArray(vendor && vendor.rows) ? vendor.rows : [])
      .filter((row) => {
        const code = String((row && row.code) || "").trim();
        if (!code || (want && code.toUpperCase() !== want)) return false;
        if (!want && stampedCode && code.toUpperCase() !== stampedCode) return false;
        return Number(row.skus || 0) === 0;
      })
      .map((row) => `${String(row.code).trim()} · 0 SKUs`);
    if (zeros.length) {
      const door = String(vendor.door || "Catalog").trim() || "Catalog";
      const line = `${tr_("Vendor:")} ${zeros.join(" · ")} · ${door}`;
      if (/%/.test(line) || /\b(?:total|sum|php|LAB-P3|KING)\b/i.test(line)) return "";
      return line;
    }
    return `${tr_(VENDOR_UNREAD)} ${place}`;
  }
  const bits = [];
  for (const it of items) {
    bits.push(it.sku, it.fit, it.basis);
  }
  const file = String(vendor.file || "").trim();
  const door = String(vendor.door || "Catalog").trim() || "Catalog";
  const line = [...bits, file && file !== "0" ? file : "", door].filter(Boolean).join(" · ");
  if (!line || /%/.test(line)) return "";
  if (/\b(?:total|sum|php)\b/i.test(line)) return "";
  if (/\bthe vendor is\b/i.test(line)) return "";
  return `${tr_("Vendor:")} ${line}`;
}

export default {
  VENDOR_ASKS,
  VENDOR_NOT_READ_YET,
  VENDOR_UNREAD,
  matchVendorAsk,
  vendorPlaceFromAsk,
  vendorCodeFromAsk,
  vendorRecital,
};
