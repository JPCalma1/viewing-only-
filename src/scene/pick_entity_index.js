/**
 * NS-11 round 1 (11-09 audit B5): primes `viewer._luxPickEntityIndex` from the open
 * snapshot's component identity so showInScene resolves `component:<key>` subjects
 * through entity_map.js's bySubject. Loaded lazily (import()) only when the
 * pick-binding opt-in is on — the entry chunk never grows (R8/R12).
 *
 * The index is cached per manifest object AND scene object count; a new
 * snapshot re-primes, a null manifest clears. H6 NS-11: the count is part of
 * the key because setOpenManifest runs before the scene has objects — the same
 * manifest re-primed once the scene lands must rebuild, not serve the empty
 * index. Priming never throws into the caller.
 */
function sceneObjectCount(sceneObjectIds) {
  if (Array.isArray(sceneObjectIds)) return sceneObjectIds.length;
  if (sceneObjectIds && typeof sceneObjectIds === "object") return Object.keys(sceneObjectIds).length;
  return 0;
}

export async function primePickEntityIndex(viewer, manifest, sceneObjectIds = []) {
  try {
    if (!viewer || typeof viewer !== "object") return null;
    if (!manifest?.component_identity) {
      delete viewer._luxPickEntityIndex;
      delete viewer._luxPickEntityIndexManifest;
      delete viewer._luxPickEntityIndexSceneCount;
      return null;
    }
    const count = sceneObjectCount(sceneObjectIds);
    if (
      viewer._luxPickEntityIndexManifest === manifest &&
      viewer._luxPickEntityIndexSceneCount === count &&
      viewer._luxPickEntityIndex?.ok
    ) {
      return viewer._luxPickEntityIndex;
    }
    const { buildEntityIndex } = await import("./entity_map.js");
    const index = buildEntityIndex(manifest, sceneObjectIds);
    if (index?.ok) {
      viewer._luxPickEntityIndex = index;
      viewer._luxPickEntityIndexManifest = manifest;
      viewer._luxPickEntityIndexSceneCount = count;
      return index;
    }
    delete viewer._luxPickEntityIndex;
    delete viewer._luxPickEntityIndexManifest;
    delete viewer._luxPickEntityIndexSceneCount;
    return null;
  } catch {
    return null;
  }
}
