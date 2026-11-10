/**
 * Journey Book proof rule — a fixture walk must not be called live.
 * Shared by scripts/journey_book.mjs and the book spec. No DOM, no git.
 */

/**
 * True when one line both claims cleared and calls the walk live,
 * while the proof kind is the fixture walk.
 * @param {string} text
 * @param {string} proof
 */
export function fixtureClearanceCalledLive(text, proof) {
  if (proof !== "fixture") return false;
  return String(text || "")
    .split("\n")
    .some((line) => /\bcleared\b/i.test(line) && /\blive\b/i.test(line));
}
