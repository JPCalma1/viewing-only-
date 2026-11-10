/**
 * "Who approves" — zero-token recital of GET catch.volumes.form.approves.
 * Same sentence as GPS. Unread stays said. Never a percent. Never a person invent.
 */
import { lastRuntimeState } from "./runtime_state_face.js";

export const APPROVE_ASKS = Object.freeze([
  "who approves",
  "sino ang nag-a-approve",
]);

export const APPROVE_NOT_READ_YET =
  "No Approve read yet — open Platform Command; it names who Approves.";

export const APPROVE_UNREAD_ON = "no Approve read on";
export const APPROVE_WHO = "Approve is {who}'s";
export const APPROVE_UNREAD = "Approve is unread";

const _KING = new Set(["KING", "GUESTROOM KING"]);

/**
 * @param {string} text
 */
export function matchApproveAsk(text) {
  const t = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
  if (!t) return false;
  if (/\bwho can supply\b/.test(t)) return false;
  if (/\bsino(?: ang)? supplier\b/.test(t)) return false;
  if (/\bwho approves\b/.test(t)) return true;
  if (/\bwho is (?:the )?approver\b/.test(t)) return true;
  if (/\bsino(?: ang)? nag-?a-?approve\b/.test(t)) return true;
  if (/\bsino(?: ang)? (?:aapruba|mag-?a-?approve)\b/.test(t)) return true;
  return false;
}

/**
 * @param {string} text
 */
export function approvePlaceFromAsk(text) {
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

function _who(vol) {
  const form = vol && vol.form && typeof vol.form === "object" ? vol.form : {};
  const pack = vol && vol.vendor_pack && typeof vol.vendor_pack === "object" ? vol.vendor_pack : {};
  const who = String(form.approves || pack.approves || "").trim();
  if (!who || who === "0" || /%/.test(who)) return "";
  return who;
}

function _heldPlace(vol) {
  const form = vol && vol.form && typeof vol.form === "object" ? vol.form : {};
  const place = String(form.place || "").trim();
  if (!place || place === "0" || /%/.test(place)) return "";
  return place.toUpperCase();
}

/**
 * Who Approves on the named place, or the unread line.
 * Empty only when the GET was never painted.
 * @param {(s: string) => string} [tr_]
 * @param {string} [ask]
 */
export function approveRecital(tr_ = (s) => s, ask = "") {
  const asked = approvePlaceFromAsk(ask);
  const state = lastRuntimeState();
  const vol = state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
    ? state.catch.volumes
    : null;
  if (!vol) return "";
  const held = _heldPlace(vol);
  if (asked && held && asked !== held) {
    return `${tr_(APPROVE_UNREAD_ON)} ${asked}`;
  }
  const who = _who(vol);
  if (!who) return tr_(APPROVE_UNREAD);
  return tr_(APPROVE_WHO).replace("{who}", who);
}

export default {
  APPROVE_ASKS,
  APPROVE_NOT_READ_YET,
  APPROVE_UNREAD_ON,
  APPROVE_WHO,
  APPROVE_UNREAD,
  matchApproveAsk,
  approvePlaceFromAsk,
  approveRecital,
};
