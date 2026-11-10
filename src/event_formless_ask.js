/**
 * "What formless is on GUESTROOM KING" — zero-token recital of GET catch.volumes.
 * Formless name from the last GET. Unread stays said. Never a percent.
 */
import { lastRuntimeState } from "./runtime_state_face.js";

export const FORMLESS_ASKS = Object.freeze([
  "what formless is on",
  "ano ang formless sa",
  "anong formless sa",
]);

export const FORMLESS_NOT_READ_YET =
  "No Formless read yet — open Platform Command; it names the Formless on the place.";

export const FORMLESS_UNREAD = "no Formless read on";
export const FORMLESS_LABEL = "Formless:";

const _KING = new Set(["KING", "GUESTROOM KING"]);

/**
 * @param {string} text
 */
export function matchFormlessAsk(text) {
  const t = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
  if (!t) return false;
  if (/\bwhat formless is on\b/.test(t)) return true;
  if (/\bano(?:ng)? (?:ang )?formless sa\b/.test(t)) return true;
  return false;
}

/**
 * @param {string} text
 */
export function formlessPlaceFromAsk(text) {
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

/**
 * Formless on the named place, or the unread line.
 * Empty only when the ask has no place or the GET was never painted.
 * Never invents a file or a qty.
 * @param {(s: string) => string} [tr_]
 * @param {string} [ask]
 */
export function formlessRecital(tr_ = (s) => s, ask = "") {
  const place = formlessPlaceFromAsk(ask);
  if (!place) return "";
  const state = lastRuntimeState();
  const vol = state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
    ? state.catch.volumes
    : null;
  if (!vol) return "";
  const node = (Array.isArray(vol.nodes) ? vol.nodes : []).find(
    (n) => n && String(n.name || "").trim().toUpperCase() === place,
  );
  const rows = node && Array.isArray(node.formless) ? node.formless : [];
  const named = rows.map((f) => String((f && f.name) || "").trim()).filter((n) => n && n !== "0");
  if (!named.length) {
    return `${tr_(FORMLESS_UNREAD)} ${place}`;
  }
  const line = named[0];
  if (!line || /%/.test(line)) return "";
  return `${tr_(FORMLESS_LABEL)} ${line}`;
}

export default {
  FORMLESS_ASKS,
  FORMLESS_NOT_READ_YET,
  FORMLESS_UNREAD,
  FORMLESS_LABEL,
  matchFormlessAsk,
  formlessPlaceFromAsk,
  formlessRecital,
};
