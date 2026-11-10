/**
 * Stamp Open · Pack · Return · consume · join from GET catch.volumes.issue.
 * import() via tuesday_rail_open_paint — not on the entry graph.
 * Open μ stays the ISO clock. As-of is the revision token. Lab. Never a painted 0.
 */

export const OPEN_ISSUE_AS_OF_ATTR = "data-open-issue-as-of";
export const OPEN_ISSUE_LAB_ATTR = "data-open-issue-lab";
export const RETURN_ISSUE_AS_OF_ATTR = "data-return-issue-as-of";
export const RETURN_ISSUE_LAB_ATTR = "data-return-issue-lab";
export const PACK_VOLUME_ISSUE_ATTR = "data-pack-volume-issue";
export const PACK_VOLUME_ISSUE_SINCE_ATTR = "data-pack-volume-issue-since";
export const PACK_VOLUME_ISSUE_LAB_ATTR = "data-pack-volume-issue-lab";
export const CONSUME_VOLUME_ISSUE_ATTR = "data-consume-volume-issue";
export const CONSUME_VOLUME_ISSUE_LAB_ATTR = "data-consume-volume-issue-lab";
export const JOIN_VOLUME_ISSUE_ATTR = "data-join-volume-issue";
export const JOIN_VOLUME_ISSUE_LAB_ATTR = "data-join-volume-issue-lab";

const STEP_DROP = [
  [OPEN_ISSUE_AS_OF_ATTR, OPEN_ISSUE_LAB_ATTR],
  [RETURN_ISSUE_AS_OF_ATTR, RETURN_ISSUE_LAB_ATTR],
];
const VOL_DROP = [
  [PACK_VOLUME_ISSUE_ATTR, PACK_VOLUME_ISSUE_SINCE_ATTR, PACK_VOLUME_ISSUE_LAB_ATTR],
  [CONSUME_VOLUME_ISSUE_ATTR, CONSUME_VOLUME_ISSUE_LAB_ATTR],
  [JOIN_VOLUME_ISSUE_ATTR, JOIN_VOLUME_ISSUE_LAB_ATTR],
];

function _issue(state) {
  const vol = state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
    ? state.catch.volumes
    : null;
  return vol && vol.issue && typeof vol.issue === "object" ? vol.issue : null;
}

function _clear(doc) {
  const open = doc.querySelector('[data-tuesday-step="open"]');
  const ret = doc.querySelector('[data-tuesday-step="return"]');
  for (const attr of STEP_DROP[0]) open?.removeAttribute(attr);
  for (const attr of STEP_DROP[1]) ret?.removeAttribute(attr);
  const pack = doc.querySelector("[data-pack-volume]");
  const consume = doc.querySelector("[data-consume-volume]");
  const join = doc.querySelector("[data-join-volume]");
  for (const attr of VOL_DROP[0]) pack?.removeAttribute(attr);
  for (const attr of VOL_DROP[1]) consume?.removeAttribute(attr);
  for (const attr of VOL_DROP[2]) join?.removeAttribute(attr);
}

/**
 * Recite Rev B as-of and the volume delta on Open · Pack · Return · consume · join.
 * @param {Document|null|undefined} doc
 * @param {object|null|undefined} state
 */
export function paintIssueClock(doc, state) {
  if (!doc?.querySelector) return null;
  const issue = _issue(state);
  const pack = issue && issue.pack && typeof issue.pack === "object" ? issue.pack : null;
  const line = String((pack && pack.line) || (issue && issue.line) || "").trim();
  const asOf = String((issue && issue.as_of) || (pack && pack.as_of) || "").trim();
  const since = String((pack && pack.since) || (issue && issue.since) || "").trim();
  if (!issue || !line || !asOf || /%/.test(line)) {
    _clear(doc);
    return null;
  }
  const open = doc.querySelector('[data-tuesday-step="open"]');
  if (open) {
    open.setAttribute(OPEN_ISSUE_AS_OF_ATTR, asOf);
    open.setAttribute(OPEN_ISSUE_LAB_ATTR, "1");
  }
  const ret = doc.querySelector('[data-tuesday-step="return"]');
  if (ret) {
    ret.setAttribute(RETURN_ISSUE_AS_OF_ATTR, asOf);
    ret.setAttribute(RETURN_ISSUE_LAB_ATTR, "1");
  }
  const packEl = doc.querySelector("[data-pack-volume]");
  if (packEl) {
    packEl.setAttribute(PACK_VOLUME_ISSUE_ATTR, line);
    packEl.setAttribute(PACK_VOLUME_ISSUE_LAB_ATTR, "1");
    if (since && since !== asOf) packEl.setAttribute(PACK_VOLUME_ISSUE_SINCE_ATTR, since);
    else packEl.removeAttribute(PACK_VOLUME_ISSUE_SINCE_ATTR);
    packEl.removeAttribute("data-pack-volume-leftover");
    packEl.removeAttribute("data-pack-volume-codes");
    packEl.textContent = line;
  }
  const consumeEl = doc.querySelector("[data-consume-volume]");
  if (consumeEl) {
    consumeEl.setAttribute(CONSUME_VOLUME_ISSUE_ATTR, line);
    consumeEl.setAttribute(CONSUME_VOLUME_ISSUE_LAB_ATTR, "1");
    consumeEl.removeAttribute("data-consume-volume-codes");
    consumeEl.textContent = line;
  }
  const joinEl = doc.querySelector("[data-join-volume]");
  if (joinEl) {
    joinEl.setAttribute(JOIN_VOLUME_ISSUE_ATTR, line);
    joinEl.setAttribute(JOIN_VOLUME_ISSUE_LAB_ATTR, "1");
    joinEl.removeAttribute("data-join-volume-codes");
    joinEl.textContent = line;
  }
  return { asOf, line, since, lab: true };
}

export default { paintIssueClock };
