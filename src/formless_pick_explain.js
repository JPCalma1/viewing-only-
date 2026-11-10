/**
 * R-1 / STAGE_DOD explain — Open Formless pick unread is does · next · basis.
 * Pure. Mill token stays. Never a % or a sum. Never an invented line.
 */
import { tr } from "./i18n.js";

export const FORMLESS_PICK_NO_LINE = "Formless pick names no line";
export const FORMLESS_PICK_NO_LINE_EXPLAIN =
  "Formless pick names no line — this Formless has no takeoff quantity — a named human joins the line or leaves it unread";
export const FORMLESS_PICK_JOINED_LINE =
  "Formless pick {part} on {place} · {qty} {unit} · {source} — {basis}";

function _bit(value) {
  return String(value ?? "").trim();
}

function _fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => _bit(vars[key]));
}

function _pick(step) {
  const blob = step && typeof step === "object" ? step : {};
  return blob.formless_pick && typeof blob.formless_pick === "object" ? blob.formless_pick : {};
}

/**
 * Joined takeoff on this Formless. Mill tokens only. Never a sum, never a rate.
 * @param {unknown} step
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function formlessPickJoinedLine(step, tr_ = tr) {
  const pick = _pick(step);
  const boq = pick.boq && typeof pick.boq === "object" ? pick.boq : {};
  const part = _bit(pick.part_type_id);
  const place = _bit(pick.place);
  const qty = _bit(boq.qty);
  const unit = _bit(boq.unit);
  const source = _bit(pick.source);
  const basis = _bit(pick.basis);
  if (!part || !place || !qty || !unit || !source || !basis) return "";
  if (place === "0" || qty === "0" || unit === "0" || source === "0" || basis === "0") return "";
  if (
    /%/.test(part) ||
    /%/.test(place) ||
    /%/.test(qty) ||
    /%/.test(unit) ||
    /%/.test(source) ||
    /%/.test(basis)
  ) {
    return "";
  }
  const line = _fill(tr_(FORMLESS_PICK_JOINED_LINE), { part, place, qty, unit, source, basis });
  if (!line || /%/.test(line)) return "";
  return line;
}

/**
 * @param {unknown} step Tuesday Open step
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function formlessPickExplainLine(step, tr_ = tr) {
  const joined = formlessPickJoinedLine(step, tr_);
  if (joined) return joined;
  const pick = _pick(step);
  if (_bit(pick.boq_unread) !== FORMLESS_PICK_NO_LINE) return "";
  const boq = pick.boq && typeof pick.boq === "object" ? pick.boq : {};
  if (_bit(boq.boq_line_id) && _bit(boq.boq_line_id) !== "0") return "";
  const line = tr_(FORMLESS_PICK_NO_LINE_EXPLAIN);
  if (!line || /%/.test(line)) return "";
  return line;
}

export default {
  FORMLESS_PICK_NO_LINE,
  FORMLESS_PICK_NO_LINE_EXPLAIN,
  FORMLESS_PICK_JOINED_LINE,
  formlessPickJoinedLine,
  formlessPickExplainLine,
};
