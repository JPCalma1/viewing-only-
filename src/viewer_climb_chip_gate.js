/**
 * Canvas climb chips (seek, exact-match, unread, As of now) paint on the
 * See canvas. A cold landing has no scene — the engine stays unloaded —
 * so those chips stay in the DOM and stay quiet until a scene URL or a
 * real model is loaded. Locked strings are not touched here.
 */
import { isGuestModeRequested } from "./guest_mode.js";
import { shouldLoadXeokitEngine } from "./xeokit_scene_gate.js";

export const CANVAS_SCENE_LOADED_CLASS = "luxon-scene-loaded";
export const CANVAS_CHIP_GATE_STYLE_ID = "luxon-canvas-chip-gate-styles";

/** Same ids the paint modules own. Held, not renamed. */
export const CANVAS_CHIP_IDS = Object.freeze([
  "luxon-scene-volume-hud",
  "luxon-scene-pick-hud",
  "luxon-scene-mesh-hud",
  "luxon-scene-dry-hud",
  "scene_as_of_btn",
]);

const CSS = `
  body:not(.${CANVAS_SCENE_LOADED_CLASS}) #luxon-scene-volume-hud,
  body:not(.${CANVAS_SCENE_LOADED_CLASS}) #luxon-scene-pick-hud,
  body:not(.${CANVAS_SCENE_LOADED_CLASS}) #luxon-scene-mesh-hud,
  body:not(.${CANVAS_SCENE_LOADED_CLASS}) #luxon-scene-dry-hud,
  body:not(.${CANVAS_SCENE_LOADED_CLASS}) #scene_as_of_btn {
    display: none !important;
  }
`;

function ensureStyles(doc) {
  if (!doc?.head || doc.getElementById(CANVAS_CHIP_GATE_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = CANVAS_CHIP_GATE_STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}

/** A scene URL is the same signal that boots xeokit. Guest demo counts. */
export function sceneRequested(href) {
  const link = String(href || "");
  if (!link) return false;
  if (isGuestModeRequested(link)) return true;
  try {
    const url = new URL(link, "http://localhost");
    return shouldLoadXeokitEngine({
      rawManifest: url.searchParams.get("manifest") || "",
      rawXkt: url.searchParams.get("xkt") || "",
      rawGltf: url.searchParams.get("gltf") || "",
    });
  } catch {
    return false;
  }
}

function viewerHasModel(doc) {
  try {
    const win = (doc && doc.defaultView) || (typeof window !== "undefined" ? window : null);
    const viewer = win && win.__luxon_viewer__;
    if (!viewer || viewer.__luxonLanding) return false;
    const models = viewer.scene && viewer.scene.models;
    return Boolean(models && Object.keys(models).length);
  } catch {
    return false;
  }
}

/**
 * @param {Document|null|undefined} doc
 * @param {string} [href]
 */
export function canvasSceneLoaded(doc, href) {
  const win = (doc && doc.defaultView) || (typeof window !== "undefined" ? window : null);
  const link = href || (win && win.location && win.location.href) || "";
  if (sceneRequested(link)) return true;
  return viewerHasModel(doc);
}

/**
 * Hide every canvas climb chip until a scene is loaded. Elements stay.
 * @param {Document|null|undefined} doc
 * @returns {boolean} true when the chips may show
 */
export function applyCanvasChipGate(doc) {
  if (!doc?.getElementById) return false;
  ensureStyles(doc);
  const loaded = canvasSceneLoaded(doc);
  if (doc.body) doc.body.classList.toggle(CANVAS_SCENE_LOADED_CLASS, loaded);
  for (const id of CANVAS_CHIP_IDS) {
    const el = doc.getElementById(id);
    if (el) el.hidden = !loaded;
  }
  return loaded;
}
