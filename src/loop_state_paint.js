/**
 * Per-object loop-state paint (TARGET_STATE P9 · SPF-3b).
 *
 * Colour / opacity by Decision Space state joined on component id, plus
 * the stale-map reading. Legend lives on the loop HUD. Pick resolves the
 * same row / basis Decision Space detail shows. Read-only: never POST.
 * Accept stays on Decision Space.
 *
 * Loaded from the scene chunk (`import()` on scene open), never the entry.
 */

import { tr } from "./i18n.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { resolveBidApiPrefix } from "./bid_api_prefix.js";
import { isBidBoundPrefix } from "./bid_prefix.js";
import { subscribe as subscribeBus } from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { bidContext } from "./state/stores.js";
import { decisionEntryBasisLine } from "./decision_entry_basis.js";
import { fffFaceLine, readFffFace } from "./fff_face_read.js";
import { lastStaleMap } from "./stale_map_state.js";
import { STALE_ZONE_RGB, staleSceneTargets } from "./viewer_stale_zone.js";

/** SEE_DECIDE: Accept stays on Decision Space. */
export const LOOP_PAINT_HOLD = "Accept stays on Decision Space.";

export const LOOP_LEGEND_ID = "luxon-loop-legend";

export const LOOP_STATE_KEYS = Object.freeze([
  "open",
  "validated",
  "approved",
  "returned",
  "stale",
  "no-row",
]);

export const LOOP_STATE_LABEL = Object.freeze({
  open: "open ◌",
  validated: "validated",
  approved: "approved",
  returned: "returned",
  stale: "stale",
  "no-row": "no-row",
});

export const LOOP_STATE_RGB = Object.freeze({
  open: Object.freeze([0.45, 0.72, 0.92]),
  validated: Object.freeze([0.4, 0.76, 0.56]),
  approved: Object.freeze([0.22, 0.58, 0.4]),
  returned: Object.freeze([0.62, 0.5, 0.78]),
  stale: Object.freeze([...STALE_ZONE_RGB]),
  "no-row": Object.freeze([0.48, 0.5, 0.54]),
});

export const LOOP_STATE_OPACITY = Object.freeze({
  open: 1,
  validated: 1,
  approved: 1,
  returned: 0.85,
  stale: 0.8,
  "no-row": 0.4,
});

const RANK = Object.freeze({
  stale: 5,
  returned: 4,
  approved: 3,
  validated: 2,
  open: 1,
  "no-row": 0,
});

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
const PICK_KEYS = [
  "id",
  "objectId",
  "object_id",
  "entityId",
  "globalId",
  "global_id",
  "ifc_global_id",
  "section_path",
  "component_id",
];

let _lastPainted = [];
let _bound = false;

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

export function namedLoopTargets(entry) {
  const payload = entry && entry.payload && typeof entry.payload === "object" ? entry.payload : {};
  return [...new Set([...namedIds(entry), ...namedIds(payload)])].filter((id) => String(id).trim());
}

export function loopStateOfEntry(state) {
  const s = String(state || "").trim().toLowerCase();
  if (s === "superseded") return "stale";
  if (s === "returned") return "returned";
  if (s === "committed" || s === "approved") return "approved";
  if (s === "validated") return "validated";
  if (s === "open" || s === "proposed") return "open";
  return "";
}

export function pickKeys(pick) {
  if (!pick || typeof pick !== "object") return [];
  const out = [];
  for (const key of PICK_KEYS) {
    const v = pick[key];
    if (v != null && String(v).trim()) out.push(String(v).trim());
  }
  return [...new Set(out)];
}

export function indexLoopEntries(entries) {
  const map = new Map();
  for (const entry of Array.isArray(entries) ? entries : []) {
    const state = loopStateOfEntry(entry?.state);
    const rank = RANK[state] || 0;
    for (const id of namedLoopTargets(entry)) {
      const prev = map.get(id);
      const prevRank = prev ? RANK[loopStateOfEntry(prev.state)] || 0 : -1;
      if (!prev || rank >= prevRank) map.set(id, entry);
    }
  }
  return map;
}

