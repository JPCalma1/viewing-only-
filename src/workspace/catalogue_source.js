/**
 * Shared, invalidatable catalogue cache for the published parts bank.
 *
 * Both the parts-bank reuse bridge (main.js `_loadPartsBankCatalogue`) and the
 * Components panel (`components_panel.js`) read the SAME `components.csv`. They
 * used to fetch + parse it independently, so opening Components AND pulling from
 * the workspace downloaded and parsed the catalogue twice. This module is the
 * single loader: one fetch + parse per URL, memoised, so the second consumer is
 * free.
 *
 * The cache is keyed by URL but can be explicitly cleared when the manifest is
 * (re)loaded — re-running the SAME bid keeps the URL while the catalogue content
 * changes, so a URL-only cache would otherwise surface last run's parts. Callers
 * detect a refresh via row-array identity (a cleared+reloaded entry is a new
 * array), so no cross-module reset plumbing is needed.
 */
import { parseDelimited } from "../lib/csv.js";

/** @type {Map<string, {rows: Array<Record<string,string>>, total: number, truncated: boolean}>} */
const _cache = new Map();

/**
 * Synchronously peek the cache without fetching. Lets a caller decide whether
 * it is on the cold path (and should, e.g., parallel-fetch a companion file).
 *
 * @param {string} url
 * @returns {{rows: Array<object>, total: number, truncated: boolean} | null}
 */
export function getCachedCatalogue(url) {
  return _cache.get(String(url || "")) || null;
}

/**
 * Drop one cached catalogue (by URL) or, with no argument, the whole cache.
 * Call on manifest (re)load so a bid re-run never serves stale parts.
 *
 * @param {string} [url]
 */
export function clearCatalogueCache(url) {
  if (url == null) _cache.clear();
  else _cache.delete(String(url));
}

/**
 * Fetch + parse a catalogue CSV once per URL, then serve from memory.
 *
 * @param {string} url
 * @param {{fetchImpl?: Function, maxRows?: number, force?: boolean}} [opts]
 *   `fetchImpl` is injectable for tests; defaults to global `fetch`.
 * @returns {Promise<{rows: Array<Record<string,string>>, total: number, truncated: boolean}>}
 * @throws on network / non-OK responses (caller decides the fallback). The
 *   thrown error carries `.status` for HTTP responses (e.g. 404 handling).
 */
export async function loadCatalogue(url, opts = {}) {
  const key = String(url || "");
  if (!key) return { rows: [], total: 0, truncated: false };
  if (!opts.force && _cache.has(key)) return _cache.get(key);
  const doFetch = opts.fetchImpl || (typeof fetch !== "undefined" ? fetch : null);
  if (!doFetch) throw new Error("no fetch available");
  const r = await doFetch(key, { mode: "cors", cache: "no-store" });
  if (!r || !r.ok) {
    const err = new Error(`HTTP ${r ? r.status : "network"}`);
    err.status = r ? r.status : 0;
    throw err;
  }
  const text = await r.text();
  const { rows, total, truncated } = parseDelimited(text, {
    maxRows: Number.isFinite(opts.maxRows) ? opts.maxRows : 5000,
  });
  const entry = { rows, total, truncated };
  _cache.set(key, entry);
  return entry;
}

