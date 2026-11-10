/**
 * Last painted bid-passport lines — so Chat's "where am I" can recite the same
 * six lines the board shows without a second fetch — BID_PASSPORT.md §4.
 * Kept tiny and import-free so the Chat doctor does not pull the passport's
 * fetch plumbing. Cleared when the passport clears (lost context).
 */

/** @type {Array<{ id: string, text: string, pathway: string, present: boolean }>} */
let _lines = [];

/** @param {Array<{ id: string, text: string, pathway: string, present: boolean }>} lines */
export function noteBidPassportLines(lines) {
  _lines = Array.isArray(lines) ? lines.map((l) => ({ ...l })) : [];
}

export function clearBidPassportLines() {
  _lines = [];
}

/** @returns {Array<{ id: string, text: string, pathway: string, present: boolean }>} */
export function lastBidPassportLines() {
  return _lines.map((l) => ({ ...l }));
}

/** Plain-text recital for Chat — "Bid passport:" + one line each; "" when none. */
export function bidPassportRecital(tr = (s) => s) {
  if (!_lines.length) return "";
  return [tr("Bid passport:"), ..._lines.map((l) => `· ${l.text}`)].join("\n");
}

export default { noteBidPassportLines, clearBidPassportLines, lastBidPassportLines, bidPassportRecital };
