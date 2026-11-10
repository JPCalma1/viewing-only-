/**
 * WELL 17 — the face never says a number the GET does not carry.
 * Pure. Walks GET. Never computes. Never a % or a sum.
 */

function _bit(value) {
  return String(value ?? "").trim();
}

function _digits(text) {
  return _bit(text).match(/\b\d+\b/g) || [];
}

function _walk(value, out) {
  if (value == null) return;
  if (typeof value === "number" && Number.isFinite(value) && !/%/.test(String(value))) {
    out.add(String(value));
    return;
  }
  if (typeof value === "string") {
    for (const n of _digits(value)) out.add(n);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) _walk(item, out);
    return;
  }
  if (typeof value === "object") {
    for (const item of Object.values(value)) _walk(item, out);
  }
}

/**
 * Digit tokens the mill already holds. Never a product.
 * @param {object|null|undefined} state
 * @returns {string[]}
 */
export function volumeGetBits(state) {
  const out = new Set();
  _walk(state, out);
  return [...out];
}

/**
 * Every face digit must already be on GET.
 * @param {string} line
 * @param {object|null|undefined} state
 */
export function volumeTruthHolds(line, state) {
  const said = _bit(line);
  if (!said || /%/.test(said)) return false;
  const mill = new Set(volumeGetBits(state));
  if (!mill.size) return !_digits(said).length;
  return _digits(said).every((n) => mill.has(n));
}

/**
 * Recite the line, or empty when a number is not on GET.
 * @param {string} line
 * @param {object|null|undefined} state
 */
export function volumeTruthLine(line, state) {
  const said = _bit(line);
  return said && volumeTruthHolds(said, state) ? said : "";
}

export default { volumeGetBits, volumeTruthHolds, volumeTruthLine };
