/**
 * Four-layer canvas composer (20_3D_VIEWING_ARCHITECTURE.md §6.2, §6.3).
 *
 * One writer per layer:
 *   1. scope   (opacity): intersection of modality × place × sheet × stage × discipline × osm
 *   2. reading (colour):  one active reading (undecided · diff · as_built · impact · fit)
 *   3. steer   (highlight + optional flight)
 *   4. tool    (visibility, x-ray, section planes, measurements)
 */

import { FFF_LENS_GHOST_OPACITY, normalizeFffLens, resolveItemFffModality } from "../fff_isolation_lens.js";
import { highlightSceneTargets, steerSceneToMove } from "../viewer_climb_steer.js";

export const READING_KINDS = Object.freeze(["undecided", "diff", "as_built", "impact", "fit"]);
export const STAGE_LENSES = Object.freeze([
  "all",
  "site_enabling",
  "substructure",
  "shell",
  "mep_rough_in",
  "finishes",
  "ff_and_e",
  "handover",
]);
export const DISCIPLINE_LENSES = Object.freeze(["all", "Arch", "Struct", "MEP", "ID", "Specialty"]);
export const OSM_LENSES = Object.freeze(["all", "osm", "csm", "by_others"]);

const _STATES = new WeakMap();

function _defaultScope() {
  return {
    modality: "all",
    place: "all",
    sheet: "all",
    stage: "all",
    discipline: "all",
    osm: "all",
  };
}

export function getComposerState(viewer) {
  if (!viewer || typeof viewer !== "object") {
    return {
      scope: _defaultScope(),
      reading: { kind: null, coloredIds: [] },
      steer: { targets: [] },
      tool: { hiddenIds: [], xray: false },
    };
  }
  let state = _STATES.get(viewer);
  if (!state) {
    state = {
      scope: _defaultScope(),
      reading: { kind: null, coloredIds: [] },
      steer: { targets: [] },
      tool: { hiddenIds: [], xray: false },
    };
    _STATES.set(viewer, state);
  }
  return state;
}

function _sceneEntries(scene) {
  const objects = scene?.objects;
  if (!objects) return [];
  if (Array.isArray(objects)) {
    return objects.map((obj, idx) => ({ id: String(obj?.id ?? obj?.entityId ?? idx), obj }));
  }
  return Object.entries(objects).map(([key, obj]) => ({
    id: String(obj?.id || obj?.entityId || key),
    obj,
  }));
}

function _clean(val) {
  return String(val ?? "").trim();
}

function _objectMatchesScope(obj, id, scope, authoredSet) {
  const meta = obj?.meta && typeof obj.meta === "object" ? obj.meta : {};
  const src = { ...obj, ...meta };
  const mod = normalizeFffLens(meta.modality || resolveItemFffModality(src).modality || "");
  if (scope.modality !== "all" && mod && mod !== scope.modality) return false;
  const objPlace = _clean(meta.place || meta.volume);
  if (scope.place !== "all" && objPlace !== scope.place && !authoredSet.has(id)) return false;
  const objSheet = _clean(meta.sheet);
  if (scope.sheet !== "all" && objSheet !== scope.sheet && !authoredSet.has(id)) return false;
  const objStage = _clean(meta.stage || meta.programmeStage);
  if (scope.stage !== "all" && objStage !== scope.stage) return false;
  const objDisc = _clean(meta.discipline || meta.trade);
  if (scope.discipline !== "all" && objDisc !== scope.discipline) return false;
  const objSupply = _clean(meta.supply || meta.osmSupply).toLowerCase();
  if (scope.osm !== "all" && objSupply !== scope.osm) return false;
  return true;
}

/**
 * Layer 1 writer: scope opacity (in-scope = 1.0, out-of-scope = 0.18; all/all restores 1.0 on every object).
 */
export function writeScopeLayer(viewer, scopePatch = {}, rows = [], authoredIds = []) {
  const state = getComposerState(viewer);
  const nextScope = {
    ...state.scope,
    ...(scopePatch.modality !== undefined ? { modality: normalizeFffLens(scopePatch.modality) } : {}),
    ...(scopePatch.place !== undefined ? { place: _clean(scopePatch.place) || "all" } : {}),
    ...(scopePatch.sheet !== undefined ? { sheet: _clean(scopePatch.sheet) || "all" } : {}),
    ...(scopePatch.stage !== undefined ? { stage: _clean(scopePatch.stage) || "all" } : {}),
    ...(scopePatch.discipline !== undefined ? { discipline: _clean(scopePatch.discipline) || "all" } : {}),
    ...(scopePatch.osm !== undefined ? { osm: (_clean(scopePatch.osm) || "all").toLowerCase() } : {}),
  };
  state.scope = nextScope;
  const scene = viewer?.scene;
  const entries = _sceneEntries(scene);
  const byId = new Map(entries.map((e) => [e.id, e.obj]));
  const authoredSet = new Set(Array.isArray(authoredIds) ? authoredIds.map(_clean).filter(Boolean) : []);
  const candidateIds = Array.isArray(scopePatch.candidateIds)
    ? scopePatch.candidateIds.map(_clean).filter(Boolean)
    : [...authoredSet];
  let notDrawnCount = 0;
  for (const cid of candidateIds) {
    if (!byId.has(cid)) notDrawnCount += 1;
  }

  const allDefault =
    nextScope.modality === "all" &&
    nextScope.place === "all" &&
    nextScope.sheet === "all" &&
    nextScope.stage === "all" &&
    nextScope.discipline === "all" &&
    nextScope.osm === "all";

  const solid = [];
  const ghost = [];
  let disciplineSource = "preset";
  for (const { id, obj } of entries) {
    const inScope = allDefault ? true : _objectMatchesScope(obj, id, nextScope, authoredSet);
    (inScope ? solid : ghost).push(id);
    if (obj && typeof obj === "object") {
      obj.opacity = inScope ? 1 : FFF_LENS_GHOST_OPACITY;
      const supply = _clean(obj?.meta?.supply || obj?.meta?.osmSupply).toLowerCase();
      obj.osmOutlined = nextScope.osm !== "all" && inScope && supply === "osm";
      if (inScope && nextScope.discipline !== "all" && obj?.meta?.disciplineSource) {
        disciplineSource = obj.meta.disciplineSource === "read" ? "read" : "preset";
      }
    }
  }
  if (typeof scene?.setObjectsOpacity === "function") {
    if (solid.length) scene.setObjectsOpacity(solid, 1);
    if (ghost.length) scene.setObjectsOpacity(ghost, FFF_LENS_GHOST_OPACITY);
  }
  return {
    scope: { ...nextScope },
    solid,
    ghost,
    opacity: FFF_LENS_GHOST_OPACITY,
    notDrawnCount,
    notDrawnLabel: `not drawn: ${notDrawnCount}`,
    disciplineLegend:
      nextScope.discipline !== "all"
        ? { discipline: nextScope.discipline, source: disciplineSource }
        : null,
  };
}

