/**
 * Viewer Idempotency-Key helper — one mint, retries reuse, success starts over.
 *
 * Golden rule 6 / IDEMPOTENCY_TODAY: the gateway two-call is opt-in. A
 * viewer write that may retry (network drop, Register-again) must send
 * the same key for the same body. A later intentional write (second
 * Process) must mint a new key so we do not replay a finished publish.
 */

/**
 * @param {string} [scope]
 * @returns {string}
 */
export function mintIdempotencyKey(scope = "") {
  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `k-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const prefix = String(scope || "").trim();
  return prefix ? `${prefix}:${id}` : id;
}

/** @type {{ fp: string, key: string } | null} */
let _inflight = null;

/**
 * Reuse the last key while a call with the same fingerprint is still
 * in-flight or just failed. Clear on success so the next user action
 * is a new write.
 *
 * @param {string} fingerprint
 * @param {string} [scope]
 * @returns {string}
 */
export function keyForRetryableWrite(fingerprint, scope = "") {
  const fp = String(fingerprint || "");
  if (_inflight && _inflight.fp === fp) return _inflight.key;
  const key = mintIdempotencyKey(scope);
  _inflight = { fp, key };
  return key;
}

/** Mark the fingerprint as finished so the next action mints a new key. */
export function clearRetryableWrite(fingerprint) {
  if (_inflight && _inflight.fp === String(fingerprint || "")) _inflight = null;
}

/**
 * Keep the key only when the write may have landed unseen (network / 5xx).
 * 2xx and 4xx finished — the next click is a new attempt (role grant, flag on).
 *
 * @param {string} fingerprint
 * @param {number} [status]
 */
export function settleRetryableWrite(fingerprint, status) {
  const code = Number(status) || 0;
  if (code >= 500) return;
  clearRetryableWrite(fingerprint);
}

/** Test hook — never call from production mounts. */
export function resetRetryableWritesForTests() {
  _inflight = null;
}

/**
 * @param {Record<string, string>} headers
 * @param {string} key
 * @returns {Record<string, string>}
 */
export function withIdempotencyKey(headers, key) {
  const next = { ...(headers || {}) };
  if (key) next["Idempotency-Key"] = key;
  return next;
}
