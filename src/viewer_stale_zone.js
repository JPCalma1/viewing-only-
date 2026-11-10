/**
 * Stale zoning in the scene — the scene is the reconciliation surface
 * (RECONCILIATION_LOOP.md §4a; FABLE_3_0 C5 · founder reading 2026-09-08).
 *
 * Objects minted from a drawing that changed since the last pull get a muted
 * amber colorize and the canvas says how many: "4 objects as-of an older
 * revision · 2 in this scene". Targets are exact-match only — a part id or
 * name the ledger carries and the scene has — never a guess (same fence as the
 * co-pilot steer). Look-only: colorize, never visibility, never a fly, never
 * an edit; the scene never applies. Clearing restores the default colorize.
 */

import { tr } from "./i18n.js";
import { lastStaleMap } from "./stale_map_state.js";

export const STALE_ZONE_RGB = Object.freeze([0.89, 0.71, 0.36]); // muted amber — the machine-draft colour
export const STALE_HUD_ID = "luxon-scene-stale-zone";

let _lastTinted = [];

/**
 * Scene object ids that match the stale map's part ids/names — exact only.
 * @param {{ part_ids?: string[], part_names?: string[] }|null} map
 * @param {string[]} sceneObjectIds
 */
export function staleSceneTargets(map, sceneObjectIds) {
  if (!map) return [];
  const keys = new Set([...(map.part_ids || []), ...(map.part_names || [])].map(String).filter(Boolean));
  if (!keys.size) return [];
  return [...new Set((sceneObjectIds || []).map(String).filter((id) => keys.has(id)))];
}

/**
 * Colorize the stale targets; restore anything tinted last time. Never throws.
 * @param {object|null} viewer
 * @param {string[]} targets
 * @returns {{ tinted: string[], cleared: string[] }}
 */
export function applyStaleZone(viewer, targets) {
  const out = { tinted: [], cleared: [] };
  try {
    const scene = viewer && viewer.scene;
    if (!scene || typeof scene.setObjectsColorized !== "function") return out;
    const want = [...new Set((targets || []).map(String))];
    const clear = _lastTinted.filter((id) => !want.includes(id));
    if (clear.length) {
      scene.setObjectsColorized(clear, null);
      out.cleared = clear;
    }
    if (want.length) {
      scene.setObjectsColorized(want, [...STALE_ZONE_RGB]);
      out.tinted = want;
    }
    _lastTinted = want;
  } catch {
    /* look-only overlay — never breaks the scene */
  }
  return out;
}

/**
 * The HUD line beside "As of now": counts, never a percent. Removed when nothing is stale.
 * @param {HTMLElement|null} host
 * @param {{ parts: number, inScene: number }|null} reading
 * @param {{ document?: Document }} [opts]
 */
export function paintStaleHud(host, reading, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  let el = doc.getElementById(STALE_HUD_ID);
  if (!reading || !(reading.parts > 0)) {
    el?.remove();
    return null;
  }
  if (!el) {
    el = doc.createElement("div");
    el.id = STALE_HUD_ID;
    el.dataset.staleZone = "1";
    el.style.cssText =
      "position:absolute;left:12px;bottom:calc(var(--luxon-shell-bottom-h, 84px) + 52px);z-index:6;" +
      "font-size:var(--lux-fs-sm, 0.875rem);color:#e3b341;background:rgba(22,25,31,0.85);padding:3px 8px;border-radius:6px;" +
      "border:1px solid #6b5a2a;pointer-events:none";
    host.appendChild(el);
  }
  const n = reading.parts;
  const s = reading.inScene;
  el.textContent =
    `${tr("{n} object(s) as-of an older revision").replace("{n}", String(n))}` +
    (s > 0 ? ` · ${tr("{n} in this scene").replace("{n}", String(s))}` : ` · ${tr("none in this scene")}`);
  el.title = tr("Built from a drawing that changed since your last pull. Re-approve after Process to clear.");
  return el;
}

/**
 * Read the last stale map and paint zone + HUD. Call after the as-of mesh.
 * @param {{ viewer?: object|null, sceneObjectIds?: string[], host?: HTMLElement|null, document?: Document }} opts
 */
export function refreshStaleZone(opts = {}) {
  const map = lastStaleMap();
  const targets = staleSceneTargets(map, opts.sceneObjectIds || []);
  const applied = applyStaleZone(opts.viewer || null, targets);
  const parts = Number(map?.parts) || 0;
  paintStaleHud(opts.host || null, parts > 0 ? { parts, inScene: targets.length } : null, { document: opts.document });
  return { targets, ...applied, parts };
}

export function _resetStaleZoneForTests() {
  _lastTinted = [];
}

export default { STALE_HUD_ID, STALE_ZONE_RGB, applyStaleZone, paintStaleHud, refreshStaleZone, staleSceneTargets };
