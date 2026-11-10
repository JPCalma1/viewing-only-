/**
 * Shared, invalidatable text cache for published run artifacts (CSV/JSON URLs
 * advertised on `manifest.viewer.outputArtifacts`).
 *
 * The Data panel (BOQ + scope previews), the Run Governance panel (readiness,
 * proposals, …), and the DFMA kernel all read the SAME artifact URLs. They each
 * fetched + parsed independently, so opening one panel and then another — or
 * re-opening a panel — re-downloaded the file. The governance panel alone
 * fetches the readiness CSV twice (its `refresh` + `refreshOrchestrator` paths).
 *
 * This is the single text loader: ONE network fetch per URL, memoised, with
 * concurrent callers sharing the in-flight request. Consumers keep their own
 * parsers (BOQ uses `parseCsvPreview`, governance uses `parseDelimited`), so
 * only the network round-trip is shared — parsing behaviour is unchanged.
 *
 * Invalidation mirrors `catalogue_source`: the cache is keyed by URL and CLEARED
 * on manifest (re)load. Manifest artifact URLs are BID-scoped (the key prefix
 * carries no run id — see `manifest._output_artifact_urls_from_spaces`), so the
 * SAME URL serves new content after a re-run; the manifest-reload boundary is
 * the correct invalidation point. `cache: "no-store"` therefore stays at the
 * HTTP layer (a cache-cleared refetch always pulls fresh bytes) — exactly the
 * trade-off `catalogue_source` makes.
 */

/** @type {Map<string, {text: string}>} */
const _cache = new Map();
/** @type {Map<string, Promise<{ok: boolean, status: number, text: string, error?: string}>>} */
const _inflight = new Map();

/**
 * Drop one cached artifact (by URL) or, with no argument, the whole cache.
 * Call on manifest (re)load so a bid re-run never serves stale artifact text.
 * @param {string} [url]
 */
export function clearArtifactCache(url) {
  if (url == null) {
    _cache.clear();
    _inflight.clear();
  } else {
    const k = String(url);
    _cache.delete(k);
    _inflight.delete(k);
  }
}

/**
 * Synchronously peek the cached text without fetching.
 * @param {string} url
 * @returns {string | null}
 */
export function getCachedArtifactText(url) {
  const entry = _cache.get(String(url || ""));
  return entry ? entry.text : null;
}

/**
 * Fetch an artifact's text once per URL, then serve from memory.
 *
 * Never throws: returns a result envelope so callers keep their existing
 * fallback copy. Only OK responses are memoised, so a transient failure (404 /
 * network) is retried on the next call rather than cached.
 *
 * @param {string} url
 * @param {{fetchImpl?: Function, force?: boolean}} [opts]
 * @returns {Promise<{ok: boolean, status: number, text: string, error?: string, cached?: boolean}>}
 */
export async function fetchArtifactText(url, opts = {}) {
  const key = String(url || "");
  if (!key) return { ok: false, status: 0, text: "", error: "no_url" };
  if (!opts.force && _cache.has(key)) {
    return { ok: true, status: 200, text: _cache.get(key).text, cached: true };
  }
  if (!opts.force && _inflight.has(key)) return _inflight.get(key);

  const doFetch = opts.fetchImpl || (typeof fetch !== "undefined" ? fetch : null);
  if (!doFetch) return { ok: false, status: 0, text: "", error: "no_fetch" };

  const p = (async () => {
    try {
      const r = await doFetch(key, { mode: "cors", cache: "no-store" });
      const status = r ? r.status : 0;
      if (!r || !r.ok) return { ok: false, status, text: "", error: `http_${status}` };
      const text = await r.text();
      _cache.set(key, { text }); // cache only successful responses
      return { ok: true, status, text };
    } catch (e) {
      return { ok: false, status: 0, text: "", error: `fetch_failed:${e?.message || e}` };
    } finally {
      _inflight.delete(key);
    }
  })();
  _inflight.set(key, p);
  return p;
}

