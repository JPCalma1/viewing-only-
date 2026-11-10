/**
 * L1 — one Arrival sentence from bid / library state the mill already holds.
 * Pure. Never a count, never a %, never a new panel.
 */
import { tr } from "./i18n.js";

export const ARRIVAL_LINE_NO_BID = "No bid open — Bind a library · next: Pull";
export const ARRIVAL_LINE_NO_LIBRARY =
  "Bid {bid} · library not bound — Bind the folder · next: Pull";
export const ARRIVAL_LINE_BOUND = "Bid {bid} · library {library} (lab) · next: Pull";
const ARRIVAL_LINE_SAVED = "Bid {bid} · binding saved · next: Pull";
const ARRIVAL_LINE_UNREAD = "Bid {bid} · binding status unread — retry";
const ARRIVAL_LINE_ACCESSIBLE = "Bid {bid} · folder open · next: Pull";
const ARRIVAL_LINE_TRANSFERRED = "Bid {bid} · files in this bid · next: Process";
const ARRIVAL_LINE_PROCESSED = "Bid {bid} · files processed · next: Open";

function _bit(value) {
  return String(value || "").trim();
}

function _bidName(ctx) {
  const bid = _bit(ctx && ctx.bid);
  if (bid) return bid;
  const prefix = _bit((ctx && (ctx.prefix || ctx.keyPrefix)) || "");
  if (!prefix) return "";
  const parts = prefix.split("/").filter(Boolean);
  return parts.length ? parts[parts.length - 1] : "";
}

function _libraryName(ctx) {
  return _bit((ctx && (ctx.library || ctx.siteName || ctx.siteId)) || "");
}

function _phase(ctx) {
  const raw = ctx && (ctx.sharepoint || ctx.bindingPhase);
  const phase = _bit(raw);
  if (
    phase === "processed" ||
    phase === "transferred" ||
    phase === "accessible" ||
    phase === "saved" ||
    phase === "unread"
  ) {
    return phase;
  }
  if (ctx && ctx.bound === true) return "saved";
  return "";
}

function _fill(template, vars) {
  return String(template).replace(/\{(bid|library)\}/g, (_, key) => _bit(vars[key]));
}

/**
 * @param {object|null|undefined} ctx
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function arrivalReaderLine(ctx, tr_ = tr) {
  const bid = _bidName(ctx);
  if (!bid) return tr_(ARRIVAL_LINE_NO_BID);
  const phase = _phase(ctx);
  if (phase === "processed") return _fill(tr_(ARRIVAL_LINE_PROCESSED), { bid });
  if (phase === "transferred") return _fill(tr_(ARRIVAL_LINE_TRANSFERRED), { bid });
  if (phase === "accessible") return _fill(tr_(ARRIVAL_LINE_ACCESSIBLE), { bid });
  if (phase === "saved") return _fill(tr_(ARRIVAL_LINE_SAVED), { bid });
  if (phase === "unread") return _fill(tr_(ARRIVAL_LINE_UNREAD), { bid });
  const library = _libraryName(ctx);
  if (!library) return _fill(tr_(ARRIVAL_LINE_NO_LIBRARY), { bid });
  return _fill(tr_(ARRIVAL_LINE_BOUND), { bid, library });
}

export default {
  ARRIVAL_LINE_NO_BID,
  ARRIVAL_LINE_NO_LIBRARY,
  ARRIVAL_LINE_BOUND,
  ARRIVAL_LINE_SAVED,
  ARRIVAL_LINE_UNREAD,
  ARRIVAL_LINE_ACCESSIBLE,
  ARRIVAL_LINE_TRANSFERRED,
  ARRIVAL_LINE_PROCESSED,
  arrivalReaderLine,
};
