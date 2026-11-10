/**
 * The climb steers the scene — co-pilot takes the xeokit controls, look-only
 * (CONSTANT_CLIMB.md). The climb already MINTS the 3D evidence (staged files
 * → auto-Publish → XKT scenes); this closes the loop on the CONTROLS: when
 * auto-steer moves the operator to the next problem, the camera moves too.
 *
 * Fences (same as every climb hand):
 * - One knob: the existing auto-steer opt-in governs panels AND the scene —
 *   never a second autonomy switch.
 * - Look-only: camera flight + highlight. Never visibility, never edits,
 *   never persisted state.
 * - Exact-match only: an object is highlighted only when the move names an
 *   id that exists in the scene — never a guessed object. A move that names
 *   nothing steers nothing (never a yank); whole-scene fit only when the
 *   move asks (sceneFit: true); no geometry ⇒ no pretend steer at all.
 */
import { applyCameraPose, cameraPoseIso } from "./camera_presets.js";

/** Sealed: what taking the controls means. */
export const SCENE_STEER_FACE =
  "The co-pilot may take the xeokit controls the way it takes navigation: same opt-in knob, look-only (camera + highlight), exact-match targets only — a move that names nothing steers nothing (never a yank), whole-scene fit only when asked, never a guessed object, never an edit, never without geometry.";

/**
 * Exact-match resolution: ids the move names that actually exist in the
 * scene. Accepts the id fields runtime moves and decision rows carry.
 * @param {string[]} sceneObjectIds
 * @param {object|null|undefined} move
 * @returns {string[]}
 */
export function resolveSceneTargets(sceneObjectIds, move) {
  const raw = move && typeof move === "object" ? move : {};
  const hints = [];
  for (const key of ["objectIds", "object_ids"]) {
    if (Array.isArray(raw[key])) hints.push(...raw[key].map(String));
  }
  for (const key of ["objectId", "object_id", "componentId", "component_id"]) {
    const v = raw[key];
    if (v != null && String(v).trim()) hints.push(String(v).trim());
  }
  const pool = new Set((sceneObjectIds || []).map(String));
  return [...new Set(hints)].filter((id) => pool.has(id));
}

/**
 * The steer plan: exact objects when named; a whole-scene fit ONLY when the
 * move explicitly asks (`sceneFit: true`). A move that names nothing gets no
 * steer at all — a camera yank on every completion is noise, not help
 * (Grok inspection P1).
 * @param {string[]} sceneObjectIds
 * @param {object|null|undefined} move
 */
export function sceneSteerPlan(sceneObjectIds, move) {
  const targets = resolveSceneTargets(sceneObjectIds, move);
  if (targets.length) return { kind: "objects", targets };
  if (move && typeof move === "object" && move.sceneFit === true) {
    return { kind: "fit", targets: [] };
  }
  return { kind: "none", targets: [] };
}

/**
 * Apply the steer to the live viewer. Never throws; returns what happened.
 * @param {object|null} viewer xeokit viewer (scene + cameraFlight)
 * @param {object|null|undefined} move
 * @returns {{ steered: boolean, kind: "objects"|"fit"|"none", targets: string[] }}
 */
export function steerSceneToMove(viewer, move) {
  const none = { steered: false, kind: "none", targets: [] };
  try {
    const scene = viewer && viewer.scene;
    const ids = scene ? Object.keys(scene.objects || {}) : [];
    if (!ids.length) return none; // no geometry — never pretend to steer
    const plan = sceneSteerPlan(ids, move);
    if (plan.kind === "none") return none; // nothing named — never a yank
    // Layer 3 (steer): clear only previously steer-highlighted targets (or scene ids on first call),
    // never touching Layer 1 (scope opacity) or Layer 2 (reading colour).
    scene.setObjectsHighlighted?.(viewer._luxSteerIds?.length ? viewer._luxSteerIds : ids, false);
    viewer._luxSteerIds = plan.targets;
    if (plan.kind === "objects") {
      scene.setObjectsHighlighted?.(plan.targets, true);
      const aabb = scene.getAABB?.(plan.targets);
      if (aabb && viewer.cameraFlight?.flyTo) {
        viewer.cameraFlight.flyTo({ aabb, duration: 0.75 });
        return { steered: true, kind: "objects", targets: plan.targets };
      }
    }
    if (scene.aabb && applyCameraPose(viewer, cameraPoseIso(scene.aabb))) {
      return { steered: true, kind: "fit", targets: [] };
    }
  } catch {
    /* look-only — a steer failure never surfaces as an error */
  }
  return none;
}

/**
 * Highlight exact-match objects only — no camera flight. Used when the
 * operator already picked (a fly would yank). Empty targets clear a prior glow.
 * @param {object|null} viewer
 * @param {string[]|null|undefined} targets
 * @returns {{ highlighted: boolean, targets: string[] }}
 */
export function highlightSceneTargets(viewer, targets) {
  const none = { highlighted: false, targets: [] };
  try {
    const scene = viewer && viewer.scene;
    const ids = scene ? Object.keys(scene.objects || {}) : [];
    if (!ids.length) return none;
    scene.setObjectsHighlighted?.(viewer._luxSteerIds?.length ? viewer._luxSteerIds : ids, false);
    const hit = [...new Set((targets || []).map(String))].filter((id) => ids.includes(id));
    viewer._luxSteerIds = hit;
    if (!hit.length) return none;
    scene.setObjectsHighlighted?.(hit, true);
    return { highlighted: true, targets: hit };
  } catch {
    return none;
  }
}
