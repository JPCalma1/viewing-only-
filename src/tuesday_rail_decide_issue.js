/**
 * Stamp Decide of this re-issue from GET catch.volumes.issue.decide.
 * import() via tuesday_rail_volume_paint — not on the entry graph.
 * Seeds only changed rows. Prior Approve stands. Never a painted 0.
 */

export const DECIDE_SEED_ATTR = "data-decide-issue-seed";
export const DECIDE_INTERPRETER_ATTR = "data-decide-issue-interpreter";
export const DECIDE_STOOD_ATTR = "data-decide-issue-stood";
export const DECIDE_LAB_ATTR = "data-decide-issue-lab";

const DROP = [DECIDE_SEED_ATTR, DECIDE_INTERPRETER_ATTR, DECIDE_STOOD_ATTR, DECIDE_LAB_ATTR];

/**
 * @param {HTMLElement|null|undefined} el
 * @param {object|null|undefined} state
 */
export function stampDecideIssue(el, state) {
  if (!el) return el;
  const issue = state && state.catch && state.catch.volumes && state.catch.volumes.issue;
  const decide = issue && issue.decide && typeof issue.decide === "object" ? issue.decide : null;
  const seeded = decide && Array.isArray(decide.seeded) ? decide.seeded : [];
  const interpreter = String((decide && decide.interpreter) || "").trim();
  if (!decide || !seeded.length || !interpreter || /%/.test(interpreter)) {
    for (const attr of DROP) el.removeAttribute(attr);
    return el;
  }
  const first = seeded[0] || {};
  const seed = [first.place, first.parameter, first.from, first.to].filter(Boolean).join(" ");
  el.setAttribute(DECIDE_SEED_ATTR, seed);
  el.setAttribute(DECIDE_INTERPRETER_ATTR, interpreter);
  const stood = String((decide.stood && decide.stood.line) || "").trim();
  if (stood) el.setAttribute(DECIDE_STOOD_ATTR, stood);
  else el.removeAttribute(DECIDE_STOOD_ATTR);
  el.setAttribute(DECIDE_LAB_ATTR, "1");
  return el;
}

export default { stampDecideIssue };
