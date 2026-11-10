/**
 * Stamp the re-issue on Command from GET catch.volumes.issue.
 * import() via tuesday_rail_volume_paint — not on the entry graph.
 * Omit when nothing moved. Never a painted 0. Never a percent. Lab stays lab.
 */

export const ISSUE_ATTR = "data-event-volume-issue";
export const ISSUE_AS_OF_ATTR = "data-event-volume-issue-as-of";
export const ISSUE_PLACE_ATTR = "data-event-volume-issue-place";
export const ISSUE_PATH_ATTR = "data-event-volume-issue-path";
export const ISSUE_LAB_ATTR = "data-event-volume-issue-lab";
export const ISSUE_ADDED_ATTR = "data-event-volume-issue-added";
export const ISSUE_REMOVED_ATTR = "data-event-volume-issue-removed";
export const ISSUE_UNREAD_ATTR = "data-event-volume-issue-unread";
export const ISSUE_TYPICAL_ATTR = "data-event-volume-issue-typical";

const DROP = [
  ISSUE_ATTR,
  ISSUE_AS_OF_ATTR,
  ISSUE_PLACE_ATTR,
  ISSUE_PATH_ATTR,
  ISSUE_LAB_ATTR,
  ISSUE_ADDED_ATTR,
  ISSUE_REMOVED_ATTR,
  ISSUE_UNREAD_ATTR,
  ISSUE_TYPICAL_ATTR,
];

function _clear(el) {
  for (const attr of DROP) el.removeAttribute(attr);
  return el;
}

function _list(bits) {
  return (Array.isArray(bits) ? bits : [])
    .map((n) => String(n || "").trim())
    .filter(Boolean);
}

/**
 * @param {HTMLElement|null|undefined} el
 * @param {object|null|undefined} state
 */
export function stampVolumeIssue(el, state) {
  if (!el) return el;
  const vol = state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
    ? state.catch.volumes
    : null;
  const issue = vol && vol.issue && typeof vol.issue === "object" ? vol.issue : null;
  const line = String((issue && issue.line) || (vol && vol.delta_line) || "").trim();
  if (!issue || !line || /%/.test(line)) return _clear(el);
  const asOf = String(issue.as_of || "").trim();
  const place = String(line.split("·")[0] || "").trim();
  const path = String(issue.first_move || "decision_space").trim() || "decision_space";
  el.setAttribute(ISSUE_ATTR, line);
  if (asOf) el.setAttribute(ISSUE_AS_OF_ATTR, asOf);
  else el.removeAttribute(ISSUE_AS_OF_ATTR);
  if (place) el.setAttribute(ISSUE_PLACE_ATTR, place);
  else el.removeAttribute(ISSUE_PLACE_ATTR);
  el.setAttribute(ISSUE_PATH_ATTR, path);
  el.setAttribute(ISSUE_LAB_ATTR, "1");
  const gaps = issue.gaps && typeof issue.gaps === "object" ? issue.gaps : (vol && vol.gaps) || {};
  const added = _list(gaps.rooms_added);
  const removed = _list(gaps.rooms_removed);
  if (added.length) el.setAttribute(ISSUE_ADDED_ATTR, added.join(" · "));
  else el.removeAttribute(ISSUE_ADDED_ATTR);
  if (removed.length) el.setAttribute(ISSUE_REMOVED_ATTR, removed.join(" · "));
  else el.removeAttribute(ISSUE_REMOVED_ATTR);
  const unread = Number(gaps.unread || 0);
  if (unread > 0) el.setAttribute(ISSUE_UNREAD_ATTR, String(unread));
  else el.removeAttribute(ISSUE_UNREAD_ATTR);
  const typical = issue.typical && typeof issue.typical === "object"
    ? String(issue.typical.name || "").trim()
    : "";
  if (typical && typical !== place) el.setAttribute(ISSUE_TYPICAL_ATTR, typical);
  else el.removeAttribute(ISSUE_TYPICAL_ATTR);
  return el;
}

export default { stampVolumeIssue };
