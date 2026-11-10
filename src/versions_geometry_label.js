/**
 * Relabel Active Open buttons when canvas geometry state changes.
 * Kept out of versions_panel.js (file budget).
 */

import { tr } from "./i18n.js";
import { hasOpenGeometry } from "./viewer_geometry_state.js";

/**
 * @param {ParentNode|null|undefined} tableBody
 */
export function relabelCurrentOpenButtons(tableBody) {
  if (!tableBody || typeof tableBody.querySelectorAll !== "function") return;
  const geo = hasOpenGeometry();
  const label = geo ? tr("Loaded") : tr("Opened — no 3D");
  tableBody.querySelectorAll("[data-versions-current-open]").forEach((el) => {
    if (!(el instanceof HTMLButtonElement)) return;
    el.textContent = label;
    el.disabled = geo;
  });
}
