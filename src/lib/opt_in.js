/**
 * One page opt-in parser shared by every lazy viewer feature (R12).
 *
 * A feature is off unless `window.__LUXON_<KEY>`, `?<key>`, or
 * `localStorage luxon.<key>` is one of 1/true/yes/on. `<KEY>` is the feature
 * key upper-cased for the global and used as-is for the param and storage key.
 *
 * This module is tiny and stays in the entry chunk: callers that must decide
 * BEFORE a dynamic import() check it inline here, so a flag-off page fetches
 * nothing for the feature. The lazy feature modules delegate their
 * `*Enabled(search)` export to this same parser so there is exactly one
 * definition of "on".
 */

const ON = new Set(["1", "true", "yes", "on"]);

/**
 * @param {string} key feature key, e.g. "chat_goto", "federated_scene", "as_of_past"
 * @param {string} [search] optional query string override (tests); defaults to location.search
 * @returns {boolean}
 */
export function optInOn(key, search) {
  const name = String(key || "").trim();
  if (!name) return false;
  const on = (raw) => ON.has(String(raw ?? "").trim().toLowerCase());
  const globalKey = `__LUXON_${name.toUpperCase()}`;
  const storageKey = `luxon.${name}`;
  try {
    if (typeof window !== "undefined" && on(window[globalKey])) return true;
    const s = search != null ? String(search) : typeof location !== "undefined" ? location.search || "" : "";
    if (on(new URLSearchParams(s.replace(/^\?/, "")).get(name))) return true;
    if (typeof window !== "undefined") return on(window.localStorage?.getItem(storageKey));
  } catch {
    return false;
  }
  return false;
}
