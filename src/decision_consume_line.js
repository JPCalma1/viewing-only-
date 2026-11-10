/**
 * U-4 — Decide recites banked consume provenance on the row.
 * Overlay stamps consume_* ; missing stays omitted. Never envelope.
 */
import { tr } from "./i18n.js";
import { reuseLaterMillClause } from "./part_corpus_reuse_face.js";

export const DECISION_CONSUME_LINE =
  "Reused {part} from {source} — {basis} — as of {as_of}";

export const DECISION_CONSUME_STALE_LINE =
  "Authorized on consumed revision {approved} — current consume is {current} — named human must re-Approve";

export const DECISION_CONSUME_LATER_MILL_LINE =
  "Authorized later mill {approved} — current later mill is {current} — named human must re-Approve";

export const DECISION_CONSUME_BASIS_LINE =
  "Authorized basis {approved} — current basis is {current} — named human must re-Approve";

export const DECISION_CONSUME_AS_OF_LINE =
  "Authorized as of {approved} — current as-of is {current} — named human must re-Approve";

export const DECISION_CONSUME_SOURCE_LINE =
  "Authorized reuse source {approved} — current reuse source is {current} — named human must re-Approve";

export const DECISION_CONSUME_PART_LINE =
  "Authorized reuse part {approved} — current reuse part is {current} — named human must re-Approve";

function _bit(value) {
  const raw = String(value ?? "").trim();
  if (!raw || raw === "0" || /%/.test(raw) || raw.startsWith("=")) return "";
  return raw;
}

function _fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => _bit(vars[key]));
}

/**
 * @param {unknown} entry
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function decisionConsumeLine(entry, tr_ = tr) {
  const e = entry && typeof entry === "object" ? entry : {};
  const p = e.payload && typeof e.payload === "object" ? e.payload : {};
  const part = _bit(p.consume_part_type_id);
  const source = _bit(p.consume_source_prefix);
  const basis = _bit(p.consume_basis);
  const asOf = _bit(p.consume_as_of);
  if (!part || !source || !basis || !asOf) return "";
  let line = _fill(tr_(DECISION_CONSUME_LINE), {
    part,
    source,
    basis,
    as_of: asOf,
  });
  if (/%/.test(line)) return "";
  const rev = _bit(p.consume_source_revision);
  if (rev) {
    line += " · " + _fill(tr_("approved {rev}"), { rev });
  }
  const laterMill = reuseLaterMillClause({
    reuse_part_type_id: part,
    reuse_later_mill_part_type_id: _bit(p.consume_later_mill_part_type_id),
  });
  if (laterMill) line += " · " + laterMill;
  return line;
}

/**
 * @param {unknown} entry
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function decisionConsumeStaleLine(entry, tr_ = tr) {
  const e = entry && typeof entry === "object" ? entry : {};
  if (_bit(e.state).toLowerCase() !== "committed") return "";
  const p = e.payload && typeof e.payload === "object" ? e.payload : {};
  const approved = _bit(p.consume_source_revision);
  const current = _bit(p.published_consume_source_revision);
  if (!approved || !current || approved === current) return "";
  return _fill(tr_(DECISION_CONSUME_STALE_LINE), { approved, current });
}

/**
 * Approved later mill versus the live later mill. Missing either side stays quiet.
 * @param {unknown} entry
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function decisionConsumeLaterMillLine(entry, tr_ = tr) {
  const e = entry && typeof entry === "object" ? entry : {};
  if (_bit(e.state).toLowerCase() !== "committed") return "";
  const p = e.payload && typeof e.payload === "object" ? e.payload : {};
  const approved = _bit(p.consume_later_mill_part_type_id);
  const current = _bit(p.published_consume_later_mill_part_type_id);
  if (!approved || !current || approved === current) return "";
  return _fill(tr_(DECISION_CONSUME_LATER_MILL_LINE), { approved, current });
}

function _movedText(entry, approvedKey, currentKey, template, tr_) {
  const e = entry && typeof entry === "object" ? entry : {};
  if (_bit(e.state).toLowerCase() !== "committed") return "";
  const p = e.payload && typeof e.payload === "object" ? e.payload : {};
  const approved = _bit(p[approvedKey]);
  const current = _bit(p[currentKey]);
  if (!approved || !current || approved === current) return "";
  return _fill(tr_(template), { approved, current });
}

/**
 * Approved consume basis versus the live bank. Missing either side stays quiet.
 * @param {unknown} entry
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function decisionConsumeBasisLine(entry, tr_ = tr) {
  return _movedText(
    entry,
    "consume_basis",
    "published_consume_basis",
    DECISION_CONSUME_BASIS_LINE,
    tr_,
  );
}

/**
 * Approved consume clock versus the live bank. Missing either side stays quiet.
 * @param {unknown} entry
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function decisionConsumeAsOfLine(entry, tr_ = tr) {
  return _movedText(
    entry,
    "consume_as_of",
    "published_consume_as_of",
    DECISION_CONSUME_AS_OF_LINE,
    tr_,
  );
}

/**
 * Approved consume source versus the live bank. Missing either side stays quiet.
 * @param {unknown} entry
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function decisionConsumeSourceLine(entry, tr_ = tr) {
  return _movedText(
    entry,
    "consume_source_prefix",
    "published_consume_source_prefix",
    DECISION_CONSUME_SOURCE_LINE,
    tr_,
  );
}

/**
 * Approved consume part versus the live bank part. Missing either side stays quiet.
 * @param {unknown} entry
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function decisionConsumePartLine(entry, tr_ = tr) {
  return _movedText(
    entry,
    "consume_part_type_id",
    "published_consume_part_type_id",
    DECISION_CONSUME_PART_LINE,
    tr_,
  );
}

export default {
  DECISION_CONSUME_LINE,
  DECISION_CONSUME_STALE_LINE,
  DECISION_CONSUME_LATER_MILL_LINE,
  DECISION_CONSUME_BASIS_LINE,
  DECISION_CONSUME_AS_OF_LINE,
  DECISION_CONSUME_SOURCE_LINE,
  DECISION_CONSUME_PART_LINE,
  decisionConsumeLine,
  decisionConsumeStaleLine,
  decisionConsumeLaterMillLine,
  decisionConsumeBasisLine,
  decisionConsumeAsOfLine,
  decisionConsumeSourceLine,
  decisionConsumePartLine,
};
