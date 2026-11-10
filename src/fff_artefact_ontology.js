/**
 * FFF artefact ontology — evidence for physical Form · Formless · Fix.
 *
 * Primary truth: FFF = physical items (object · area/surface path · fittings).
 * Files are evidence carriers only — never a document taxonomy,
 * never "Fix = PDF". Paperwork must not leak into modality streams
 * (Fix stays fittings / RCD²). No naming convention required.
 */

import {
  FFF_ARTEFACT_ONTOLOGY_FACE,
  FFF_ARTEFACT_TRACE_LINE,
} from "./sos_doctrine.js";

// Sealed faces live in sos_doctrine.js; re-exported here for teaching surfaces.
export { FFF_ARTEFACT_ONTOLOGY_FACE, FFF_ARTEFACT_TRACE_LINE };

/**
 * Lean per-stage rows for teaching surfaces (deposit how-to, Help).
 * panelId = where that physical item's evidence lands / gets cleared today.
 */
export const FFF_ARTEFACT_STAGES = Object.freeze([
  Object.freeze({
    id: "form",
    question: "Form",
    line: "Form — physical objects. Evidence: .step / .ifc / 3D · ONM axes → STEP library after Process + Open.",
    panelId: "components",
  }),
  Object.freeze({
    id: "formless",
    question: "Formless",
    line: "Formless — physical area/surface path. Evidence: CAD sections · details · standards · connection maps → Pattern / ONM / Document Control.",
    panelId: "loop_monitor",
  }),
  Object.freeze({
    id: "fix",
    question: "Fix",
    line: "Fix — physical fittings (placement). Evidence: approvals · product data · BOQ / POs → RCD / Withdraw / Purchase Orders (paperwork is not the Fix).",
    panelId: "rcd",
  }),
]);

/**
 * Append the ontology as compact teaching lines (no new chrome; caller
 * decides the host — typically inside an existing <details>).
 * @param {HTMLElement} host
 * @param {{ document?: Document, tr?: (s: string) => string }} [opts]
 */
export function appendFffArtefactOntology(host, opts = {}) {
  if (!host) return;
  const doc = opts.document || host.ownerDocument || document;
  const t = typeof opts.tr === "function" ? opts.tr : (s) => s;

  const face = doc.createElement("p");
  face.dataset.fffArtefactOntology = "1";
  face.textContent = t(FFF_ARTEFACT_ONTOLOGY_FACE);
  host.appendChild(face);

  const list = doc.createElement("ul");
  list.dataset.fffArtefactStages = "1";
  list.style.cssText = "margin:4px 0 6px;padding-left:16px";
  for (const stage of FFF_ARTEFACT_STAGES) {
    const li = doc.createElement("li");
    li.dataset.fffArtefactStage = stage.id;
    li.textContent = `${stage.question} — ${t(stage.line)}`;
    list.appendChild(li);
  }
  host.appendChild(list);

  const trace = doc.createElement("p");
  trace.dataset.fffArtefactTrace = "1";
  trace.textContent = t(FFF_ARTEFACT_TRACE_LINE);
  host.appendChild(trace);
}
