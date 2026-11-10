/**
 * NS-11 (02 D3): Live canvas entity -> component_key index per published run.
 * Exact match only (never fuzzy, positional, or mark-only).
 */

const KEYS = [
  "entityId",
  "entity_id",
  "objectId",
  "object_id",
  "id",
  "globalId",
  "GlobalId",
  "ifc_global_id",
  "ifcGlobalId",
];

const clean = (v) => String(v ?? "").trim();
const ownerPrefix = (p) => clean(p).replace(/^\/+|\/+$/g, "").split("/_dryrun/")[0];

/** Documented exact transform (`model#mesh-1` -> `mesh-1`). */
export function stripSceneModelPrefix(rawId) {
  return clean(rawId).replace(/^[^#]*#/, "").trim();
}

const unreadIndex = (pickable) => ({
  ok: false,
  reason: "identity_map_unread",
  prefix: "",
  run_id: "",
  byEntity: {},
  bySubject: {},
  ambiguous: [],
  counts: { bound: 0, pickable, unmapped: pickable },
});

export function buildEntityIndex(manifest, sceneObjectIds = []) {
  const rawList = Array.isArray(sceneObjectIds)
    ? sceneObjectIds
    : sceneObjectIds && typeof sceneObjectIds === "object"
      ? Object.keys(sceneObjectIds)
      : [];
  const sceneIds = [...new Set(rawList.map(clean).filter(Boolean))];
  const pickable = sceneIds.length;
  const map = manifest?.component_identity;
  if (!map || (map.schema_version !== 2 && map.schema_version !== 1) || !Array.isArray(map.components)) {
    return unreadIndex(pickable);
  }

  const mapPrefix = ownerPrefix(map.prefix);
  const manifestPrefix = ownerPrefix(
    manifest.spaces?.keyPrefix || manifest.viewer?.spacesKeyPrefix || manifest.prefix,
  );
  const mapRun = clean(map.run_id);
  const manifestRun = clean(
    manifest.computeRunId ||
      manifest.canonicalIds?.computeRunId ||
      manifest.canonicalIds?.runId ||
      manifest.run_id,
  );
  if (
    !mapPrefix ||
    (manifestPrefix && manifestPrefix !== mapPrefix) ||
    (manifestRun && mapRun !== manifestRun)
  ) {
    return unreadIndex(pickable);
  }

  const surfaceToKeys = new Map();
  for (const comp of map.components) {
    const key = clean(comp?.component_key);
    const compBid = ownerPrefix(comp?.bid);
    if (!key || (compBid && compBid !== mapPrefix) || !Array.isArray(comp?.links)) {
      return unreadIndex(pickable);
    }
    for (const link of comp.links) {
      const s = clean(link?.surface);
      const id = clean(link?.id);
      if ((s === "mesh" || s === "ifc_global_id") && id) {
        let set = surfaceToKeys.get(id);
        if (!set) surfaceToKeys.set(id, (set = new Set()));
        set.add(key);
      }
    }
  }

  const byEntity = {};
  const bySubject = {};
  const ambiguousSet = new Set();
  for (const [id, keys] of surfaceToKeys) {
    if (keys.size !== 1) ambiguousSet.add(id);
    else byEntity[id] = [...keys][0];
  }

  const addSubj = (key, id) => {
    for (const subj of [`component:${key}`, key]) {
      const list = (bySubject[subj] ||= []);
      if (!list.includes(id)) list.push(id);
    }
  };

  let bound = 0;
  let unmapped = 0;
  if (pickable > 0) {
    for (const id of sceneIds) {
      const stripped = stripSceneModelPrefix(id);
      if (ambiguousSet.has(id) || (stripped && ambiguousSet.has(stripped))) {
        unmapped += 1;
        continue;
      }
      const key = byEntity[id] || (stripped ? byEntity[stripped] : "");
      if (key) {
        byEntity[id] = key;
        if (stripped) byEntity[stripped] = key;
        addSubj(key, id);
        bound += 1;
      } else {
        unmapped += 1;
      }
    }
  } else {
    for (const [id, key] of Object.entries(byEntity)) addSubj(key, id);
  }

  return {
    ok: true,
    reason: "",
    prefix: mapPrefix,
    run_id: mapRun,
    byEntity,
    bySubject,
    ambiguous: [...ambiguousSet],
    counts: { bound, pickable, unmapped },
  };
}

export function keyForPick(indexOrManifest, pickOrId) {
  const index =
    indexOrManifest?.byEntity && "ok" in indexOrManifest
      ? indexOrManifest
      : buildEntityIndex(indexOrManifest);
  if (!index?.ok) return { unmapped: true, reason: index?.reason || "identity_map_unread" };

  const candidates =
    typeof pickOrId === "string" || typeof pickOrId === "number"
      ? [clean(pickOrId)].filter(Boolean)
      : pickOrId && typeof pickOrId === "object"
        ? [...new Set(KEYS.map((k) => clean(pickOrId[k])).filter(Boolean))]
        : [];
  if (!candidates.length) return { unmapped: true, reason: "component_unresolved" };

  const amb = new Set(index.ambiguous || []);
  const matched = new Set();
  for (const id of candidates) {
    const stripped = stripSceneModelPrefix(id);
    if (amb.has(id) || (stripped && amb.has(stripped))) {
      return { unmapped: true, reason: "ambiguous_component" };
    }
    const key = index.byEntity[id] || (stripped ? index.byEntity[stripped] : "");
    if (key) matched.add(key);
  }
  if (matched.size > 1) return { unmapped: true, reason: "ambiguous_component" };
  return matched.size === 1
    ? { component_key: [...matched][0] }
    : { unmapped: true, reason: "component_unresolved" };
}