export function stalePaintedIds(byId) {
  return Object.entries(byId || {})
    .filter(([, state]) => state === "stale")
    .map(([id]) => id);
}

/** Objects painted stale must equal stale-map targets in this scene. */
export function stalePaintParity(map, sceneObjectIds, byId) {
  const targets = staleSceneTargets(map, sceneObjectIds);
  const painted = stalePaintedIds(byId);
  const same =
    targets.length === painted.length && targets.every((id) => painted.includes(id));
  return { targets, painted, equal: same };
}

export function classifyLoopStates(sceneObjectIds, opts = {}) {
  const ids = [...new Set((sceneObjectIds || []).map(String))];
  const stale = new Set((opts.staleIds || []).map(String));
  const index = opts.index || indexLoopEntries(opts.entries);
  const byId = {};
  const counts = { open: 0, validated: 0, approved: 0, returned: 0, stale: 0, "no-row": 0 };
  for (const id of ids) {
    let state = "no-row";
    if (stale.has(id)) {
      state = "stale";
    } else {
      const entry = index.get(id);
      const mapped = entry ? loopStateOfEntry(entry.state) : "";
      state = mapped || "no-row";
    }
    byId[id] = state;
    counts[state] += 1;
  }
  return { byId, counts };
}

export function applyLoopStatePaint(viewer, byId) {
  const out = { painted: [], cleared: [] };
  try {
    const scene = viewer && viewer.scene;
    if (!scene || typeof scene.setObjectsColorized !== "function") return out;
    const grouped = {};
    for (const key of LOOP_STATE_KEYS) grouped[key] = [];
    for (const [id, state] of Object.entries(byId || {})) {
      if (grouped[state]) grouped[state].push(id);
    }
    const want = Object.keys(byId || {});
    const clear = _lastPainted.filter((id) => !want.includes(id));
    if (clear.length) {
      scene.setObjectsColorized(clear, null);
      if (typeof scene.setObjectsOpacity === "function") scene.setObjectsOpacity(clear, 1);
      out.cleared = clear;
    }
    for (const key of LOOP_STATE_KEYS) {
      const list = grouped[key];
      if (!list.length) continue;
      scene.setObjectsColorized(list, [...LOOP_STATE_RGB[key]]);
      if (typeof scene.setObjectsOpacity === "function") {
        scene.setObjectsOpacity(list, LOOP_STATE_OPACITY[key]);
      }
    }
    _lastPainted = want;
    out.painted = want;
  } catch {
    /* look-only overlay */
  }
  return out;
}

export function paintLoopLegend(host, counts = {}, opts = {}) {
  const doc = opts.document || host?.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!doc) return null;
  const parent = host || doc.getElementById("luxon-loop-hud") || doc.body;
  let el = parent.querySelector?.("[data-loop-legend]") || doc.getElementById(LOOP_LEGEND_ID);
  if (!el) {
    el = doc.createElement("div");
    el.id = LOOP_LEGEND_ID;
    el.setAttribute("data-loop-legend", "1");
    el.setAttribute("aria-label", tr("Loop state"));
    el.style.cssText =
      "display:flex;flex-wrap:wrap;gap:6px;width:100%;margin-top:4px;" +
      "font-size:var(--lux-fs-sm, 0.875rem);color:var(--lux-text-2,#b9c1cc)";
    parent.appendChild(el);
  }
  el.replaceChildren();
  for (const key of LOOP_STATE_KEYS) {
    const item = doc.createElement("span");
    item.setAttribute("data-loop-state", key);
    const n = Number(counts[key]) || 0;
    const label = tr(LOOP_STATE_LABEL[key]);
    item.textContent = n > 0 ? `${label} ${n}` : label;
    el.appendChild(item);
  }
  return el;
}

