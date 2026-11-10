/**
 * Stamp Open Form pick unread as a sibling explain. import() from paintRailOpen.
 * Not on the entry graph. Machine attrs stay on tuesday_rail_form_paint.js.
 */
import { formPickExplainLine } from "./form_pick_explain.js";
import { stampFormPickPathway } from "./tuesday_rail_form_pick_pathway_paint.js";

export const FORM_PICK_EXPLAIN_ROLE = "tuesday-form-pick-explain";

/**
 * @param {HTMLElement|null|undefined} el  Open rail cell
 * @param {object|null|undefined} step
 * @param {{ document?: Document }} [opts]
 */
export function stampFormPickExplain(el, step, opts = {}) {
  const doc = opts.document || el?.ownerDocument;
  if (!el || !doc?.createElement) return null;
  const host = el.parentElement || el;
  const line = formPickExplainLine(step);
  let said = host.querySelector(`[data-role='${FORM_PICK_EXPLAIN_ROLE}']`);
  if (!line || /%/.test(line)) {
    said?.remove();
    stampFormPickPathway(el, step, opts);
    return null;
  }
  if (!said) {
    said = doc.createElement("p");
    said.setAttribute("data-role", FORM_PICK_EXPLAIN_ROLE);
    said.style.display = "block";
    if (el.parentElement) el.insertAdjacentElement("afterend", said);
    else host.appendChild(said);
  }
  said.textContent = line;
  said.setAttribute("aria-label", line);
  stampFormPickPathway(el, step, opts);
  return said;
}

export default { FORM_PICK_EXPLAIN_ROLE, stampFormPickExplain };
