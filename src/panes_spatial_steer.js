/**
 * Phase 14 — place and sheet scope isolate the xeokit scene (look-only).
 *
 * Authored volume/place nodes, authored sheets, scene metadata, and DOM rows
 * name the meshes that stay solid. Everything else ghosts at the FFF lens
 * opacity. The canvas box never changes.
 */
import { FFF_LENS_GHOST_OPACITY, applyFffLensToScene, normalizeFffLens } from "./fff_isolation_lens.js";
import { highlightSceneTargets, steerSceneToMove } from "./viewer_climb_steer.js";

function clean(value) {
  return String(value ?? "").trim();
}

function listedIds(node) {
  if (!node || typeof node !== "object") return [];
  const out = [];
  for (const k of ["objectIds", "entityIds", "ifcGlobalIds", "objectId", "entityId", "ifcGlobalId"]) {
    for (const v of Array.isArray(node[k]) ? node[k] : [node[k]]) {
      const c = clean(v);
      if (c) out.push(c);
    }
  }
  return out;
}

function remember(map, id, bucket, value) {
  const idClean = clean(id);
  const token = clean(value);
  if (!idClean || !token) return;
  if (!map.has(idClean)) map.set(idClean, { places: new Set(), sheets: new Set() });
  map.get(idClean)[bucket].add(token);
}

const placeNodes = (m) => [
  ...(m?.viewer?.volumes?.nodes || []),
  ...(m?.volumes?.nodes || []),
  ...(m?.viewer?.places || []),
];

const sheetNodes = (m) => {
  const s = m?.viewer?.sheets || m?.sheets || m?.pdfReconstruction?.sheets;
  return Array.isArray(s) ? s : [];
};

const rowList = (r) => (r && typeof r.length === "number" ? Array.from(r) : []);
const rowValue = (r, n) => clean(typeof r?.getAttribute === "function" ? r.getAttribute(n) : r?.[n]);

/**
 * Object ids that satisfy the active place and sheet scope.
 * A BOQ room attribute is not a place. No snapshot and no rows yields nothing.
 * @param {object|null} manifest
 * @param {{ place?: string, sheet?: string }} [scope]
 * @param {Array|NodeList} [domRows]
 * @returns {string[]}
 */
export function resolveSpatialPlaceAndSheetIds(manifest, scope = {}, domRows = []) {
  const place = clean(scope?.place) || "all";
  const sheet = clean(scope?.sheet) || "all";
  if (place === "all" && sheet === "all") return [];
  const map = new Map();
  if (manifest && typeof manifest === "object") {
    for (const node of placeNodes(manifest)) {
      if (!node || typeof node !== "object") continue;
      const token = clean(node.id ?? node.placeId ?? node.volumeId ?? node.label ?? node.name);
      for (const id of listedIds(node)) remember(map, id, "places", token);
    }
    for (const node of sheetNodes(manifest)) {
      if (!node || typeof node !== "object") continue;
      const token = clean(node.id ?? node.sheetId ?? node.number ?? node.code ?? node.label ?? node.name);
      for (const id of listedIds(node)) remember(map, id, "sheets", token);
    }
  }
  for (const row of rowList(domRows)) {
    const id = rowValue(row, "data-object-id") || rowValue(row, "data-entity-id");
    if (!id) continue;
    remember(map, id, "places", rowValue(row, "data-place") || rowValue(row, "data-volume"));
    remember(map, id, "sheets", rowValue(row, "data-sheet"));
  }
  const out = [];
  for (const [id, rel] of map) {
    const placeOk = place === "all" || rel.places.has(place);
    const sheetOk = sheet === "all" || rel.sheets.has(sheet);
    if (placeOk && sheetOk) out.push(id);
  }
  return out;
}

function sceneEntries(scene) {
  const objects = scene?.objects;
  if (!objects) return [];
  if (Array.isArray(objects)) {
    return objects.map((obj, idx) => ({ id: clean(obj?.id ?? obj?.entityId ?? idx), obj }));
  }
  return Object.entries(objects).map(([key, obj]) => ({
    id: clean(obj?.id || obj?.entityId || key),
    obj,
  }));
}

function sceneMatches(obj, id, scope, authored) {
  const meta = obj?.meta && typeof obj.meta === "object" ? obj.meta : {};
  const objPlace = clean(meta.place || meta.volume);
  const objSheet = clean(meta.sheet);
  const objMod = normalizeFffLens(meta.modality || meta.dfmaModality || meta.dfma_modality || "");
  const modality = normalizeFffLens(scope.modality || "all");
  if (modality !== "all" && objMod && objMod !== modality) return false;
  const placeOk = scope.place === "all" || objPlace === scope.place || authored.has(id);
  const sheetOk = scope.sheet === "all" || objSheet === scope.sheet || authored.has(id);
  return placeOk && sheetOk;
}

/**
 * Ghost meshes outside the place/sheet scope and highlight the ones inside.
 * `fly: true` with an explicit place asks the camera to move. Never resizes
 * `#xeokit_canvas`.
 * @param {object|null} viewer
 * @param {object|null} manifest
 * @param {{ modality?: string, place?: string, sheet?: string, fly?: boolean }} [scope]
 * @param {Array|NodeList} [domRows]
 */
export function applySpatialScopeToScene(viewer, manifest, scope = {}, domRows = []) {
  const place = clean(scope?.place) || "all";
  const sheet = clean(scope?.sheet) || "all";
  const active = { modality: scope?.modality || "all", place, sheet };
  if (place === "all" && sheet === "all") {
    const fff = applyFffLensToScene(viewer, domRows, active.modality);
    highlightSceneTargets(viewer, []);
    return {
      matchedIds: [],
      solid: fff?.solid || [],
      ghost: fff?.ghost || [],
      highlighted: [],
      opacity: FFF_LENS_GHOST_OPACITY,
    };
  }
  const authored = new Set(resolveSpatialPlaceAndSheetIds(manifest, active, domRows));
  const entries = sceneEntries(viewer?.scene);
  const solid = [];
  const ghost = [];
  for (const { id, obj } of entries) {
    if (!id) continue;
    (sceneMatches(obj, id, active, authored) ? solid : ghost).push(id);
  }
  for (const id of authored) {
    if (!solid.includes(id) && !ghost.includes(id)) solid.push(id);
  }
  const byId = new Map(entries.map((entry) => [entry.id, entry.obj]));
  const scene = viewer?.scene;
  for (const [arr, op] of [
    [solid, 1],
    [ghost, FFF_LENS_GHOST_OPACITY],
  ]) {
    for (const id of arr) {
      const obj = byId.get(id);
      if (obj && typeof obj === "object") obj.opacity = op;
    }
    const inSc = arr.filter((id) => byId.has(id));
    if (inSc.length && typeof scene?.setObjectsOpacity === "function") scene.setObjectsOpacity(inSc, op);
  }
  const sceneSolid = solid.filter((id) => byId.has(id));
  const fly = scope?.fly === true && place !== "all";
  const highlighted = fly
    ? steerSceneToMove(viewer, { objectIds: sceneSolid }).targets || []
    : highlightSceneTargets(viewer, sceneSolid).targets || [];
  return {
    matchedIds: [...authored, ...sceneSolid.filter((id) => !authored.has(id))],
    solid,
    ghost,
    highlighted,
    opacity: FFF_LENS_GHOST_OPACITY,
  };
}
