/**
 * Stamp WELL 14 — thread help is the BASIS. Never a glossary click.
 * import() via tuesday_rail_volume_reader_paint — not on the entry graph.
 */
import { volumeHelpLine } from "./volume_help.js";

export const VOLUME_HELP_ROLE = "tuesday-volume-help";

/**
 * @param {HTMLElement|null|undefined} el
 * @param {HTMLElement|null|undefined} said
 * @param {object|null|undefined} state
 * @param {{ document?: Document }} [opts]
 */
export function stampVolumeHelp(el, said, state, opts = {}) {
  const doc = opts.document || el?.ownerDocument;
  if (!el || !said || !doc?.createElement) return null;
  const line = volumeHelpLine(state);
  let help = el.querySelector(`[data-role='${VOLUME_HELP_ROLE}']`);
  if (!line) {
    help?.remove();
    return null;
  }
  if (!help) {
    help = doc.createElement("span");
    help.setAttribute("data-role", VOLUME_HELP_ROLE);
    help.setAttribute("data-luxon-help", "1");
    said.insertAdjacentElement("afterend", help);
  }
  if (help.textContent !== line) help.textContent = line;
  help.setAttribute("aria-label", line);
  help.removeAttribute("data-help-step");
  help.removeAttribute("data-help-panel");
  help.classList.remove("luxon-pathway-btn--next");
  return help;
}

export default { VOLUME_HELP_ROLE, stampVolumeHelp };
