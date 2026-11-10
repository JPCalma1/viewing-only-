/**
 * Owner STEP canvas wait — named Open the snapshot with the Versions click.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";

export const VIEWER_NOT_READY_LINE = "Viewer not ready — Open the snapshot first.";

/**
 * @param {HTMLElement|null|undefined} el
 * @param {object} [opts]
 * @returns {HTMLElement|null|undefined}
 */
export function viewerNotReadyStatus(el, opts = {}) {
  if (!el) return el;
  el.textContent = tr(VIEWER_NOT_READY_LINE);
  el.appendChild(pathwayButton("Open Versions →", { id: "versions" }, opts));
  return el;
}
