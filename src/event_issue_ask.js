/**
 * "What changed on GUESTROOM KING" — zero-token recital of GET catch.volumes.issue.
 * Reads the last painted state. Never invents a place. Never a percent.
 */
import { lastRuntimeState } from "./runtime_state_face.js";

export const ISSUE_ASKS = Object.freeze([
  "what changed on",
  "what moved on",
  "ano ang nagbago sa",
]);

export const ISSUE_NOT_READ_YET =
  "No issue delta read yet — open Platform Command after the re-issue; it names what moved on the place.";

/**
 * @param {string} text
 */
export function matchIssueAsk(text) {
  const t = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
  if (!t) return false;
  if (/\bwhat changed on\b/.test(t) || /\bwhat moved on\b/.test(t)) return true;
  if (/\bano(?:ng)? (?:ang )?nagbago sa\b/.test(t)) return true;
  return false;
}

/**
 * Place named in the ask — empty when the ask is not place-specific.
 * @param {string} text
 */
export function issuePlaceFromAsk(text) {
  const t = String(text || "")
    .trim()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
  const hit = t.match(/\b(?:on|sa)\s+(.+?)\s*$/i);
  const place = hit ? String(hit[1] || "").trim() : "";
  return place && !/%/.test(place) ? place.toUpperCase() : "";
}

/**
 * The same ISSUE line Command painted, or "" when unread / wrong place.
 * @param {(s: string) => string} [tr_]
 * @param {string} [ask]
 */
export function issueRecital(tr_ = (s) => s, ask = "") {
  const state = lastRuntimeState();
  const vol = state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
    ? state.catch.volumes
    : null;
  const issue = vol && vol.issue && typeof vol.issue === "object" ? vol.issue : null;
  const pack = issue && issue.pack && typeof issue.pack === "object" ? issue.pack : null;
  const w8 = issue && issue.w8 && typeof issue.w8 === "object" ? issue.w8 : null;
  const line = String((issue && issue.line) || (pack && pack.line) || (w8 && w8.line) || "").trim();
  if (!line || /%/.test(line)) return "";
  const place = issuePlaceFromAsk(ask);
  const spoken = line.toUpperCase();
  if (place && !spoken.includes(place)) return "";
  return `${tr_("Issue:")} ${line}`.replace(/^Issue:\s*Issue:\s*/i, "Issue: ");
}

export default { ISSUE_ASKS, ISSUE_NOT_READ_YET, matchIssueAsk, issuePlaceFromAsk, issueRecital };
