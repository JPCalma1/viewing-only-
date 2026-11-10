/**
 * Viewer fetch deadline (TARGET_STATE P11 T2): one `fetch(` + `AbortSignal`,
 * named failure is timeout · outage — never the raw body. Default 30 s.
 * Phase 5: live-browser calls run through fetch_burst.js (lazy — entry stays
 * lean); Vitest (`vi`/`VITEST`) stays unbounded/un-deduped so manual-promise
 * mocks never deadlock.
 */

export const FETCH_DEADLINE_MS = 30_000;

// Vitest (MODE === "test", a build-time constant) stays unbounded/un-deduped
// so manual-promise fetch mocks never deadlock; in prod builds the branch is
// eliminated entirely.
function _deadlineSignal(ms) {
  if (typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
  const ctrl = new AbortController(); // Safari / iOS < 16 have no AbortSignal.timeout
  setTimeout(() => ctrl.abort(new DOMException("signal timed out", "TimeoutError")), ms);
  return ctrl.signal;
}

function _fetchOnce(url, init, ms) {
  return fetch(url, { ...init, signal: init.signal || _deadlineSignal(ms) });
}

/** The caller's signal plus a deadline armed now (at send), whichever ends first. */
function _linkedSignal(signal, ms) {
  const deadline = _deadlineSignal(ms);
  if (!signal) return deadline;
  if (typeof AbortSignal.any === "function") return AbortSignal.any([signal, deadline]);
  const ctrl = new AbortController();
  for (const s of [signal, deadline]) {
    if (s.aborted) {
      ctrl.abort(s.reason);
      break;
    }
    s.addEventListener("abort", () => ctrl.abort(s.reason), { once: true });
  }
  return ctrl.signal;
}

function _fetchOnceLinked(url, init, ms) {
  return fetch(url, { ...init, signal: _linkedSignal(init.signal, ms) });
}

let _burstMod;

/**
 * @param {string|URL} url
 * @param {RequestInit} [init]
 * @param {number} [ms]
 */
export function fetchWithDeadline(url, init = {}, ms = FETCH_DEADLINE_MS) {
  // keepalive sends (open / friction reports at pagehide) go out at once — a
  // queued or lazily-loaded send is lost when the page goes away.
  if (import.meta.env.MODE === "test" || init.keepalive) return _fetchOnce(url, init, ms);
  return withBurst(() => import("./fetch_burst.js"), url, init, ms);
}

/**
 * Phase 6: a read that carries its own cancel signal (bid moves) AND needs the
 * deadline. The deadline is armed when the request is sent — after the
 * limiter queue — so a read queued behind a burst never times out unsent.
 * @param {string|URL} url
 * @param {RequestInit} [init]
 * @param {number} [ms]
 */
export function fetchWithSendDeadline(url, init = {}, ms = FETCH_DEADLINE_MS) {
  if (import.meta.env.MODE === "test") return _fetchOnceLinked(url, init, ms);
  return withBurst(() => import("./fetch_burst.js"), url, init, ms, _fetchOnceLinked);
}

/**
 * The limiter is an optimisation, never a dependency: when its chunk fails to
 * load (a tab open across a deploy) the request goes straight out, and the
 * next call retries the import instead of reusing the cached rejection.
 */
export function withBurst(load, url, init, ms, once = _fetchOnce) {
  return (_burstMod ||= load()).then(
    (mod) => mod.burstFetch(url, init, ms, once),
    () => {
      _burstMod = undefined;
      return once(url, init, ms);
    },
  );
}

/**
 * @param {string} dependency
 * @param {unknown} err
 * @returns {string}
 */
export function fetchFailureText(dependency, err) {
  const name = String(err && /** @type {{name?: string}} */ (err).name ? err.name : "");
  if (name === "AbortError" || name === "TimeoutError") return `${dependency} timeout`;
  if (err instanceof Error && err.message) return err.message;
  return String(err || `${dependency} outage`);
}
