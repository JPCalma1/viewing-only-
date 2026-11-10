/**
 * Build stamp — which deploy is this browser running?
 *
 * Vite injects the git short sha + build time at build. Operators compare the
 * stamp against the latest push to see instantly whether they still hold a
 * cached bundle (hard refresh) — no more "is it deployed yet?" guessing.
 */

/* global __LUXON_BUILD_SHA__, __LUXON_BUILD_TIME__ */

/** @returns {{ sha: string, time: string }} empty strings when unknown (dev / tests). */
export function buildStamp() {
  let sha = "";
  let time = "";
  try {
    sha = String(typeof __LUXON_BUILD_SHA__ === "string" ? __LUXON_BUILD_SHA__ : "");
  } catch {
    /* not defined outside Vite build */
  }
  try {
    time = String(typeof __LUXON_BUILD_TIME__ === "string" ? __LUXON_BUILD_TIME__ : "");
  } catch {
    /* not defined outside Vite build */
  }
  return { sha, time };
}

/**
 * One quiet line for the Platform Command hub footer.
 * @param {{ sha?: string, time?: string }} [stamp]
 * @returns {string} e.g. "Build 598dfa4 · 2026-08-11 08:29Z" or "Build: dev".
 */
export function buildStampLine(stamp) {
  const s = stamp || buildStamp();
  const sha = String(s.sha || "").trim();
  const time = String(s.time || "").trim().replace("T", " ");
  if (!sha && !time) return "Build: dev";
  return ["Build", sha, time && `· ${time}`].filter(Boolean).join(" ");
}

/**
 * Is the running bundle older than the deployed one?
 * @param {{ sha?: string }} running   embedded stamp (empty sha in dev — never stale)
 * @param {{ sha?: string }|null} latest   parsed version.json
 * @returns {boolean}
 */
export function isStaleBuild(running, latest) {
  const mine = String(running?.sha || "").trim();
  const live = String(latest?.sha || "").trim();
  if (!mine || !live) return false;
  return mine !== live;
}

/**
 * Fetch deployed version.json past any CDN/browser cache (query busts the key).
 * Best-effort: null on any failure — never invent staleness.
 * @param {{ fetchImpl?: typeof fetch }} [opts]
 * @returns {Promise<{ sha: string, time: string }|null>}
 */
export async function fetchDeployedVersion(opts = {}) {
  const f = opts.fetchImpl || (typeof fetch === "function" ? fetch : null);
  if (!f) return null;
  try {
    const res = await f(`version.json?ts=${Date.now()}`, { cache: "no-store" });
    if (!res?.ok) return null;
    const data = await res.json();
    return { sha: String(data?.sha || ""), time: String(data?.time || "") };
  } catch {
    return null;
  }
}

/**
 * Reload past a stale CDN-cached index.html: query string changes the cache key.
 * @param {{ sha?: string, locationImpl?: Location }} [opts]
 */
export function reloadPastStaleCache(opts = {}) {
  const loc = opts.locationImpl || (typeof location !== "undefined" ? location : null);
  if (!loc) return;
  const sha = String(opts.sha || "latest").trim() || "latest";
  try {
    const url = new URL(loc.href);
    url.searchParams.set("v", sha);
    loc.replace(url.toString());
  } catch {
    /* best-effort */
  }
}
