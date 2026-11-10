/**
 * Deferred xeokit Viewer boot (TARGET_STATE P5 T2).
 *
 * Cold landing returns null and never calls `import("@xeokit/xeokit-sdk")`.
 * A scene URL (?manifest= / ?xkt= / ?gltf= / guest demo) loads the chunk
 * and constructs the one Viewer. Opening a snapshot navigates (reload)
 * with ?manifest= — the engine lands on that load, not on the empty portal.
 */

import { shouldLoadXeokitEngine } from "./xeokit_scene_gate.js";

/**
 * @param {{
 *   rawManifest?: string,
 *   rawXkt?: string,
 *   rawGltf?: string,
 *   loadSdk: () => Promise<unknown>,
 *   createViewer: () => object,
 *   onLoadError?: (err: unknown) => void,
 * }} opts
 * @returns {Promise<object|null>}
 */
export async function bootXeokitViewerIfSceneRequested(opts = {}) {
  const { loadSdk, createViewer, onLoadError } = opts;
  if (!shouldLoadXeokitEngine(opts)) return null;
  try {
    await loadSdk();
  } catch (err) {
    if (typeof onLoadError === "function") onLoadError(err);
    throw err instanceof Error ? err : new Error(String(err));
  }
  const viewer = createViewer();
  if (typeof window !== "undefined") window.__luxon_viewer__ = viewer;
  void import("./loop_hud.js").then((m) => m.mountLoopHud?.()).catch(() => {});
  void import("./loop_state_paint.js").then((m) => m.mountLoopStatePaint?.()).catch(() => {});
  return viewer;
}
