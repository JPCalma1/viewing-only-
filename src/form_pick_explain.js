/**
 * R-1 / STAGE_DOD explain — Open Form pick unread is does · next · basis.
 * Pure. Mill token stays. Never a % or a sum. Never an invented line.
 */
import { tr } from "./i18n.js";

export const FORM_PICK_NO_LINE = "Form pick names no line";
export const FORM_PICK_NO_LINE_EXPLAIN =
  "Form pick names no line — this Form has no takeoff quantity — a named human joins the line or leaves it unread";
export const FORM_PICK_JOINED_LINE =
  "Form pick {part} on {place} · {qty} {unit} · {source} — {basis}";

function _bit(value) {
  return String(value ?? "").trim();
}

function _fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => _bit(vars[key]));
}

function _pick(step) {
  const blob = step && typeof step === "object" ? step : {};
  return blob.form_pick && typeof blob.form_pick === "object" ? blob.form_pick : {};
}

/**
 * Joined takeoff on this Form. Mill tokens only. Never a sum, never a rate, never each.
 * @param {unknown} step
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function formPickJoinedLine(step, tr_ = tr) {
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
  const line = _fill(tr_(FORM_PICK_JOINED_LINE), { part, place, qty, unit, source, basis });
  if (!line || /%/.test(line)) return "";
  return line;
}

/**
 * @param {unknown} step Tuesday Open step
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function formPickExplainLine(step, tr_ = tr) {
  const joined = formPickJoinedLine(step, tr_);
  if (joined) return joined;
  const pick = _pick(step);
  if (_bit(pick.boq_unread) !== FORM_PICK_NO_LINE) return "";
  const boq = pick.boq && typeof pick.boq === "object" ? pick.boq : {};
  if (_bit(boq.boq_line_id) && _bit(boq.boq_line_id) !== "0") return "";
  const line = tr_(FORM_PICK_NO_LINE_EXPLAIN);
  if (!line || /%/.test(line)) return "";
  return line;
}

export default {
  FORM_PICK_NO_LINE,
  FORM_PICK_NO_LINE_EXPLAIN,
  FORM_PICK_JOINED_LINE,
  formPickJoinedLine,
  formPickExplainLine,
};
