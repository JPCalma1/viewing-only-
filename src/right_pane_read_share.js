/**
 * One in-flight read per bid for the right pane, then that value for a short time.
 * A missed read is not kept, so the next return tries again.
 */

export const RIGHT_PANE_READ_TTL_MS = 15_000;

/** @type {Map<string, { at: number, value: unknown }>} */
const fresh = new Map();
/** @type {Map<string, Promise<unknown>>} */
const inflight = new Map();

export function resetRightPaneReads() {
  fresh.clear();
  inflight.clear();
}

/**
 * @param {string} key
 * @param {() => Promise<unknown>} load
 * @param {{ now?: () => number, ttlMs?: number }} [opts]
 */
export function shareRightPaneRead(key, load, opts = {}) {
  const id = String(key || "");
  const now = typeof opts.now === "function" ? opts.now : () => Date.now();
  const ttl = Number.isFinite(opts.ttlMs) ? opts.ttlMs : RIGHT_PANE_READ_TTL_MS;
  const hit = fresh.get(id);
  if (hit && now() - hit.at < ttl) return Promise.resolve(hit.value);
  const pending = inflight.get(id);
  if (pending) return pending;
  const job = Promise.resolve()
    .then(load)
    .then((value) => {
      if (value != null) fresh.set(id, { at: now(), value });
      return value;
    })
    .finally(() => {
      if (inflight.get(id) === job) inflight.delete(id);
    });
  inflight.set(id, job);
  return job;
}
