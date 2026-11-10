/**
 * Live open-snapshot manifest for panels that cannot take drawer props
 * (file-budget). Set on every manifest load; STEP Library reads ownerGltf.files.
 */

import { canvasFactsEnabled, pickBindingEnabled } from "./state/address.js";

let _openManifest = null;

/** @param {object|null|undefined} manifest */
export function setOpenManifest(manifest) {
  _openManifest =
    manifest && typeof manifest === "object" ? manifest : null;
  // NS-249 round 1 (11-09 audit B4, R12): the canvas facts table mounts only when
  // its viewer opt-in is on; the chunk loads lazily so the entry never grows.
  if (canvasFactsEnabled()) {
    void import("./scene/canvas_facts_mount.js")
      .then((m) => m.mountCanvasFactsTable(_openManifest))
      .catch(() => {});
  }
  // NS-11 round 1 (11-09 audit B5, R12): with the opt-in on, prime the viewer's
  // pick entity index from this snapshot's identity map so showInScene resolves
  // component subjects; the chunk loads lazily, the entry never grows. Off: nothing.
  if (pickBindingEnabled()) {
    reprimePickEntityIndex();
  }
}

/**
 * H6 NS-11: re-prime the pick entity index from the open snapshot against the
 * scene's CURRENT objects. setOpenManifest runs before the scene loads (the XKT
 * is resolved after), so the first prime sees zero objects; the scene "loaded"
 * handler calls this once objects exist. The index cache keys on the scene
 * object count, so this rebuilds instead of serving the empty index. Off: nothing.
 */
export function reprimePickEntityIndex() {
  if (!pickBindingEnabled()) return;
  const viewer = typeof window !== "undefined" ? window.__luxon_viewer__ : null;
  const sceneObjectIds = Object.keys(viewer?.scene?.objects || {});
  void import("./scene/pick_entity_index.js")
    .then((m) => m.primePickEntityIndex(viewer, _openManifest, sceneObjectIds))
    .catch(() => {});
}

/** @returns {object|null} */
export function getOpenManifest() {
  return _openManifest;
}
