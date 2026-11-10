/**
 * Canvas pick policy — exact id only. Unmatched may seed Decision Space.
 * Never guessed geometry. Never Process now.
 */
import { tr } from "./i18n.js";
import { applyCanvasChipGate } from "./viewer_climb_chip_gate.js";
// C8: scene_diagnostics is lazy — it must never enter the entry chunk
// (bundle-size gate: entry never rises). Fire-and-forget on paint.
function lazySceneDiagnostics(doc, el) {
  import("./scene_diagnostics.js")
    .then((m) => m.registerSceneChip(doc, el))
    .catch(() => {});
}

export const CANVAS_PICK_ATTR = "data-see-pick";
export const CANVAS_PICK_EXACT = "exact-match only";
export const CANVAS_PICK_UNMATCHED = "unmatched — seed Decision Space";
export const CANVAS_PICK_ID = "luxon-scene-pick-hud";
export const CANVAS_PICK_STYLE_ID = "luxon-scene-pick-hud-styles";
export const CANVAS_PICK_EVENT = "luxon-see-pick";
export const CANVAS_PICK_EXPLAIN =
  "Does: exact scene id only. Next: unmatched may seed Decision Space. Basis: never guessed geometry; never Process now.";

const PANE_W =
  "min(560px, calc(100vw - var(--luxon-shell-rail-w, 380px) - 48px))";

const CSS = `
  #${CANVAS_PICK_ID} {
    position: fixed;
    left: calc(var(--luxon-shell-gutter, 12px) + ${PANE_W} + 8px);
    bottom: calc(var(--luxon-shell-bottom-h, 48px) + 116px);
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
  body:not(.has-spine) #${CANVAS_PICK_ID} { left: 12px; }
  body:has(#luxon_legacy_panels > [id$="_panel"].visible:not(.spine-rehosted)) #${CANVAS_PICK_ID},
  body.luxon-work-panel-open #${CANVAS_PICK_ID} {
    display: none !important;
  }
`;

function ensureStyles(doc) {
  if (!doc?.head || doc.getElementById(CANVAS_PICK_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = CANVAS_PICK_STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}

export function bindSeePick(canvas, onPick) {
  if (!canvas) return false;
  if (typeof onPick === "function") canvas.__luxonOnPick = onPick;
  if (canvas.dataset.seePickBound === "1") return true;
  canvas.dataset.seePickBound = "1";
  canvas.addEventListener(CANVAS_PICK_EVENT, (ev) => {
    const glance = canvas.ownerDocument && canvas.ownerDocument.getElementById("scene_proposal_glance");
    const fn = canvas.__luxonOnPick || (glance && glance.__luxonOnPick);
    if (typeof fn === "function") {
      fn(ev && ev.detail && typeof ev.detail === "object" ? ev.detail : {});
    }
  });
  return true;
}

export function paintSeePickChip(doc, reading = {}) {
  if (!doc?.createElement) return null;
  ensureStyles(doc);
  let el = doc.getElementById(CANVAS_PICK_ID);
  if (!el) {
    el = doc.createElement("div");
    el.id = CANVAS_PICK_ID;
    const canvas = doc.getElementById("xeokit_canvas");
    const parent = (canvas && canvas.parentElement) || doc.body;
    parent.appendChild(el);
  }
  bindSeePick(doc.getElementById("xeokit_canvas"));
  const unmatched = Boolean(reading.unmatched);
  el.setAttribute(CANVAS_PICK_ATTR, unmatched ? "unmatched" : "exact");
  el.setAttribute("data-see-explain", CANVAS_PICK_EXPLAIN);
  el.textContent = unmatched ? tr(CANVAS_PICK_UNMATCHED) : tr(CANVAS_PICK_EXACT);
  el.title = tr("Exact-match pick only. Unmatched may seed Decision Space. Never Process now.");
  // C8: `exact-match only` is an internals token — behind the Diagnostics pill.
  lazySceneDiagnostics(doc, el);
  applyCanvasChipGate(doc);
  return el;
}

export default {
  CANVAS_PICK_ATTR,
  CANVAS_PICK_EXACT,
  CANVAS_PICK_UNMATCHED,
  CANVAS_PICK_ID,
  CANVAS_PICK_EVENT,
  CANVAS_PICK_EXPLAIN,
  bindSeePick,
  paintSeePickChip,
};
