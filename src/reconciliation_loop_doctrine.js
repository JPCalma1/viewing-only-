/**
 * Reconciliation loop — sealed faces (RECONCILIATION_LOOP.md). Kept out of the
 * frozen sos_doctrine.js; the spec locks doc ↔ seal.
 */

export const RECONCILIATION_LOOP_FACE =
  "Reconciliation loop: SharePoint in, Process, shape, you approve, SharePoint out — and again when new information lands. Every turn is as-of a revision; the passport is its receipt. The machine re-proposes; a person pulls and approves. Next: the stale map — what a new revision invalidates, said in counts and doors.";

export const RECONCILIATION_LOOP_ONE_LINER =
  "Reconciliation loop (sealed 2026-09-07): the closed loop named — Select revised → Pull → Process → Open → Return, as-of a revision, human heartbeat, no DWG out, no auto re-decide; the stale map is built (slices 1–4; RECONCILIATION_LOOP.md §4).";

/** Chat / Help asks that route here (deterministic, zero tokens). */
export const RECONCILIATION_LOOP_ASKS = Object.freeze([
  "reconciliation loop",
  "closed loop",
  "perpetual loop",
  "continuous loop",
  "round trip",
  "round-trip",
  "digital thread",
  "what changed since my pull",
  "stale map",
  "ano ang nagbago",
]);

export default { RECONCILIATION_LOOP_FACE, RECONCILIATION_LOOP_ONE_LINER, RECONCILIATION_LOOP_ASKS };
