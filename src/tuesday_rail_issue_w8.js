/**
 * W8 mint — Command names the ISSUE within delta_s (3 s).
 * M2 lands Rev B · M4 decides the delta · M5 hands over the pack.
 * import() — not on the entry graph. Same five missions. Never a painted 0.
 */

export const W8_ATTR = "data-event-volume-issue-w8";
export const W8_TARGET_ATTR = "data-event-volume-issue-w8-target";
export const W8_S_ATTR = "data-event-volume-issue-w8-s";
export const W8_LAB_ATTR = "data-event-volume-issue-w8-lab";
export const EVIDENCE_ISSUE_AS_OF_ATTR = "data-evidence-issue-as-of";
export const EVIDENCE_ISSUE_LAB_ATTR = "data-evidence-issue-lab";
export const HANDOVER_ISSUE_ATTR = "data-handover-issue";
export const HANDOVER_ISSUE_LAB_ATTR = "data-handover-issue-lab";
export const W8_TARGET_S = 3;

function _issue(state) {
  const vol = state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
    ? state.catch.volumes
    : null;
  return vol && vol.issue && typeof vol.issue === "object" ? vol.issue : null;
}

function _clear(doc) {
  const cmd = doc.querySelector("[data-event-volume]");
  for (const attr of [W8_ATTR, W8_TARGET_ATTR, W8_S_ATTR, W8_LAB_ATTR]) cmd?.removeAttribute(attr);
  const ev = doc.querySelector("[data-role='tuesday-evidence-mint']");
  ev?.removeAttribute(EVIDENCE_ISSUE_AS_OF_ATTR);
  ev?.removeAttribute(EVIDENCE_ISSUE_LAB_ATTR);
  const hand = doc.querySelector("[data-role='tuesday-handover-mint']");
  hand?.removeAttribute(HANDOVER_ISSUE_ATTR);
  hand?.removeAttribute(HANDOVER_ISSUE_LAB_ATTR);
}

/**
 * @param {Document|null|undefined} doc
 * @param {object|null|undefined} state
 * @param {{ elapsedS?: number }} [opts]
 */
export function paintIssueW8(doc, state, opts = {}) {
  if (!doc?.querySelector) return null;
  const issue = _issue(state);
  const w8 = issue && issue.w8 && typeof issue.w8 === "object" ? issue.w8 : null;
  const line = String((w8 && w8.line) || (issue && issue.line) || "").trim();
  const asOf = String((issue && issue.as_of) || (w8 && w8.as_of) || "").trim();
  const target = Number((w8 && w8.target_s) || W8_TARGET_S);
  if (!issue || !line || !asOf || /%/.test(line) || !(target > 0)) {
    _clear(doc);
    return null;
  }
  const elapsed = Number(opts.elapsedS);
  const cmd = doc.querySelector("[data-event-volume]");
  if (cmd) {
    cmd.setAttribute(W8_ATTR, "1");
    cmd.setAttribute(W8_TARGET_ATTR, String(target));
    cmd.setAttribute(W8_LAB_ATTR, "1");
    if (Number.isFinite(elapsed) && elapsed >= 0) {
      cmd.setAttribute(W8_S_ATTR, String(elapsed));
    } else {
      cmd.removeAttribute(W8_S_ATTR);
    }
  }
  const ev = doc.querySelector("[data-role='tuesday-evidence-mint']");
  if (ev) {
    ev.setAttribute(EVIDENCE_ISSUE_AS_OF_ATTR, asOf);
    ev.setAttribute(EVIDENCE_ISSUE_LAB_ATTR, "1");
  }
  const pack = issue.pack && typeof issue.pack === "object" ? issue.pack : null;
  const packLine = String((pack && pack.line) || line).trim();
  const hand = doc.querySelector("[data-role='tuesday-handover-mint']");
  if (hand && packLine) {
    hand.setAttribute(HANDOVER_ISSUE_ATTR, packLine);
    hand.setAttribute(HANDOVER_ISSUE_LAB_ATTR, "1");
  }
  return { asOf, line, target, elapsed: Number.isFinite(elapsed) ? elapsed : null, lab: true };
}

export default { paintIssueW8, W8_TARGET_S };
