/**
 * Generation glance — what this Open minted (CSV · STEP · envelope-DXF).
 *
 * Server pack.generation is the authority. Chat and Outputs share this
 * formatter so the AA does not have to ask Chat to see file land.
 * Never invents counts. Absent glance = Request reprocess → Approve, not silence.
 *
 * Doctrine: NEUTRAL_ARTIFACT_FACE · FABLE_PROMPT.md hop 4
 */

import { tr } from "./i18n.js";

export const GENERATION_GLANCE_ABSENT =
  "No generation summary for this bid yet — Request reprocess starts a dry; Approve writes live so the droplet can echo what it minted.";

export const GENERATION_GLANCE_DWG_HONESTY =
  "Generated STEP is on-demand. Authored DWG/DXF stay people's work.";

/**
 * @param {object|null|undefined} glance  pack.generation (present === true)
 * @returns {string[]}
 */
export function generationGlanceLines(glance) {
  const g = glance && typeof glance === "object" ? glance : null;
  if (!g || g.present !== true) return [tr(GENERATION_GLANCE_ABSENT)];
  const lines = [];
  lines.push(
    tr("Process minted: {n} CSV files.").replace("{n}", String(Number(g.csv_files) || 0)),
  );
  const dxf = Number(g.dxf_envelopes) || 0;
  lines.push(
    dxf > 0
      ? tr("Envelope-DXF blanks minted (cut-list, not tool-paths).")
      : tr("No envelope DXF — PDF-only bid or no CAD geometry yet."),
  );
  const glb = Number(g.owner_glb) || 0;
  if (glb > 0) {
    lines.push(tr("Owner GLB minted: {n}.").replace("{n}", String(glb)));
  }
  if (g.boq_placeholder_ifc === true) {
    lines.push(tr("BOQ placeholder IFC minted (property-only, not authored BIM)."));
  }
  lines.push(
    g.occt_brep === true
      ? tr("OCC B-rep STEP was enabled on the droplet.")
      : tr("STEP mints are the parametric envelope (OCC B-rep off)."),
  );
  lines.push(tr(GENERATION_GLANCE_DWG_HONESTY));
  return lines;
}

/**
 * Paint the as-of generation strip. Replaces host children.
 * @param {HTMLElement|null} host
 * @param {object|null|undefined} glance
 */
export function paintGenerationGlance(host, glance) {
  if (!host) return;
  host.replaceChildren();
  host.dataset.generationGlance = "1";
  const g = glance && typeof glance === "object" ? glance : null;
  const present = Boolean(g && g.present === true);
  host.dataset.generationPresent = present ? "1" : "0";
  const title = document.createElement("div");
  title.className = "generation-glance-title";
  title.textContent = tr("As of this run — what this bid generated");
  host.appendChild(title);
  for (const line of generationGlanceLines(g)) {
    const p = document.createElement("div");
    p.className = "generation-glance-line";
    p.textContent = line;
    host.appendChild(p);
  }
}
