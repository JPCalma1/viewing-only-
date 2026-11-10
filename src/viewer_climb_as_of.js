/**
 * See As of now — canvas button that re-reads Decision Space.
 * The button is the face. Never Accept. Never an edit.
 */
import { tr } from "./i18n.js";
import { applyCanvasChipGate } from "./viewer_climb_chip_gate.js";
import { SEE_STATEFUL_VIEW } from "./viewer_climb_mesh.js";
import {
  XEOKIT_RUNTIME_AS_OF_DISABLED,
  XEOKIT_RUNTIME_AS_OF_TITLE,
} from "./xeokit_runtime_face.js";

export { SEE_STATEFUL_VIEW };

export const SCENE_AS_OF_ID = "scene_as_of_btn";
export const SCENE_AS_OF_STYLE_ID = "luxon-scene-as-of-styles";

const PANE_W =
  "min(560px, calc(100vw - var(--luxon-shell-rail-w, 380px) - 48px))";

export const SCENE_AS_OF_CSS = `
  #${SCENE_AS_OF_ID} {
    position: fixed;
    left: calc(var(--luxon-shell-gutter, 12px) + ${PANE_W} + 8px);
    bottom: calc(var(--luxon-shell-bottom-h, 48px) + 12px);
    z-index: 4;
  }
  body:not(.has-spine) #${SCENE_AS_OF_ID} {
    left: 12px;
  }
  body:has(#luxon_legacy_panels > [id$="_panel"].visible:not(.spine-rehosted)) #${SCENE_AS_OF_ID},
  body:has(#versions_panel.visible) #${SCENE_AS_OF_ID},
  body.luxon-work-panel-open #${SCENE_AS_OF_ID} {
    display: none !important;
  }
`;

export function ensureAsOfStyles(doc = typeof document !== "undefined" ? document : null) {
  if (!doc?.head || doc.getElementById(SCENE_AS_OF_STYLE_ID)) return false;
  const style = doc.createElement("style");
  style.id = SCENE_AS_OF_STYLE_ID;
  style.textContent = SCENE_AS_OF_CSS;
  doc.head.appendChild(style);
  return true;
}

/**
 * Persistent canvas control. Click re-reads the as-of mesh.
 * @param {{
 *   document?: Document,
 *   onRefresh?: () => void,
 *   getPrefix?: () => string,
 * }} [opts]
 */
export function mountAsOfButton(opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  if (!doc || !doc.createElement) return { el: null, click: () => {} };
  ensureAsOfStyles(doc);
  const canvas = doc.getElementById("xeokit_canvas");
  const parent = (canvas && canvas.parentElement) || doc.body;
  let btn = doc.getElementById(SCENE_AS_OF_ID);
  if (!btn) {
    btn = doc.createElement("button");
    btn.type = "button";
    btn.id = SCENE_AS_OF_ID;
    btn.className = "luxon-pathway-btn";
    btn.dataset.sceneAsOf = "1";
    if (canvas && canvas.nextSibling) parent.insertBefore(btn, canvas.nextSibling);
    else parent.appendChild(btn);
  }
  btn.textContent = tr("As of now");
  btn.setAttribute("aria-label", tr("As of now"));
  function syncEnabled() {
    const prefix = typeof opts.getPrefix === "function" ? String(opts.getPrefix() || "").trim() : "";
    btn.disabled = !prefix;
    btn.title = prefix
      ? tr(XEOKIT_RUNTIME_AS_OF_TITLE)
      : tr(XEOKIT_RUNTIME_AS_OF_DISABLED);
  }
  syncEnabled();
  if (btn.dataset.sceneAsOfBound !== "1") {
    btn.dataset.sceneAsOfBound = "1";
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      try {
        opts.onRefresh?.();
      } catch {
        /* refresh is best-effort */
      }
    });
  }
  applyCanvasChipGate(doc);
  return { el: btn, click: () => btn.click(), syncEnabled };
}

export default {
  SEE_STATEFUL_VIEW,
  SCENE_AS_OF_ID,
  SCENE_AS_OF_CSS,
  ensureAsOfStyles,
  mountAsOfButton,
};
