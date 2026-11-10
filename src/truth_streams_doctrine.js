/**
 * Truth-stream seals (TRUTH_STREAMS.md). Kept out of sos_doctrine.js on
 * purpose: that file is frozen at the budget line. Same sealing discipline:
 * the spec locks the words.
 */

export const TRUTH_STREAMS_FACE =
  "Truth stream: a value's truth is the sequence of things that happened to it — sourced, read, claimed, decided, committed, installed — and what it is now is computed from its latest event, never stored. A stream rides the existing bid ledger and its notices; it is never a second ledger. An expired claim says expired; a superseded value says superseded; unread says unread. Only a decided value feeds a pack, only a committed one is a cost.";

export const TRUTH_GATE_FACE =
  "Truth gate: sourced and read values are shown with their citation and may be proposed; a claim is a dated, scoped reference with its validity; an expired claim is a reference only with a note; superseded and withdrawn values are said, never used; only decided values enter an issued pack; only committed or installed values are a cost. Machines append sourced, read and superseded; a person decides, commits and reconciles.";

export default { TRUTH_STREAMS_FACE, TRUTH_GATE_FACE };
