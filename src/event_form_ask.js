/**
 * "What form is on GUESTROOM KING" — zero-token recital of GET catch.volumes.
 * Form name · source file · lane. Unread stays said. Never a percent.
 */
import { lastRuntimeState } from "./runtime_state_face.js";

export const FORM_ASKS = Object.freeze([
  "what form is on",
  "ano ang form sa",
  "anong form sa",
]);

export const FORM_NOT_READ_YET =
  "No Form read yet — open Platform Command; it names the Form on the place, its file, and its lane.";

export const FORM_UNREAD = "no Form read on";

const _KING = new Set(["KING", "GUESTROOM KING"]);

/**
 * @param {string} text
 */
export function matchFormAsk(text) {
  const t = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
  if (!t) return false;
  if (/\bwhat form is on\b/.test(t)) return true;
  if (/\bano(?:ng)? (?:ang )?form sa\b/.test(t)) return true;
  return false;
}

/**
 * @param {string} text
 */
export function formPlaceFromAsk(text) {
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

/**
 * Form on the named place + its file + lane, or the unread line.
 * Empty only when the ask has no place or the GET was never painted.
 * @param {(s: string) => string} [tr_]
 * @param {string} [ask]
 */
export function formRecital(tr_ = (s) => s, ask = "") {
  const place = formPlaceFromAsk(ask);
  if (!place) return "";
  const state = lastRuntimeState();
  const vol = state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
    ? state.catch.volumes
    : null;
  if (!vol) return "";
  const node = (Array.isArray(vol.nodes) ? vol.nodes : []).find(
    (n) => n && String(n.name || "").trim().toUpperCase() === place,
  );
  const forms = node && Array.isArray(node.forms) ? node.forms : [];
  const named = forms.map((f) => String((f && f.name) || "").trim()).filter((n) => n && n !== "0");
  if (!named.length) {
    return `${tr_(FORM_UNREAD)} ${place}`;
  }
  const quote = vol.form && typeof vol.form === "object" ? vol.form : {};
  const quotePlace = String(quote.place || "").trim().toUpperCase();
  const src = quotePlace === place ? String(quote.source || "").trim() : "";
  const lane = quotePlace === place ? _lane(quote.lane) : "";
  const bits = [named[0], src && src !== "0" ? src : "", lane].filter(Boolean);
  const line = bits.join(" · ");
  if (!line || /%/.test(line)) return "";
  return `${tr_("Form:")} ${line}`;
}

export default { FORM_ASKS, FORM_NOT_READ_YET, FORM_UNREAD, matchFormAsk, formPlaceFromAsk, formRecital };
