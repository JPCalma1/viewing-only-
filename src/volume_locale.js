/**
 * WELL 4 — locale switch keeps mill numbers and codes. Pure.
 * Never translates a digit or a code. Never a % or a sum.
 */
import { volumeReaderLine } from "./volume_reader.js";

function _bit(value) {
  return String(value ?? "").trim();
}

function _list(line, re) {
  return _bit(line).match(re) || [];
}

/**
 * Place · codes · rev · digits the mill already said. Order stays.
 * @param {string} line
 */
export function volumeStableTokens(line) {
  const said = _bit(line);
  const codes = _list(said, /\b(?:P\d+|TF-\d+)\b/g);
  const stripped = said.replace(/\b(?:P\d+|TF-\d+)\b/g, " ");
  return {
    place: _list(said, /GUESTROOM KING/g),
    codes,
    revs: _list(said, /\bRev [A-Z]\b/g),
    nums: _list(stripped, /\b\d+\b/g),
  };
}

function _same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * FIL / EN sentences hold when every mill token is still there.
 * @param {string} left
 * @param {string} right
 */
export function volumeLocaleHolds(left, right) {
  if (!left || !right || /%/.test(left) || /%/.test(right)) return false;
  const a = volumeStableTokens(left);
  const b = volumeStableTokens(right);
  return _same(a.place, b.place) && _same(a.codes, b.codes) && _same(a.revs, b.revs) && _same(a.nums, b.nums);
}

/**
 * Compose in the active locale; fall back to English keys if a number left.
 * @param {object|null|undefined} state
 * @param {(s: string) => string} [tr_]
 */
export function volumeLocaleLine(state, tr_) {
  const line = volumeReaderLine(state, tr_);
  const en = volumeReaderLine(state, (s) => s);
  if (!line) return en;
  return volumeLocaleHolds(en, line) ? line : en;
}

let _state = null;
const _stampWant = new WeakMap();

export function rememberVolumeLocaleState(state) {
  _state = state && typeof state === "object" ? state : null;
  return _state;
}

export function lastVolumeLocaleState() {
  return _state;
}

/** Begin a reader stamp on this host. A later different GET stale-dates it. */
export function beginVolumeReaderStamp(el, state) {
  rememberVolumeLocaleState(state);
  if (el) _stampWant.set(el, state);
  return state;
}

export function isStaleVolumeReaderStamp(el, state) {
  return !el || _stampWant.get(el) !== state;
}

/** Locale restamp may not overwrite a newer GET already begun on this host. */
export function localeStampAllowed(el, state) {
  if (!el || !_stampWant.has(el)) return true;
  return _stampWant.get(el) === state;
}

export default {
  volumeStableTokens,
  volumeLocaleHolds,
  volumeLocaleLine,
  rememberVolumeLocaleState,
  lastVolumeLocaleState,
  beginVolumeReaderStamp,
  isStaleVolumeReaderStamp,
  localeStampAllowed,
};
