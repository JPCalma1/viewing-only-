/** POST /v1/decision-space/reuse-recommendation — a proposal, not a qualified reuse. */

function text(value) {
  return String(value == null ? "" : value).trim();
}

const SOURCE = "a reuse names another bid of this organization as its source";
const PRECEDENT = "a recommendation cites the precedent it rests on";
const WHAT = "a recommendation says what it would reuse and why";

/**
 * Problems that are knowable before the post. Another organization's files
 * stay the server's refusal. A clean body is still only a proposal.
 */
export function reuseRecommendationProblems(input, targetPrefix) {
  const src = input && typeof input === "object" ? input : {};
  const source = text(src.source_prefix).replace(/^\/+|\/+$/g, "");
  const target = text(targetPrefix).replace(/^\/+|\/+$/g, "");
  const what = text(src.what);
  const why = text(src.why);
  const precedentRefs = (Array.isArray(src.precedent_refs) ? src.precedent_refs : [src.precedent])
    .map(text)
    .filter(Boolean);
  const problems = [];
  if (!source || source === target) problems.push(SOURCE);
  if (!precedentRefs.length) problems.push(PRECEDENT);
  if (!what || !why) problems.push(WHAT);
  return {
    problems,
    body: problems.length ? null : { source_prefix: source, what, why, precedent_refs: precedentRefs },
  };
}

export function reuseProposalReading(entry) {
  const src = entry && typeof entry === "object" ? entry : {};
  const payload = src.payload && typeof src.payload === "object" ? src.payload : {};
  const state = text(src.state);
  return {
    state: state === "proposed" ? "proposed" : "unread",
    entryId: text(src.entry_id),
    sourcePrefix: text(payload.source_prefix),
    what: text(payload.description),
    qualified: false,
  };
}
