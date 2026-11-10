/**
 * Canonical address parser and writer (`?prefix=&run=&review=&stage=&panel=&entity=`, 03 §2.7, 18 §3.3 B2).
 */

const _KEYS = ["prefix", "run", "review", "stage", "panel", "entity"];

const _NAV_WIDE_ON = new Set(["1", "true", "yes", "on"]);
const _CANVAS_FACTS_ON = new Set(["1", "true", "yes", "on"]);

/**
 * NS-249 round 1 (11-09 audit B4, R12): the canvas facts table beside the canvas is opt-in:
 * ?canvas_facts=1, localStorage luxon.canvas_facts = "1", or window.__LUXON_CANVAS_FACTS.
 * Off mounts nothing and the page is exactly origin/main.
 */
export function canvasFactsEnabled(search) {
  const on = (raw) => _CANVAS_FACTS_ON.has(String(raw ?? "").trim().toLowerCase());
  try {
    if (typeof window !== "undefined" && on(window.__LUXON_CANVAS_FACTS)) return true;
    const s = search != null ? String(search) : typeof location !== "undefined" ? location.search || "" : "";
    if (on(new URLSearchParams(s.replace(/^\?/, "")).get("canvas_facts"))) return true;
    if (typeof window !== "undefined") return on(window.localStorage?.getItem("luxon.canvas_facts"));
  } catch {
    return false;
  }
  return false;
}

/**
 * NS-190/191 widened compass links + drawer history (pushState, popstate) are opt-in:
 * ?nav_wide=1, localStorage luxon.nav_wide = "1", or window.__LUXON_NAV_WIDE.
 * Off keeps the 5-panel compass allowlist and a drawer that writes no history.
 */
export function navWideEnabled(search) {
  const on = (raw) => _NAV_WIDE_ON.has(String(raw ?? "").trim().toLowerCase());
  try {
    if (typeof window !== "undefined" && on(window.__LUXON_NAV_WIDE)) return true;
    const s = search != null ? String(search) : typeof location !== "undefined" ? location.search || "" : "";
    if (on(new URLSearchParams(s.replace(/^\?/, "")).get("nav_wide"))) return true;
    if (typeof window !== "undefined") return on(window.localStorage?.getItem("luxon.nav_wide"));
  } catch {
    return false;
  }
  return false;
}

/**
 * NS-11 round 1 (11-09 audit B5, R12): picks bind to components through the open
 * snapshot's identity map and showInScene resolves component subjects via bySubject.
 * Opt-in: ?pick_binding=1, localStorage luxon.pick_binding = "1", or window.__LUXON_PICK_BINDING.
 * Off sends no manifest on picks, paints no component row, and steers exactly as origin/main.
 */
export function pickBindingEnabled(search) {
  const on = (raw) => _NAV_WIDE_ON.has(String(raw ?? "").trim().toLowerCase());
  try {
    if (typeof window !== "undefined" && on(window.__LUXON_PICK_BINDING)) return true;
    const s = search != null ? String(search) : typeof location !== "undefined" ? location.search || "" : "";
    if (on(new URLSearchParams(s.replace(/^\?/, "")).get("pick_binding"))) return true;
    if (typeof window !== "undefined") return on(window.localStorage?.getItem("luxon.pick_binding"));
  } catch {
    return false;
  }
  return false;
}

export function parseAddress(input = typeof location !== "undefined" ? location.search : "") {
  const s = String(input || "");
  const q = new URLSearchParams(s.includes("?") ? s.slice(s.indexOf("?") + 1).split("#")[0] : s.replace(/^\?/, ""));
  const out = {};
  for (const k of _KEYS) out[k] = String(q.get(k) || "").trim();
  return out;
}

export function writeAddress(addr = {}, { replace = false, state = null, window: win = typeof window !== "undefined" ? window : null } = {}) {
  if (!win || !win.location || !win.history) return "";
  const url = new URL(win.location.href || "https://www.mdcc.online/");
  for (const k of _KEYS) {
    if (addr[k] !== undefined) {
      const v = String(addr[k] || "").trim();
      if (v) url.searchParams.set(k, v);
      else url.searchParams.delete(k);
    }
  }
  const rel = `${url.pathname}${url.search}${url.hash}`;
  try {
    win.history[replace ? "replaceState" : "pushState"](state, "", rel);
  } catch {
    /* history unavailable */
  }
  return rel;
}

/** Same-tab navigation. `location.replace`, then `location.href` when replace is unavailable. */
export function replaceLocation(win, href) {
  const next = String(href || "");
  if (!win || !win.location) return false;
  try {
    win.location.replace(next);
  } catch {
    win.location.href = next;
  }
  return true;
}