export function pickLoopBasis(pick, entries, index) {
  const keys = pickKeys(pick);
  const unread = readFffFace(null);
  if (!keys.length) {
    return { entry: null, basis: "", fff: unread, fffLine: fffFaceLine(unread) };
  }
  const map = index instanceof Map ? index : indexLoopEntries(entries);
  for (const key of keys) {
    const entry = map.get(key);
    if (entry) {
      const fff = readFffFace(entry);
      return { entry, basis: decisionEntryBasisLine(entry), fff, fffLine: fffFaceLine(fff) };
    }
  }
  return { entry: null, basis: "", fff: unread, fffLine: fffFaceLine(unread) };
}

export async function fetchLoopStateEntries(prefix, opts = {}) {
  const kp = String(prefix || "").trim();
  if (!kp || !isBidBoundPrefix(kp)) return [];
  if (typeof opts.listEntries === "function") {
    try {
      const pack = await opts.listEntries(kp);
      return Array.isArray(pack?.entries) ? pack.entries : Array.isArray(pack) ? pack : [];
    } catch {
      return [];
    }
  }
  const doFetch = typeof opts.fetch === "function" ? opts.fetch : typeof fetch !== "undefined" ? fetch : null;
  if (!doFetch) return [];
  try {
    const auth = await resolveGatewayAuth();
    if (!auth?.configured) return [];
    const url =
      `${String(auth.gatewayUrl || "").replace(/\/+$/, "")}` +
      `/v1/decision-space/entries?prefix=${encodeURIComponent(kp)}`;
    const r = await doFetch(url, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!r.ok) return [];
    const body = await r.json();
    return Array.isArray(body?.entries) ? body.entries : [];
  } catch {
    return [];
  }
}

function sceneObjectIds(viewer) {
  try {
    return viewer && viewer.scene && viewer.scene.objects ? Object.keys(viewer.scene.objects) : [];
  } catch {
    return [];
  }
}

export async function refreshLoopStatePaint(opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  const viewer =
    opts.viewer ||
    (typeof opts.getViewer === "function" ? opts.getViewer() : null) ||
    (typeof window !== "undefined" ? window.__luxon_viewer__ : null);
  const ids =
    typeof opts.getSceneObjectIds === "function" ? opts.getSceneObjectIds() : sceneObjectIds(viewer);
  const prefix = resolveBidApiPrefix(opts.prefix || opts.getPrefix);
  const entries = Array.isArray(opts.entries)
    ? opts.entries
    : await fetchLoopStateEntries(prefix, opts);
  const staleIds =
    opts.staleIds || staleSceneTargets(lastStaleMap(), ids);
  const classified = classifyLoopStates(ids, { entries, staleIds });
  applyLoopStatePaint(viewer, classified.byId);
  const hud = (doc && doc.getElementById("luxon-loop-hud")) || opts.host || (doc && doc.body);
  paintLoopLegend(hud, classified.counts, { document: doc });
  return classified;
}

export function mountLoopStatePaint(opts = {}) {
  const refresh = () => refreshLoopStatePaint(opts);
  if (!_bound) {
    _bound = true;
    try {
      subscribeBus(TOPICS.SCENE_CHANGED, () => {
        void refresh();
      });
      subscribeBus(TOPICS.VIEWER_GEOMETRY_CHANGED, () => {
        void refresh();
      });
      subscribeBus(TOPICS.DECISION_ROW_ADDED, () => {
        void refresh();
      });
      subscribeBus(TOPICS.INGEST_ROW_ADDED, () => {
        void refresh();
      });
      subscribeBus("stale_map:read", () => {
        void refresh();
      });
    } catch {
      /* bus optional in tests */
    }
    try {
      bidContext.subscribe?.(() => {
        void refresh();
      });
    } catch {
      /* store optional */
    }
  }
  void refresh();
  return { refresh };
}

export function _resetLoopStatePaintForTests() {
  _lastPainted = [];
  _bound = false;
}
