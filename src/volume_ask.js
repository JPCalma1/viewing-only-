/**
 * WELL 11 — Chat room ask recites the thread sentence from the last GET.
 * Pure match + line. Zero tokens. Never a % or a sum.
 */
import { volumeLocaleLine } from "./volume_locale.js";
import { volumeMoreParts } from "./volume_more.js";

export const VOLUME_ROOM_ASKS = Object.freeze([
  "what is this room",
  "ano ito",
  "anong kwarto ito",
]);

/**
 * @param {string} text
 * @returns {boolean}
 */
export function matchVolumeRoomAsk(text) {
  const t = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[?!.]+$/g, "")
    .replace(/\s+/g, " ");
  if (!t) return false;
  if (t === "what is this room") return true;
  if (t === "anong kwarto ito") return true;
  if (t === "ano ito") return true;
  return false;
}

/**
 * Thread sentence from the last GET. Read-only. Never computes.
 * @param {object|null|undefined} state
 */
export function volumeRoomLine(state) {
  const line = volumeLocaleLine(state);
  if (!line || /%/.test(line)) return "";
  return volumeMoreParts(line).clipped;
}

export default { VOLUME_ROOM_ASKS, matchVolumeRoomAsk, volumeRoomLine };
