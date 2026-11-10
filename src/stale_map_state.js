/**
 * Last stale-map reading — so Chat's "what changed since my pull" and the
 * passport can recite the line the delta banner painted, with no second fetch
 * (RECONCILIATION_LOOP.md §4; FABLE_3_0 C3). Import-free on purpose.
 */

/** @type {{ line: string, doors: string[], changed: string[] }|null} */
let _last = null;

/** @param {{ line?: string, doors?: string[], changed?: string[] }|null} map */
export function noteStaleMap(map) {
  if (!map || typeof map !== "object" || !String(map.line || "").trim()) {
    _last = null;
    return;
  }
  _last = {
    line: String(map.line).trim(),
    doors: Array.isArray(map.doors) ? [...map.doors] : [],
    changed: Array.isArray(map.changed) ? [...map.changed] : [],
    parts: Number(map.parts) || 0,
    part_ids: Array.isArray(map.part_ids) ? [...map.part_ids] : [],
    part_names: Array.isArray(map.part_names) ? [...map.part_names] : [],
  };
  // The scene re-tints without a click (viewer_stale_zone listens). Best-effort.
  try {
    if (typeof window !== "undefined") window.eventBus?.publish?.("stale_map:read", { parts: _last.parts });
  } catch {
    /* bus is best-effort */
  }
}

export function clearStaleMap() {
  _last = null;
}

export function lastStaleMap() {
  return _last
    ? { ..._last, doors: [..._last.doors], changed: [..._last.changed], part_ids: [..._last.part_ids], part_names: [..._last.part_names] }
    : null;
}

/** Plain-text recital for Chat — "Since your pull: …"; "" when nothing was read. */
export function staleMapRecital(tr = (s) => s) {
  if (!_last) return "";
  return `${tr("Since your pull:")} ${_last.line}`;
}

/** The honest answer when Chat is asked and no delta has been read yet. */
export const STALE_MAP_NOT_READ_YET =
  "Nothing read yet — open From SharePoint; the picker compares the library to your last pull and says what the changes touch.";

export default { STALE_MAP_NOT_READ_YET, clearStaleMap, lastStaleMap, noteStaleMap, staleMapRecital };
