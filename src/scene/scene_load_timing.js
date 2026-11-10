/**
 * Unified 3D scene load timing & client marks (20_3D_VIEWING_ARCHITECTURE.md §9.1–§9.2 · NS-225).
 *
 * Covers all four 3D load paths:
 *   - "xkt"        (primary XKT scene load in main.js)
 *   - "gltf"       (primary glTF scene load in primary_gltf_open.js)
 *   - "owner_step" (owner STEP glTF part load in primary_gltf_open.js)
 *   - "preview"    (element STEP glTF preview in step_preview_render.js)
 *
 * Measures `load_ms` strictly from that load's `beginSceneLoadMark` start (never boot `t0`),
 * and records client marks for B5 (scene load), B18 (pick/BOQ highlight), and B39 (steer settled).
 */

const MAX_MARKS = 50;
const _activeStarts = new Map();
const _marks = [];
let _reporter = null;

function _defaultNow() {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

function _pushMark(mark) {
  _marks.push(mark);
  if (_marks.length > MAX_MARKS) _marks.shift();
  try {
    if (typeof globalThis !== "undefined") {
      const list = (globalThis.__luxonClientMarks ||= []);
      list.push(mark);
      if (list.length > MAX_MARKS) list.shift();
    }
  } catch {
    /* global mark ring is best-effort */
  }
  try {
    _reporter?.(mark);
  } catch {
    /* reporter is best-effort */
  }
  return mark;
}

/**
 * Start timing a scene load for `sceneId` on `path` ("xkt"|"gltf"|"owner_step"|"preview").
 * @param {string} sceneId
 * @param {"xkt"|"gltf"|"owner_step"|"preview"} [path]
 * @param {{ now?: () => number }} [opts]
 */
export function beginSceneLoadMark(sceneId, path = "xkt", opts = {}) {
  const id = String(sceneId || "").trim() || "default";
  const kind = String(path || "xkt").trim() || "xkt";
  const now = opts.now || _defaultNow;
  const t0 = now();
  _activeStarts.set(`${kind}:${id}`, { sceneId: id, path: kind, t0 });
  return t0;
}

/**
 * Finish timing a scene load and record a B5 client mark with `load_ms` from that load's start.
 * @param {string} sceneId
 * @param {"xkt"|"gltf"|"owner_step"|"preview"} [path]
 * @param {{ now?: () => number, globalIds?: number }} [opts]
 */
export function endSceneLoadMark(sceneId, path = "xkt", opts = {}) {
  const id = String(sceneId || "").trim() || "default";
  const kind = String(path || "xkt").trim() || "xkt";
  const key = `${kind}:${id}`;
  const start = _activeStarts.get(key);
  if (!start) return null;
  _activeStarts.delete(key);
  const now = opts.now || _defaultNow;
  const load_ms = Math.max(0, Math.round(now() - start.t0));
  const globalIds = Number.isFinite(opts.globalIds) ? Number(opts.globalIds) : 0;
  return _pushMark({
    metric: "B5",
    kind: "scene.loaded",
    sceneId: id,
    path: kind,
    load_ms,
    globalIds,
    consoleLine: formatSceneLoadConsoleLine(id, load_ms, globalIds),
    at: Date.now(),
  });
}

/**
 * Cancel a started scene-load mark (load failed or was superseded), so a
 * stale start never pairs with a later load's end.
 * @param {string} sceneId
 * @param {"xkt"|"gltf"|"owner_step"|"preview"} [path]
 */
export function cancelSceneLoadMark(sceneId, path = "xkt") {
  const id = String(sceneId || "").trim() || "default";
  const kind = String(path || "xkt").trim() || "xkt";
  return _activeStarts.delete(`${kind}:${id}`);
}

export function formatSceneLoadConsoleLine(sceneId, loadMs, globalIds = 0) {
  return `[luxon-xeokit] scene=${String(sceneId || "")} load_ms=${Math.max(0, Math.round(Number(loadMs) || 0))} globalIds=${Number(globalIds) || 0}`;
}

export function markPickHighlight(subject, elapsedMs) {
  return _pushMark({
    metric: "B18",
    kind: "scene.pick_highlight",
    subject: String(subject || ""),
    load_ms: Math.max(0, Math.round(Number(elapsedMs) || 0)),
    at: Date.now(),
  });
}

export function markSteerSettled(subject, elapsedMs) {
  return _pushMark({
    metric: "B39",
    kind: "scene.steer_settled",
    subject: String(subject || ""),
    load_ms: Math.max(0, Math.round(Number(elapsedMs) || 0)),
    at: Date.now(),
  });
}

export function readSceneLoadMarks() {
  return _marks.slice();
}

export function clearSceneLoadMarks() {
  _activeStarts.clear();
  _marks.length = 0;
}

export function setSceneMarkReporter(fn) {
  _reporter = typeof fn === "function" ? fn : null;
}

export default {
  beginSceneLoadMark,
  endSceneLoadMark,
  cancelSceneLoadMark,
  formatSceneLoadConsoleLine,
  markPickHighlight,
  markSteerSettled,
  readSceneLoadMarks,
  clearSceneLoadMarks,
  setSceneMarkReporter,
};
