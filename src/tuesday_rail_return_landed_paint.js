/**
 * Stamp mill landed_as beside the Return cell.
 * import() via paintRailPack — not on the entry graph.
 */
import { returnLandedLine } from "./return_pack_face.js";

export const RETURN_LANDED_ROLE = "tuesday-return-landed";

/**
 * @param {HTMLElement|null|undefined} el  Return rail cell
 * @param {object|null|undefined} step
 * @param {{ document?: Document }} [opts]
 */
export function stampReturnLanded(el, step, opts = {}) {
  const doc = opts.document || el?.ownerDocument;
  if (!el || !doc?.createElement) return null;
  const host = el.parentElement || el;
  const line = returnLandedLine(step);
  let note = host.querySelector(`[data-role='${RETURN_LANDED_ROLE}']`);
  if (!line) {
    note?.remove();
    return null;
  }
  if (!note) {
    note = doc.createElement("p");
    note.setAttribute("data-role", RETURN_LANDED_ROLE);
    if (el.insertAdjacentElement) el.insertAdjacentElement("afterend", note);
    else host.appendChild(note);
  }
  note.textContent = line;
  return note;
}

export default { RETURN_LANDED_ROLE, stampReturnLanded };
