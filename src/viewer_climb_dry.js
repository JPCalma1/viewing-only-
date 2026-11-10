/**
 * Canvas read of Dry Open — sandbox / not live μ.
 * Reads state.runs from GET /v1/runtime/state. Never writes live = 1.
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
import { lastRuntimeState } from "./runtime_state_face.js";
import { XEOKIT_RUNTIME_AS_OF_TITLE } from "./xeokit_runtime_face.js";
import {
  lastSeeVolumes,
  paintSeeVolumeChip,
  sceneIdsFromDoc,
  viewerFromDoc,
} from "./viewer_climb_volume.js";

export const CANVAS_DRY_ATTR = "data-see-dry";
export const CANVAS_DRY_UNREAD = "unread";
export const CANVAS_DRY_SANDBOX = "sandbox / not live μ";
export const CANVAS_DRY_ID = "luxon-scene-dry-hud";
export const CANVAS_DRY_STYLE_ID = "luxon-scene-dry-hud-styles";
export const CANVAS_DRY_EXPLAIN =
  "Does: Dry Open names sandbox / not live μ from state.runs. Next: Approve on Platform Command writes live μ. Basis: unread if the dry pointer is off; never live = 1.";

const PANE_W =
  "min(560px, calc(100vw - var(--luxon-shell-rail-w, 380px) - 48px))";

const CSS = `
  #${CANVAS_DRY_ID} {
    position: fixed;
    left: calc(var(--luxon-shell-gutter, 12px) + ${PANE_W} + 8px);
    bottom: calc(var(--luxon-shell-bottom-h, 48px) + 92px);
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
  body:not(.has-spine) #${CANVAS_DRY_ID} { left: 12px; }
  body:has(#luxon_legacy_panels > [id$="_panel"].visible:not(.spine-rehosted)) #${CANVAS_DRY_ID},
  body.luxon-work-panel-open #${CANVAS_DRY_ID} {
    display: none !important;
  }
`;

function ensureStyles(doc) {
  if (!doc?.head || doc.getElementById(CANVAS_DRY_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = CANVAS_DRY_STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}

/**
 * @param {{ runs?: object|null, tickets?: object|null }} [reading]
 * @returns {string} sandbox line, unread, or "" when live μ already applied
 */
export function canvasDryLine(reading = {}) {
  const applied = Number(reading.tickets && reading.tickets.applied);
  if (Number.isFinite(applied) && applied > 0) return "";
  const runs = reading.runs;
  if (!runs || typeof runs !== "object" || !runs.present) return CANVAS_DRY_UNREAD;
  return CANVAS_DRY_SANDBOX;
}

/**
 * Paint the Dry Open chip. Never an Accept control. Never live = 1.
 * @param {Document|null} doc
 * @param {{ runs?: object|null, tickets?: object|null }} [reading]
 * @returns {HTMLElement|null}
 */
export function paintSeeDryChip(doc, reading = {}) {
  if (!doc?.createElement) return null;
  const line = canvasDryLine(reading);
  let el = doc.getElementById(CANVAS_DRY_ID);
  if (!line) {
    el?.remove();
    // Clear the plain unread sentence too — the read no longer needs it.
    lazySceneDiagnostics(doc, el, { key: "dry", sentence: "" });
    return null;
  }
  ensureStyles(doc);
  if (!el) {
    el = doc.createElement("div");
    el.id = CANVAS_DRY_ID;
    const canvas = doc.getElementById("xeokit_canvas");
    const parent = (canvas && canvas.parentElement) || doc.body;
    parent.appendChild(el);
  }
  const unread = line === CANVAS_DRY_UNREAD;
  el.setAttribute(CANVAS_DRY_ATTR, unread ? "unread" : "sandbox");
  el.removeAttribute("data-live");
  el.setAttribute("data-see-explain", CANVAS_DRY_EXPLAIN);
  el.textContent = tr(line);
  el.title = unread
    ? tr(XEOKIT_RUNTIME_AS_OF_TITLE)
    : tr("Preview only — nothing is saved until you Approve.");
  // C8: `sandbox / not live μ` and the bare `unread` token sit behind the
  // Diagnostics pill; an unread read keeps a plain sentence + its fix.
  lazySceneDiagnostics(doc, el, {
    key: "dry",
    sentence: unread ? tr("The dry-run preview could not be read just now.") : "",
    door: "manufacturing",
    label: tr("Open Platform Command →"),
  });
  applyCanvasChipGate(doc);
  return el;
}

/** Read last GET /v1/runtime/state — never invent live = 1. */
export function paintSeeDryChipFromState(doc, opts = {}) {
  const state = lastRuntimeState();
  const dry = paintSeeDryChip(doc, { runs: state?.runs, tickets: state?.tickets });
  const sceneIds = Array.isArray(opts.sceneIds) ? opts.sceneIds : sceneIdsFromDoc(doc);
  paintSeeVolumeChip(doc, {
    volumes: (state && state.catch && state.catch.volumes) || lastSeeVolumes(),
    sceneIds,
    viewer: opts.viewer || viewerFromDoc(doc),
  });
  return dry;
}

export default {
  CANVAS_DRY_ATTR,
  CANVAS_DRY_UNREAD,
  CANVAS_DRY_SANDBOX,
  CANVAS_DRY_ID,
  CANVAS_DRY_EXPLAIN,
  canvasDryLine,
  paintSeeDryChip,
  paintSeeDryChipFromState,
};
