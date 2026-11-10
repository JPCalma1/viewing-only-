/**
 * NS-19-t2. The static viewer does not read LUXON_REGION_DOCK.
 * Docking is off unless the page opt-in is on: ?region_dock=1, or
 * localStorage luxon.region_dock = "1". Off keeps the caller's body mount.
 */

const ON = new Set(["1", "true", "yes", "on"]);
export const REGION_DOCK_STORAGE_KEY = "luxon.region_dock";

let _rm = null;
const _gen = new Map();

function flagOn(raw) {
  return ON.has(String(raw || "").trim().toLowerCase());
}

export function regionDockEnabled() {
  try {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location?.search || "");
    if (flagOn(params.get("region_dock"))) return true;
    return flagOn(window.localStorage?.getItem(REGION_DOCK_STORAGE_KEY));
  } catch {
    return false;
  }
}

export function loadedRegionManager() {
  return _rm;
}

export function bindRegionManager(rm) {
  _rm = rm || null;
  return _rm;
}

function bump(id) {
  const n = (_gen.get(id) || 0) + 1;
  _gen.set(id, n);
  return n;
}

/**
 * Move `spec.el` into its region when the flag is on.
 * A loaded manager unmounts a closed surface before this function returns.
 * A late import from an older call does not reopen a newer one.
 * `load` is `() => import("./region_manager.js")` from the caller, so the
 * caller source keeps that import string.
 * @param {object} spec
 * @param {boolean} wantOpen
 * @param {() => Promise<object>} load
 */
export function followRegionDock(spec, wantOpen, load) {
  if (!regionDockEnabled()) return false;
  const id = String(spec?.id || "");
  const gen = bump(id);
  const run = (rm) => {
    if (!rm || _gen.get(id) !== gen) return null;
    bindRegionManager(rm);
    if (!wantOpen) {
      rm.unmount(id);
      return { shown: false, unmounted: true };
    }
    rm.dock(spec.region, spec);
    return rm.show(id);
  };
  const loaded = loadedRegionManager();
  if (loaded) return run(loaded);
  void Promise.resolve()
    .then(() => (typeof load === "function" ? load() : null))
    .then(run)
    .catch(() => null);
  return false;
}
