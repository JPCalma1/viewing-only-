/**
 * Live-browser burst control for `fetchWithDeadline` (Phase 5).
 *
 * A `bid:context_changed` fans out to dozens of subscribers firing gateway
 * reads at the same millisecond; the burst saturated the single gateway
 * worker and stamped 504s across the shell. This module is imported lazily
 * by fetch_deadline.js so the entry chunk keeps only the thin shell.
 *   - identical in-flight GETs (same URL + every header, no caller signal,
 *     no body) share one network call; extra waiters get `resp.clone()`
 *     before any body is read;
 *   - a concurrency cap drains a burst in waves. The deadline clock starts
 *     when the slot is acquired, never while a request waits in the queue.
 * Callers with their own `signal` or a body opt out of dedupe but still
 * occupy limiter slots; the slot releases on settle (which covers abort).
 */

const MAX_CONCURRENT_BROWSER = 6;

let _activeCount = 0;
const _waiters = [];
const _inflightReads = new Map();

function _acquireSlot(signal) {
  if (_activeCount < MAX_CONCURRENT_BROWSER) {
    _activeCount += 1;
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    _waiters.push(resolve);
    // A caller whose own deadline fires while queued leaves the queue unsent
    // and never takes a slot.
    signal?.addEventListener?.("abort", () => {
      const at = _waiters.indexOf(resolve);
      if (at >= 0) _waiters.splice(at, 1);
      reject(signal.reason || new DOMException("Aborted", "AbortError"));
    }, { once: true });
  });
}

function _releaseSlot() {
  const next = _waiters.shift();
  if (next) {
    // Hand the slot straight to the next waiter instead of freeing first.
    next();
    return;
  }
  _activeCount -= 1;
}

/**
 * @param {string|URL} url
 * @param {RequestInit} init
 * @returns {string} dedupe key, or "" when this request is never shared.
 */
function _dedupeKey(url, init) {
  const method = String(init.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") return "";
  if (init.signal || init.body != null) return "";
  // Every header counts (a Headers instance or a plain object): two reads that
  // differ in Authorization, bid scope or Accept never share one response.
  const headers = [...new Headers(init.headers || {}).entries()].sort().join("\n");
  return `${method} ${String(url)} ${init.credentials || ""} ${init.cache || ""}\n${headers}`;
}

/**
 * @param {string|URL} url
 * @param {RequestInit} init
 * @param {number} ms
 * @param {(url: string|URL, init: RequestInit, ms: number) => Promise<Response>} fetchOnce
 */
export function burstFetch(url, init, ms, fetchOnce) {
  const key = _dedupeKey(url, init);
  const shared = key ? _inflightReads.get(key) : null;
  if (shared) {
    // A waiter's clone is cut the moment the response lands — before the first
    // caller can start reading the body (a clone of a read body throws).
    return new Promise((resolve, reject) => shared.waiters.push({ resolve, reject }));
  }
  const queued = _acquireSlot(init.signal);
  const promise = queued.then(() => fetchOnce(url, init, ms));
  // Release only a slot that was taken: a queued abort never held one.
  queued.then(() => promise.then(_releaseSlot, _releaseSlot), () => {});
  if (!key) return promise;
  const entry = { waiters: [] };
  _inflightReads.set(key, entry);
  return promise.then(
    (resp) => {
      _inflightReads.delete(key);
      for (const w of entry.waiters) {
        try {
          w.resolve(resp && typeof resp.clone === "function" ? resp.clone() : resp);
        } catch (err) {
          w.reject(err);
        }
      }
      return resp;
    },
    (err) => {
      _inflightReads.delete(key);
      for (const w of entry.waiters) w.reject(err);
      throw err;
    },
  );
}
