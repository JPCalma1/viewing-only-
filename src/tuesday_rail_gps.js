/**
 * E9 — Tuesday rail GPS: yellow next is Catch / Approve / Open.
 * Chat "process now" recites EVENT_CATCH (Request reprocess = dry).
 * Not on the entry graph — I-01 and tests import this leaf.
 */

import { EVENT_CATCH_ABSENT } from "./event_catch_talk.js";
import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import {
  REQUEST_REPROCESS_OPEN_VERSIONS_LABEL,
  REVIEW_APPROVE_PLATFORM_LABEL,
} from "./process_vocabulary.js";
import { DETAIL_YELLOW_LABEL } from "./stage_yellow.js";
import { volumeGpsNext } from "./volume_gps.js";

export const GPS_CATCH_LABEL = DETAIL_YELLOW_LABEL;
export const GPS_APPROVE_LABEL = REVIEW_APPROVE_PLATFORM_LABEL;
export const GPS_OPEN_LABEL = REQUEST_REPROCESS_OPEN_VERSIONS_LABEL;
export const PROCESS_NOW_GATE = EVENT_CATCH_ABSENT;

const MOVES = Object.freeze({
  catch: { move: "catch", panelId: "manufacturing", label: GPS_CATCH_LABEL, reason: "packets" },
  approve: { move: "approve", panelId: "decision_space", label: GPS_APPROVE_LABEL, reason: "ticket" },
  open: { move: "open", panelId: "versions", label: GPS_OPEN_LABEL, reason: "open" },
});

function _norm(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function _step(payload, id) {
  const steps = payload && Array.isArray(payload.steps) ? payload.steps : [];
  return steps.find((s) => s && s.id === id) || {};
}

function _catchPresent(payload, catchBits) {
  const bits = catchBits && typeof catchBits === "object" ? catchBits : {};
  if (Object.prototype.hasOwnProperty.call(bits, "present")) return Boolean(bits.present);
  const raw = payload && typeof payload === "object" ? payload : {};
  const nested = raw.catch && typeof raw.catch === "object" ? raw.catch : {};
  const state = raw.state && raw.state.catch && typeof raw.state.catch === "object"
    ? raw.state.catch
    : {};
  if (Object.prototype.hasOwnProperty.call(nested, "present")) return Boolean(nested.present);
  if (Object.prototype.hasOwnProperty.call(state, "present")) return Boolean(state.present);
  return false;
}

/** Yellow next among Catch / Approve / Open. Volume names place / person when the mill has a room. Never Process-as-click. */
export function eventGpsNext(payload, catchBits, state) {
  const vol = volumeGpsNext(payload, state);
  if (vol) return { ...vol };
  if (_catchPresent(payload, catchBits)) return { ...MOVES.catch };
  const ticket = String(
    _step(payload, "process").ticket_id ||
      _step(payload, "decide").ticket_id ||
      (payload && payload.ticket_id) ||
      "",
  ).trim();
  if (ticket.startsWith("rpt-")) return { ...MOVES.approve };
  return { ...MOVES.open };
}

export function attachEventGps(host, payload, opts = {}) {
  const doc = opts.document || host?.ownerDocument;
  if (!host || !doc) return null;
  let chip = host.querySelector("[data-role='tuesday-gps']");
  if (!chip) {
    chip = doc.createElement("div");
    chip.setAttribute("data-role", "tuesday-gps");
    host.appendChild(chip);
  }
  const next = eventGpsNext(payload, opts.catch, opts.state);
  chip.setAttribute("data-gps-next", next.move);
  chip.setAttribute("data-gps-reason", next.reason);
  chip.setAttribute("data-spine-next", "");
  chip.setAttribute("title", `${tr(next.label)} · ${next.reason}`);
  chip.replaceChildren();
  const btn = pathwayButton(next.label, { id: next.panelId }, { document: doc, next: true });
  if (btn) chip.appendChild(btn);
  return chip;
}

/** Imperative "process now" — recites the gate; never steals dry-run / reprocess POST. */
export function matchProcessNowAsk(text) {
  const t = _norm(text);
  if (!t) return false;
  if (/^(what|what is|whats|why|how|which|ano|anong|bakit|paano)\b/.test(t)) return false;
  if (/\?/.test(String(text || ""))) return false;
  if (/\bprocess this bid now\b/.test(t)) return true;
  if (/\bprocess now\b/.test(t)) return true;
  return false;
}

export function buildProcessNowReply() {
  return {
    answer: tr(PROCESS_NOW_GATE),
    buttonLabel: GPS_APPROVE_LABEL,
    pathwayId: "decision_space",
  };
}

export function paintProcessNowTurn(bodyEl, reply, opts = {}) {
  if (!bodyEl) return bodyEl;
  const doc = opts.document || bodyEl.ownerDocument;
  const text = String((reply && reply.answer) || PROCESS_NOW_GATE);
  bodyEl.setAttribute("data-role", "tuesday-process-now");
  bodyEl.setAttribute("data-event-catch", "1");
  bodyEl.textContent = text;
  if (doc) {
    const btn = pathwayButton(
      (reply && reply.buttonLabel) || GPS_APPROVE_LABEL,
      { id: (reply && reply.pathwayId) || "decision_space" },
      { document: doc, next: true },
    );
    if (btn) bodyEl.appendChild(btn);
  }
  return bodyEl;
}

export default {
  attachEventGps,
  buildProcessNowReply,
  eventGpsNext,
  matchProcessNowAsk,
  paintProcessNowTurn,
};
