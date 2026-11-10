/**
 * Xeokit × event runtime — Chat / HUD / As of now share this close.
 *
 * One writer (the runtime). One object (GET /v1/runtime/state). Xeokit shows
 * remaining slack. Last look, not a last gate. Never the tender PDF.
 * Doctrine: XEOKIT_RUNTIME.md. Never invents counts.
 */

import { tr } from "./i18n.js";
import { lastRuntimeState } from "./runtime_state_face.js";
import {
  REVIEW_APPROVE_PLATFORM_LABEL,
  WAIT_TICKET_VERSIONS_LABEL,
} from "./process_vocabulary.js";

export const XEOKIT_RUNTIME_SEE =
  "Xeokit is the event runtime's See — remaining Form · Formless · Fix slack on the Open snapshot. Last look; Approve on the desk. Never the PDF.";

export const XEOKIT_RUNTIME_ABSENT =
  "Nothing as-of on this bid yet — wait on Versions for the ticket. Request reprocess starts a dry; Approve writes live once a ticket exists so the canvas can show remaining slack.";

export const XEOKIT_RUNTIME_HUD_TITLE =
  "Event runtime's See — remaining slack. Same as-of every face reads. Never invented.";

export const XEOKIT_RUNTIME_AS_OF_TITLE =
  "Event runtime's See — re-read remaining slack. Last look; Accept stays on Decision Space.";

export const XEOKIT_RUNTIME_AS_OF_DISABLED =
  "Review / Approve on Platform Command — As of now re-reads remaining slack.";

/**
 * Conservative matcher. Never steals how-to, what-now, place-graph, or
 * sealed "xeokit" / fourth-win / harness-eye How we talk.
 * @param {string} text
 * @returns {boolean}
 */
export function matchXeokitRuntimeAsk(text) {
  const t = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
  if (!t) return false;
  if (/^how (?:do i|to)\b/.test(t) || /^paano\b/.test(t)) return false;
  if (/^(whats? )?next$/.test(t.replace(/[?!.,]+$/g, "").trim())) return false;
  if (/\bfourth win\b/.test(t) || /\bharness eye\b/.test(t)) return false;
  if (/\bsee-?decide\b/.test(t)) return false;
  if (/\bplace graph\b/.test(t) || /\bnamed (?:places|rooms)\b/.test(t)) return false;
  if (/\bremaining slack\b/.test(t) || /\bwhere is the slack\b/.test(t)) return true;
  if (/\bslack on the (?:canvas|mint|drawing)\b/.test(t)) return true;
  if (/\bwhat(?:s| is)? on the canvas\b/.test(t)) return true;
  if (/\bwhat does (?:the )?xeokit show\b/.test(t)) return true;
  if (/\bwhat does the canvas show\b/.test(t)) return true;
  if (/\b(?:canvas|xeokit) as of\b/.test(t) || /\bas of the canvas\b/.test(t)) return true;
  if (/\bevent runtime(?:'s)? see\b/.test(t)) return true;
  if (/\blast look on the mint\b/.test(t)) return true;
  if (/\bundecided on the canvas\b/.test(t)) return true;
  if (/\bano ang slack\b/.test(t) || /\bano ang nasa canvas\b/.test(t)) return true;
  return false;
}

/** True when as-of state already has a ticket or catch packets — Approve is owed. */
export function runtimeStateHasCatch(state) {
  if (!state || typeof state !== "object") return false;
  const tickets = state.tickets && typeof state.tickets === "object" ? state.tickets : null;
  if (tickets && Number(tickets.open) > 0) return true;
  const packets = state.catch && Array.isArray(state.catch.packets) ? state.catch.packets : [];
  return packets.length > 0;
}

/**
 * @returns {{ answer: string, buttonLabel: string, pathwayId: string }}
 */
export function buildXeokitRuntimeReply() {
  const look = tr("Chat can read this bid's status. It won't take actions for you.");
  const state = lastRuntimeState();
  const line = state && String(state.line || "").trim();
  const lines = [tr(XEOKIT_RUNTIME_SEE)];
  lines.push(line || tr(XEOKIT_RUNTIME_ABSENT));
  lines.push(look);
  const canApprove = runtimeStateHasCatch(state);
  return {
    answer: lines.join("\n"),
    buttonLabel: tr(canApprove ? REVIEW_APPROVE_PLATFORM_LABEL : WAIT_TICKET_VERSIONS_LABEL),
    pathwayId: canApprove ? "manufacturing" : "versions",
  };
}
