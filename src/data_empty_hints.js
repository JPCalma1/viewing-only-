/**
 * Honest empty hints for the Data panel BOQ / scope tables when the open
 * snapshot has no CSV artifacts (typical for owner STP-only bids: the canvas
 * loads glTF but publish did not mint boq_lines.csv / scope_matrix.csv).
 * Kept out of main.js for file-budget reasons.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";

const COPY = Object.freeze({
  boq:
    "No BOQ on this snapshot — owner STEP preview only (canvas ≠ library). " +
    "BOQ lines mint after Process when Hotel BOQ Format.xlsx is in the kit (root BOQ Format/ or _uploads/).",
  scope:
    "No scope matrix on this snapshot — owner STEP preview only (canvas ≠ library). " +
    "Scope rows mint after Process when Hotel BOQ Format.xlsx is in the kit (root BOQ Format/ or _uploads/).",
});

/**
 * Render the honest empty state into a hint element (text + Versions pathway).
 * @param {HTMLElement|null} hintEl
 * @param {"boq"|"scope"} kind
 */
export function setDataEmptyHint(hintEl, kind) {
  if (!hintEl) return;
  hintEl.replaceChildren();
  const doc = hintEl.ownerDocument || document;
  const span = doc.createElement("span");
  span.textContent = tr(COPY[kind] || COPY.boq);
  hintEl.appendChild(span);
  hintEl.appendChild(doc.createTextNode(" "));
  hintEl.appendChild(
    pathwayButton("Process in Versions →", { id: "versions" }, {
      document: doc,
      quiet: true,
    }),
  );
}
