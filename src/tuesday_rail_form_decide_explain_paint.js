/**
 * Stamp Decide Form as a sibling explain. import() via form paint.
 * Not on the entry graph.
 */
import { formDecideExplainLine } from "./form_decide_explain.js";

export const FORM_DECIDE_EXPLAIN_ROLE = "tuesday-form-decide-explain";

/**
 * @param {HTMLElement|null|undefined} el  Decide rail cell
 * @param {object|null|undefined} step
 * @param {{ document?: Document }} [opts]
 */
export function stampFormDecideExplain(el, step, opts = {}) {
  const doc = opts.document || el?.ownerDocument;
  if (!el || !doc?.createElement) return null;
  const host = el.parentElement || el;
  const line = formDecideExplainLine(step);
  let said = host.querySelector(`[data-role='${FORM_DECIDE_EXPLAIN_ROLE}']`);
  if (!line || /%/.test(line)) {
    said?.remove();
    return null;
  }
  if (!said) {
    said = doc.createElement("p");
    said.setAttribute("data-role", FORM_DECIDE_EXPLAIN_ROLE);
    said.style.display = "block";
    if (el.parentElement) el.insertAdjacentElement("afterend", said);
    else host.appendChild(said);
  }
  said.textContent = line;
  said.setAttribute("aria-label", line);
  return said;
}

export default { FORM_DECIDE_EXPLAIN_ROLE, stampFormDecideExplain };
