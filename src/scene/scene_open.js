/**
 * NS-76. Open the smallest scene first, and ask before a large one.
 *
 * The static viewer does not read LUXON_SCENE_OPEN. The pick is off unless
 * the page opts in: ?scene_open=1, localStorage luxon.scene_open = "1", or
 * window.__LUXON_SCENE_OPEN. Off keeps today's first scene and loads it.
 * A one-scene manifest (including the primaryXktUrls shim) also stays on
 * that scene, with no ask.
 */

import { formatBytes } from "../scene_badge.js";
import { tr } from "../i18n.js";
import { optInOn } from "../lib/opt_in.js";

const SCENE_ON = new Set(["1", "true", "yes", "on"]);
const SCENE_OPEN_STORAGE_KEY = "luxon.scene_open";
/** AE-X3 names ~50 MB as where one XKT gets slow. Above this, ask. */
export const SCENE_ASK_BYTES = 50 * 1024 * 1024;

function sceneFlagOn(raw) {
  return SCENE_ON.has(String(raw ?? "").trim().toLowerCase());
}

export function sceneOpenEnabled(search) {
  try {
    if (typeof window !== "undefined" && sceneFlagOn(window.__LUXON_SCENE_OPEN)) return true;
    const params = new URLSearchParams(
      search != null ? String(search) : (typeof window !== "undefined" ? window.location?.search || "" : ""),
    );
    if (sceneFlagOn(params.get("scene_open"))) return true;
    if (typeof window !== "undefined") {
      return sceneFlagOn(window.localStorage?.getItem(SCENE_OPEN_STORAGE_KEY));
    }
  } catch {
    return false;
  }
  return false;
}

function sceneBytes(scene) {
  const n = Number(scene && scene.xktBytes);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Smallest known xktBytes. No sizes → the first scene, which is today's pick. */
function smallestScene(scenes) {
  const list = Array.isArray(scenes) ? scenes.filter((s) => s && s.xktUrl) : [];
  let best = null;
  let bestBytes = Infinity;
  for (const scene of list) {
    const bytes = sceneBytes(scene);
    if (bytes > 0 && bytes < bestBytes) {
      best = scene;
      bestBytes = bytes;
    }
  }
  return best || list[0] || null;
}

/**
 * URL main would hand to the loader. Flag off, or one scene: the first URL.
 * @param {Array<{xktUrl?: string, xktBytes?: string|number}>} scenes
 * @param {string} [search]
 */
export function openingSceneUrl(scenes, search) {
  const list = Array.isArray(scenes) ? scenes.filter((s) => s && s.xktUrl) : [];
  if (!list.length) return "";
  if (!sceneOpenEnabled(search) || list.length === 1) return list[0].xktUrl;
  return (smallestScene(list) || list[0]).xktUrl;
}

/**
 * Which scene to show, and whether to wait for Load.
 * Flag off matches main: the requested URL, else the first scene, and no ask.
 */
export function planSceneOpen(scenes, requestedUrl, search) {
  const list = Array.isArray(scenes) ? scenes.filter((s) => s && s.xktUrl) : [];
  const fallback = {
    sceneId: "scene-1",
    sceneLabel: "Scene 1",
    xktUrl: requestedUrl || "",
  };
  const matched = requestedUrl ? list.find((s) => s.xktUrl === requestedUrl) : null;
  if (!sceneOpenEnabled(search) || list.length <= 1) {
    return { scene: matched || list[0] || fallback, ask: false };
  }
  const scene = matched || smallestScene(list) || list[0] || fallback;
  return { scene, ask: sceneBytes(scene) > SCENE_ASK_BYTES };
}

/**
 * Soft gate. The scene stays unloaded until the button. Not a block.
 * @param {object} scene
 * @param {(scene: object) => void} onLoad
 * @param {Document} [doc]
 */
export function mountSceneLoadAsk(scene, onLoad, doc) {
  const documentRef = doc || (typeof document !== "undefined" ? document : null);
  if (!documentRef) return null;
  const existing = documentRef.getElementById("scene_load_ask");
  if (existing) existing.remove();
  const box = documentRef.createElement("div");
  box.id = "scene_load_ask";
  box.className = "scene-load-ask";
  const size = formatBytes(scene && scene.xktBytes);
  const text = documentRef.createElement("p");
  text.textContent = size
    ? tr("This scene is {size}. It stays unloaded until you load it.").replace("{size}", size)
    : tr("This scene stays unloaded until you load it.");
  box.appendChild(text);
  const button = documentRef.createElement("button");
  button.type = "button";
  button.className = "scene-load-ask-btn";
  button.textContent = tr("Load this scene");
  button.addEventListener("click", () => {
    box.remove();
    onLoad(scene);
  });
  box.appendChild(button);
  const host = documentRef.getElementById("scene_picker") || documentRef.body;
  if (host) host.appendChild(box);
  return box;
}

/**
 * NS-224/H6: plan the federated load behind the page opt-in. The opt-in is
 * checked inline BEFORE import() so a flag-off page fetches nothing; the
 * federated_scene module stays lazy. Off: no fetch, no paint.
 */
export function loadFederatedSceneIfEnabled(scenes, doc) {
  if (!optInOn("federated_scene")) return;
  void import("./federated_scene.js")
    .then((m) => m.paintFederatedSceneLoad(scenes, doc))
    .catch(() => {});
}
