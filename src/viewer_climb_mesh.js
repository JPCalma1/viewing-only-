/**
 * See-Decide undecided mesh — xeokit is a stateful view.
 * X-ray zones objects with no Decision Space point. Solid + selected
 * are live proposed/open ids. Never hide, never fly, never a vertex edit.
 */
import { SEE_DECIDE_MESH_FACE } from "./sos_doctrine.js";

export { SEE_DECIDE_MESH_FACE };

/** Empty design space — mint stays solid. Not a richness fail. */
export const SEE_DESIGN_SPACE_EMPTY =
  "Design space: 0 undecided — mint is not the design space.";

/** Founder reading — baseline + SEE_STATE_UPDATE.md. Not a richness meter. */
export const SEE_STATEFUL_VIEW =
  "Xeokit is a stateful view. X-ray zones objects with no decision point. Solid + selected are live Decision Space ids. As-built is always as of.";

const LIVE_STATES = new Set(["proposed", "open"]);

const NAMED_LIST_KEYS = ["objectIds", "object_ids"];
const NAMED_ONE_KEYS = [
  "objectId",
  "object_id",
  "componentId",
  "component_id",
  "globalId",
  "global_id",
  "ifc_global_id",
  "GlobalId",
  "section_path",
  "entity_id",
];

function namedIds(raw) {
  if (!raw || typeof raw !== "object") return [];
  const out = [];
  for (const key of NAMED_LIST_KEYS) {
    if (Array.isArray(raw[key])) out.push(...raw[key].map(String));
  }
  for (const key of NAMED_ONE_KEYS) {
    const v = raw[key];
    if (v != null && String(v).trim()) out.push(String(v).trim());
  }
  return out;
}

/**
 * Exact ids named on live (proposed / open) rows that exist in the scene.
 * Never a title. Never a decided / validated / committed row.
 * @param {object[]|null|undefined} entries
 * @param {string[]|null|undefined} sceneObjectIds
 * @returns {string[]}
 */
export function undecidedSceneTargets(entries, sceneObjectIds) {
  const list = Array.isArray(entries) ? entries : [];
  const pool = new Set((sceneObjectIds || []).map(String));
  const out = [];
  for (const entry of list) {
    if (!LIVE_STATES.has(String(entry?.state || "").trim().toLowerCase())) continue;
    const payload = entry?.payload && typeof entry.payload === "object" ? entry.payload : {};
    for (const id of [...namedIds(entry), ...namedIds(payload)]) {
      if (pool.has(id)) out.push(id);
    }
  }
  return [...new Set(out)];
}

/**
 * Exact ids named on decided / committed / validated rows that exist
 * in the scene. Evidence only — never mesh targets.
 * @param {object[]|null|undefined} entries
 * @param {string[]|null|undefined} sceneObjectIds
 * @returns {string[]}
 */
export function decidedSceneTargets(entries, sceneObjectIds) {
  const list = Array.isArray(entries) ? entries : [];
  const pool = new Set((sceneObjectIds || []).map(String));
  const out = [];
  for (const entry of list) {
    if (LIVE_STATES.has(String(entry?.state || "").trim().toLowerCase())) continue;
    const payload = entry?.payload && typeof entry.payload === "object" ? entry.payload : {};
    for (const id of [...namedIds(entry), ...namedIds(payload)]) {
      if (pool.has(id)) out.push(id);
    }
  }
  return [...new Set(out)];
}

/**
 * As-of paint targets for the See door.
 * No glance → clear (no face, no ghost).
 * Glance + zero live scene ids → clear (as-built is always as of).
 * Glance + ids → those ids.
 * @param {string[]|null|undefined} targets
 * @param {boolean} hasGlance
 * @returns {string[]|null}
 */
export function undecidedMeshPaint(targets, hasGlance) {
  if (!hasGlance) return null;
  const list = Array.isArray(targets) ? [...new Set(targets.map(String))] : [];
  return list.length ? list : null;
}

/**
 * Paint the design space onto the Open snapshot.
 * `targets === null` or `[]` clears the overlay — empty design space
 * stays solid (no face, no ghost). See door also uses `undecidedMeshPaint`.
 * @param {object|null} viewer
 * @param {string[]|null|undefined} targets
 * @returns {{ applied: boolean, targets: string[], cleared: boolean }}
 */
export function applyUndecidedMesh(viewer, targets) {
  const none = { applied: false, targets: [], cleared: false };
  try {
    const scene = viewer && viewer.scene;
    const ids = scene ? Object.keys(scene.objects || {}) : [];
    if (!ids.length) return none;
    if (targets == null || (Array.isArray(targets) && targets.length === 0)) {
      scene.setObjectsXRayed?.(ids, false);
      scene.setObjectsSelected?.(ids, false);
      return { applied: true, targets: [], cleared: true };
    }
    const hit = [...new Set(targets.map(String))].filter((id) => ids.includes(id));
    const ghost = ids.filter((id) => !hit.includes(id));
    scene.setObjectsXRayed?.(ids, false);
    if (ghost.length) scene.setObjectsXRayed?.(ghost, true);
    scene.setObjectsSelected?.(ids, false);
    if (hit.length) scene.setObjectsSelected?.(hit, true);
    return { applied: true, targets: hit, cleared: false };
  } catch {
    return none;
  }
}

export default {
  SEE_DECIDE_MESH_FACE,
  SEE_DESIGN_SPACE_EMPTY,
  SEE_STATEFUL_VIEW,
  undecidedSceneTargets,
  decidedSceneTargets,
  undecidedMeshPaint,
  applyUndecidedMesh,
};
