/**
 * Feed gate — sealed faces (FEED_GATE.md). Kept out of sos_doctrine.js on
 * purpose: that file is frozen at the budget line and the FABLE fence says do
 * not grow it. Same sealing discipline: the spec locks the words.
 */

export const FEED_GATE_FACE =
  "Feed gate: before Process reads a file, one table says what it may become and what must be true of it — units declared and metric, a real STEP or IFC header, a header row on a table, a real PDF. What fails is refused with the reason and the fix, stays on the ledger by name, and never touches geometry, schedule or RCD. Nothing is converted or guessed.";

export const FEED_GATE_ONE_LINER =
  "Feed gate (landed 2026-09-07): file-type contract checked on content at the door — pass · quarantine · needs_export; quarantine = a status with a reason, never a bin; files stay evidence, Form · Formless · Fix stay physical items.";

/** Chat / Help asks that route to the feed gate face (deterministic, zero tokens). */
export const FEED_GATE_ASKS = Object.freeze([
  "feed gate",
  "quarantine",
  "quarantined",
  "refused at the feed gate",
  "why was my file refused",
  "unitless dxf",
  "insunits",
  "not a step file",
  "bakit tinanggihan",
]);

export default { FEED_GATE_FACE, FEED_GATE_ONE_LINER, FEED_GATE_ASKS };
