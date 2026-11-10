/**
 * "What is the boq on GUESTROOM KING" — zero-token recital of GET catch.volumes.
 * Lines · qty by unit · file · lane. Unread stays said. Never a total.
 */
import { lastRuntimeState } from "./runtime_state_face.js";

export const BOQ_ASKS = Object.freeze([
  "what is the boq on",
  "ano ang boq sa",
  "anong boq sa",
]);

export const BOQ_NOT_READ_YET =
  "No BOQ read yet — open Platform Command; it names the lines on the place, their qty, the file, and the lane.";

export const BOQ_UNREAD = "no BOQ read on";

const _KING = new Set(["KING", "GUESTROOM KING"]);

/**
 * @param {string} text
 */
export function matchBoqAsk(text) {
  const t = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
  if (!t) return false;
  if (/\bwhat is the boq on\b/.test(t)) return true;
  if (/\bano(?:ng)? (?:ang )?boq sa\b/.test(t)) return true;
  return false;
}

/**
 * @param {string} text
 */
export function boqPlaceFromAsk(text) {
  const t = String(text || "")
    .trim()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
  const hit = t.match(/\b(?:on|sa)\s+(.+?)\s*$/i);
  const raw = hit ? String(hit[1] || "").trim() : "";
  if (!raw || /%/.test(raw)) return "";
  const up = raw.toUpperCase();
  return _KING.has(up) ? "GUESTROOM KING" : up;
}

function _lane(raw) {
  const lane = String(raw || "").trim().toLowerCase();
  if (lane === "feed") return "Feed";
  if (lane === "rcd") return "intent";
  if (lane === "return") return "Return";
  return "";
}

function _qtyBits(boq) {
  const joined = Array.isArray(boq.joined) ? boq.joined : [];
  const fromJoin = joined
    .map((row) => {
      const code = String((row && row.code) || "").trim();
      const qty = String((row && row.qty) || "").trim();
      const unit = String((row && row.unit) || "").trim();
      if (!qty || qty === "0") return "";
      return [code, qty, unit].filter(Boolean).join(" ");
    })
    .filter(Boolean);
  if (fromJoin.length) return fromJoin;
  const byUnit = boq.qty && typeof boq.qty === "object" ? boq.qty : {};
  const bits = [];
  for (const [unit, raw] of Object.entries(byUnit)) {
    const list = Array.isArray(raw) ? raw : [];
    for (const qty of list) {
      const n = String(qty || "").trim();
      if (n && n !== "0") bits.push(`${n} ${unit}`.trim());
    }
  }
  return bits;
}

/**
 * BOQ on the named place + qty by unit + file + lane, or the unread line.
 * Empty only when the ask has no place or the GET was never painted.
 * Never a sum.
 * @param {(s: string) => string} [tr_]
 * @param {string} [ask]
 */
export function boqRecital(tr_ = (s) => s, ask = "") {
  const place = boqPlaceFromAsk(ask);
  if (!place) return "";
  const state = lastRuntimeState();
  const vol = state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
    ? state.catch.volumes
    : null;
  if (!vol) return "";
  const node = (Array.isArray(vol.nodes) ? vol.nodes : []).find(
    (n) => n && String(n.name || "").trim().toUpperCase() === place,
  );
  const boq = node && node.boq && typeof node.boq === "object" ? node.boq : null;
  const bits = boq ? _qtyBits(boq) : [];
  if (!bits.length) {
    return `${tr_(BOQ_UNREAD)} ${place}`;
  }
  const pack = vol.boq_pack && typeof vol.boq_pack === "object" ? vol.boq_pack : {};
  const src = String(pack.source || "").trim();
  const lane = _lane(pack.lane) || "Feed";
  const line = [bits.join(" · "), src && src !== "0" ? src : "", lane].filter(Boolean).join(" · ");
  if (!line || /%/.test(line) || /\b(?:total|sum|php)\b/i.test(line)) return "";
  return `${tr_("BOQ:")} ${line}`;
}

export default { BOQ_ASKS, BOQ_NOT_READ_YET, BOQ_UNREAD, matchBoqAsk, boqPlaceFromAsk, boqRecital };
