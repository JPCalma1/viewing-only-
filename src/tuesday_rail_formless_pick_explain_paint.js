/**
 * Stamp Open Formless pick unread as a sibling explain. import() from paintRailOpen.
 * Not on the entry graph.
 */
import { formlessPickExplainLine } from "./formless_pick_explain.js";
import { stampFormlessPickPathway } from "./tuesday_rail_formless_pick_pathway_paint.js";

export const FORMLESS_PICK_EXPLAIN_ROLE = "tuesday-formless-pick-explain";

/**
 * @param {HTMLElement|null|undefined} el  Open rail cell
 * @param {object|null|undefined} step
 * @param {{ document?: Document }} [opts]
 */
export function stampFormlessPickExplain(el, step, opts = {}) {
  const doc = opts.document || el?.ownerDocument;
  if (!el || !doc?.createElement) return null;
  const host = el.parentElement || el;
  const line = formlessPickExplainLine(step);
  let said = host.querySelector(`[data-role='${FORMLESS_PICK_EXPLAIN_ROLE}']`);
  if (!line || /%/.test(line)) {
    said?.remove();
    stampFormlessPickPathway(el, step, opts);
    return null;
  }
  if (!said) {
    said = doc.createElement("p");
    said.setAttribute("data-role", FORMLESS_PICK_EXPLAIN_ROLE);
    said.style.display = "block";
    const after =
      host.querySelector("[data-role='tuesday-form-pick-pathway']") ||
      host.querySelector("[data-role='tuesday-form-pick-explain']") ||
      el;
    if (after && after.parentElement) after.insertAdjacentElement("afterend", said);
    else host.appendChild(said);
  }
  said.textContent = line;
  said.setAttribute("aria-label", line);
  stampFormlessPickPathway(el, step, opts);
  return said;
}

export default { FORMLESS_PICK_EXPLAIN_ROLE, stampFormlessPickExplain };