/**
 * Layer 2 writer: one reading at a time (undecided · diff · as_built · impact · fit).
 */
export function writeReadingLayer(viewer, reading = null) {
  const state = getComposerState(viewer);
  const scene = viewer?.scene;
  const entries = _sceneEntries(scene);
  const byId = new Map(entries.map((e) => [e.id, e.obj]));

  for (const id of state.reading.coloredIds) {
    const obj = byId.get(id);
    if (obj && typeof obj === "object") obj.colorize = null;
  }
  if (typeof scene?.setObjectsColorized === "function" && state.reading.coloredIds.length) {
    scene.setObjectsColorized(state.reading.coloredIds, null);
  }

  const kind = reading?.kind && READING_KINDS.includes(reading.kind) ? reading.kind : null;
  if (!kind) {
    state.reading = { kind: null, coloredIds: [] };
    return { kind: null, coloredIds: [] };
  }
  const colorsById = reading?.colorsById && typeof reading.colorsById === "object" ? reading.colorsById : {};
  const coloredIds = [];
  for (const [id, color] of Object.entries(colorsById)) {
    const obj = byId.get(id);
    if (!obj) continue;
    obj.colorize = color;
    if (typeof scene?.setObjectsColorized === "function") {
      scene.setObjectsColorized([id], color);
    }
    coloredIds.push(id);
  }
  state.reading = { kind, coloredIds };
  return { kind, coloredIds };
}

/**
 * Layer 3 writer: steer highlight + optional camera flight. Never alters Layer 1 opacity.
 */
export function writeSteerLayer(viewer, targetsOrMove = [], { fly = false } = {}) {
  const state = getComposerState(viewer);
  const move = Array.isArray(targetsOrMove) ? { objectIds: targetsOrMove } : targetsOrMove || {};
  const res = fly ? steerSceneToMove(viewer, move) : highlightSceneTargets(viewer, move.objectIds || targetsOrMove);
  state.steer = { targets: res.targets || [] };
  return res;
}

/**
 * Layer 4 writer: tool state (hidden objects, x-ray).
 */
export function writeToolLayer(viewer, toolPatch = {}) {
  const state = getComposerState(viewer);
  const scene = viewer?.scene;
  const entries = _sceneEntries(scene);
  const allIds = entries.map((e) => e.id);
  const byId = new Map(entries.map((e) => [e.id, e.obj]));

  if (Array.isArray(toolPatch.hiddenIds)) {
    const hiddenSet = new Set(toolPatch.hiddenIds.filter((id) => byId.has(id)));
    for (const [id, obj] of byId.entries()) {
      if (obj && typeof obj === "object") obj.visible = !hiddenSet.has(id);
    }
    if (typeof scene?.setObjectsVisible === "function") {
      if (allIds.length) scene.setObjectsVisible(allIds, true);
      if (hiddenSet.size) scene.setObjectsVisible([...hiddenSet], false);
    }
    state.tool.hiddenIds = [...hiddenSet];
  }
  if (typeof toolPatch.xray === "boolean") {
    for (const obj of byId.values()) {
      if (obj && typeof obj === "object") obj.xrayed = toolPatch.xray;
    }
    if (typeof scene?.setObjectsXRayed === "function" && allIds.length) {
      scene.setObjectsXRayed(allIds, toolPatch.xray);
    }
    state.tool.xray = toolPatch.xray;
  }
  return { ...state.tool };
}

/**
 * Reset view (20 §6.2): clears Layer 3 (steer) + Layer 4 (tool) only.
 * Preserves Layer 1 (scope lens opacity) and Layer 2 (reading colour).
 */
export function resetView(viewer) {
  writeSteerLayer(viewer, []);
  writeToolLayer(viewer, { hiddenIds: [], xray: false });
  return getComposerState(viewer);
}

/**
 * Clear lenses (20 §6.2): resets Layer 1 (scope -> 1.0 on every object) and Layer 2 (reading -> null) only.
 * Preserves Layer 3 (steer) and Layer 4 (tool).
 */
export function clearLenses(viewer) {
  writeScopeLayer(viewer, _defaultScope());
  writeReadingLayer(viewer, null);
  return getComposerState(viewer);
}
