/**
 * Canvas read of which scene ids the mesh accommodates.
 * Proposed / open only. Decided solids stay evidence. Never a percent.
 * Standalone leaf so the entry graph does not pull this paint.
 */
import { tr } from "./i18n.js";
import { applyCanvasChipGate } from "./viewer_climb_chip_gate.js";
// C8: scene_diagnostics is lazy — it must never enter the entry chunk
// (bundle-size gate: entry never rises). Fire-and-forget on paint.
function lazySceneDiagnostics(doc, el, unread) {
  import("./scene_diagnostics.js")
    .then((m) => {
      m.registerSceneChip(doc, el);
      if (unread) m.paintSceneUnread(doc, unread);
    })
    .catch(() => {});
}
import { XEOKIT_RUNTIME_AS_OF_TITLE, XEOKIT_RUNTIME_HUD_TITLE } from "./xeokit_runtime_face.js";
import { decidedSceneTargets } from "./viewer_climb_mesh.js";

export const CANVAS_MESH_ATTR = "data-see-mesh";
export const CANVAS_MESH_UNREAD = "unread";
export const CANVAS_MESH_NONE = "none";
export const CANVAS_MESH_ID = "luxon-scene-mesh-hud";
export const CANVAS_MESH_STYLE_ID = "luxon-scene-mesh-hud-styles";
export const CANVAS_MESH_EVIDENCE_ATTR = "data-see-evidence";
export const CANVAS_MESH_EXPLAIN =
  "Does: mesh names only proposed/open scene ids. Next: Accept on Decision Space. Basis: decided solids stay evidence; unread if the list is off.";

const PANE_W =
  "min(560px, calc(100vw - var(--luxon-shell-rail-w, 380px) - 48px))";

const CSS = `
  #${CANVAS_MESH_ID} {
    position: fixed;
    left: calc(var(--luxon-shell-gutter, 12px) + ${PANE_W} + 8px);
    bottom: calc(var(--luxon-shell-bottom-h, 48px) + 68px);
    z-index: 4;
    max-width: min(420px, calc(100vw - ${PANE_W} - var(--luxon-shell-rail-w, 380px) - 56px));
    font-size: var(--lux-fs-sm, 0.875rem);
    color: var(--lux-text-2, #b9c1cc);
    background: rgba(22, 25, 31, 0.85);
    padding: 3px 8px;
    border-radius: 6px;
    border: 1px solid #3a4250;
    pointer-events: none;
  }
  body:not(.has-spine) #${CANVAS_MESH_ID} { left: 12px; }
  body:has(#luxon_legacy_panels > [id$="_panel"].visible:not(.spine-rehosted)) #${CANVAS_MESH_ID},
  body.luxon-work-panel-open #${CANVAS_MESH_ID} {
    display: none !important;
  }
`;

function ensureStyles(doc) {
  if (!doc?.head || doc.getElementById(CANVAS_MESH_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = CANVAS_MESH_STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}

/**
 * Named mesh line — live ids only, or none / unread.
 * Never a percent. Never a decided id.
 * @param {{ targets?: string[]|null, unread?: boolean }} [reading]
 * @returns {string}
 */
export function canvasMeshLine(reading = {}) {
  if (reading.unread) return CANVAS_MESH_UNREAD;
  const ids = [
    ...new Set((Array.isArray(reading.targets) ? reading.targets : []).map(String).filter(Boolean)),
  ];
  if (!ids.length) return CANVAS_MESH_NONE;
  return `mesh: ${ids.join(" · ")}`;
}

/**
 * Paint the See mesh chip. Last look — never an Accept control.
 * @param {Document|null} doc
 * @param {{ targets?: string[]|null, unread?: boolean }} [reading]
 * @returns {HTMLElement|null}
 */
export function paintSeeMeshChip(doc, reading = {}) {
  if (!doc?.createElement) return null;
  ensureStyles(doc);
  let el = doc.getElementById(CANVAS_MESH_ID);
  if (!el) {
    el = doc.createElement("div");
    el.id = CANVAS_MESH_ID;
    const canvas = doc.getElementById("xeokit_canvas");
    const parent = (canvas && canvas.parentElement) || doc.body;
    parent.appendChild(el);
  }
  const unread = Boolean(reading.unread);
  const line = canvasMeshLine({ targets: reading.targets, unread });
  const empty = line === CANVAS_MESH_NONE;
  const evidence = [
    ...new Set(
      (Array.isArray(reading.evidence)
        ? reading.evidence
        : decidedSceneTargets(reading.entries, reading.sceneIds)
      ).map(String).filter(Boolean),
    ),
  ];
  el.setAttribute(CANVAS_MESH_ATTR, unread ? "unread" : empty ? "none" : "1");
  if (!unread && evidence.length) el.setAttribute(CANVAS_MESH_EVIDENCE_ATTR, evidence.join(" "));
  else el.removeAttribute(CANVAS_MESH_EVIDENCE_ATTR);
  el.setAttribute("data-see-explain", CANVAS_MESH_EXPLAIN);
  el.textContent = unread || empty ? tr(line) : line;
  el.title = unread
    ? tr(XEOKIT_RUNTIME_AS_OF_TITLE)
    : tr("Mesh accommodates only undecided — decided solids stay as evidence.");
  if (!unread && !empty) el.title = `${el.title} ${tr(XEOKIT_RUNTIME_HUD_TITLE)}`;
  // C8: `mesh: …` and the bare `unread` token sit behind the Diagnostics pill;
  // an unread read keeps a plain sentence + its fix.
  lazySceneDiagnostics(doc, el, {
    key: "mesh",
    sentence: unread ? tr("The scene read could not be refreshed just now.") : "",
    door: "manufacturing",
    label: tr("Open Platform Command →"),
  });
  applyCanvasChipGate(doc);
  return el;
}

export default {
  CANVAS_MESH_ATTR,
  CANVAS_MESH_EVIDENCE_ATTR,
  CANVAS_MESH_UNREAD,
  CANVAS_MESH_NONE,
  CANVAS_MESH_ID,
  CANVAS_MESH_EXPLAIN,
  canvasMeshLine,
  paintSeeMeshChip,
};
