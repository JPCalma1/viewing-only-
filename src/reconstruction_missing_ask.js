/**
 * "What is missing on <room>" — zero tokens, from the loop_context glance.
 * Exact room or mark. KING is not KING ROOM A. Never a percent, never a
 * value the glance did not name.
 */
import { tr } from "./i18n.js";
import { processNextPointer } from "./process_next_pointer.js";

const F_NAMES = new Set(["form", "formless", "fix"]);
const MOVES = Object.freeze({
  "Decision Space row": "decision_space",
  "Open RCD": "rcd",
  "Pull the missing sheet": "bid_upload",
});

export const RECONSTRUCTION_NOT_READ =
  processNextPointer("versions", "unknown").message;

export const RECONSTRUCTION_ROOM_UNNAMED =
  "The glance does not name a want for {room}.";

function _raw(text) {
  return String(text || "")
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[?!.]+$/, "")
    .trim();
}

function _readable(value) {
  const raw = String(value || "").trim();
  if (!raw || raw === "0" || raw.includes("%") || raw.startsWith("=")) return "";
  return raw;
}

/**
 * @param {string} text
 * @returns {string} the room or mark, or ""
 */
export function matchReconstructionMissingAsk(text) {
  const raw = _raw(text);
  if (!raw) return "";
  const hit = raw.match(/^(?:what is missing on|whats missing on) (.+)$/i)
    || raw.match(/^ano (?:ang )?kulang sa (.+)$/i);
  if (!hit) return "";
  const token = String(hit[1] || "").trim();
  if (!token || F_NAMES.has(token.toLowerCase())) return "";
  return token;
}

/**
 * @param {object|null|undefined} glance
 * @param {string} token
 * @returns {{ line: string, panelId: string }|null}
 */
export function reconstructionMissingTurn(text, glance) {
  const token = matchReconstructionMissingAsk(text);
  if (!token) return null;
  const top = glance && Array.isArray(glance.top_wants) ? glance.top_wants : null;
  if (!top) {
    return {
      line: tr(RECONSTRUCTION_NOT_READ),
      panelId: processNextPointer("versions", "unknown").panelId,
    };
  }
  const lines = [];
  let panelId = "";
  for (const want of top) {
    if (!want || typeof want !== "object") continue;
    const room = String(want.room || "").trim();
    const mark = String(want.mark || "").trim();
    if (token !== room && token !== mark) continue;
    const missing = _readable(want.missing);
    const move = _readable(want.first_move);
    if (!missing || !move) continue;
    const sheet = _readable(want.sheet);
    const cell = _readable(want.cell);
    const source = [sheet, cell].filter(Boolean).join(" ");
    lines.push([missing, source, move].filter(Boolean).join(" — "));
    if (!panelId && MOVES[move]) panelId = MOVES[move];
  }
  if (!lines.length) {
    return {
      line: tr("The glance does not name a want for {room}.").replace("{room}", token),
      panelId: "",
    };
  }
  return { line: lines.join("\n"), panelId };
}
