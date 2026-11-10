/**
 * Tickets count from GET /v1/runtime/state — Chat / board line.
 *
 * W2: no face invents a second ticket count. When state.tickets is present
 * the as-of counts win. Absent → named miss, never "0 open".
 * Engine split (interiors · llm · room-less) rides the first open item's
 * yield — leftover close, not a second count. Approve / Deny still use
 * the ticket list. Not G4 gravity.
 */

import { catchYieldBits, yieldEngineBlock } from "./event_catch_face.js";

export function stateTicketsPresent(state) {
  return Boolean(state?.tickets && typeof state.tickets === "object" && state.tickets.present);
}

function _count(tickets, key) {
  const raw = tickets?.[key];
  if (raw == null || String(raw).trim() === "" || String(raw).trim() === "—") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/**
 * One line from the as-of tickets block. Never invents a zero when absent.
 * @param {object|null|undefined} tickets
 * @returns {string}
 */
export function ticketsStateLine(tickets) {
  const t = tickets && typeof tickets === "object" ? tickets : null;
  if (!t || t.present !== true) {
    const note = String(t?.note || "").trim();
    return note || "not invented";
  }
  const bits = [];
  const open = _count(t, "open");
  const applied = _count(t, "applied");
  const denied = _count(t, "denied");
  if (open > 0) bits.push(`${open} open`);
  if (open > 0 ? applied != null : applied > 0) bits.push(`${applied} applied`);
  if (open > 0 ? denied != null : denied > 0) bits.push(`${denied} denied`);
  bits.push(...catchYieldBits(yieldEngineBlock(t)));
  if (!bits.length) return "unread";
  return bits.join(" · ");
}
