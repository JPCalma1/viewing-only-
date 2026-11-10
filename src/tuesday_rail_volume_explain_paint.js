/**
 * Stamp the L7 unread / stale explain on Command.
 * import() via tuesday_rail_volume_paint — not on the entry graph.
 */
import { volumeExplainLine } from "./volume_explain.js";

export const VOLUME_EXPLAIN_ROLE = "tuesday-volume-explain";

/**
 * @param {HTMLElement|null|undefined} el  data-event-volume host
 * @param {object|null|undefined} state
 * @param {{ document?: Document }} [opts]
 */
export function stampVolumeExplain(el, state, opts = {}) {
  const doc = opts.document || el?.ownerDocument;
  if (!el || !doc?.createElement) return null;
  const line = volumeExplainLine(state);
  let said = el.querySelector(`[data-role='${VOLUME_EXPLAIN_ROLE}']`);
  if (!line || /%/.test(line)) {
    said?.remove();
    return null;
  }
  if (!said) {
    said = doc.createElement("p");
    said.setAttribute("data-role", VOLUME_EXPLAIN_ROLE);
    el.appendChild(said);
  }
  said.textContent = line;
  said.setAttribute("aria-label", line);
  return said;
}

export default { VOLUME_EXPLAIN_ROLE, stampVolumeExplain };
