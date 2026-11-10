/**
 * The gateway client (NS-40; 05 §2.13 t8). One door for every viewer call to the gateway.
 *
 * It composes what already exists instead of copying it:
 *   - bidScopedFetch: the bid is stamped at call time, a late answer for another bid is
 *     dropped (`bid_moved`, counted as `bid_mismatch` friction), reads abort on a bid move,
 *     and the deadline is armed at send (NS-115).
 *   - Idempotency-Key on every write (POST · PUT · PATCH · DELETE), minted once per call and
 *     kept by the caller across retries. The gateway allows the header (app.py CORS).
 *
 * Callers migrate off private `_gatewayFetch` wrappers one file at a time (the copy ratchet in
 * bid_scoped_fetch.spec.js only falls). Nothing here reads a secret: auth comes from
 * resolveGatewayAuth() inside bidScopedFetch.
 */

import { bidScopedFetch, isBidMoved, stampOpenBid } from "../bid_scoped_fetch.js";

export { isBidMoved };

/** Kept so a case can reset between reads. The drop is per response, so there is no latch. */
export function resetLazyBidGuard() {}

/**
 * The fetch itself stays unstamped. `dropIfGuardMoved` decides from this body,
 * so a flag-off read is not aborted when the open bid changes.
 */
export function guardFetchOpts(getOpenBid, panel) {
  void getOpenBid;
  return { getOpenBid: "", panel };
}

/**
 * Drop only when THIS body says `bid_guard` and the open bid moved since the send.
 * The key absent (flag off) returns the same body. A later body is judged on its own.
 */
export function dropIfGuardMoved(asked, getOpenBid, body) {
  if (!body || body.bid_guard !== true) return body;
  const now = typeof getOpenBid === "function" ? getOpenBid() : getOpenBid;
  if (stampOpenBid(asked) !== stampOpenBid(now)) {
    const err = new Error("bid changed");
    err.name = "BidMoved";
    err.code = "bid_moved";
    throw err;
  }
  return body;
}

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** A new key for one logical write. Callers that retry pass the same key back in `opts.idempotencyKey`. */
export function newIdempotencyKey() {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hasHeader(headers, name) {
  const want = name.toLowerCase();
  return Object.keys(headers || {}).some((k) => k.toLowerCase() === want);
}

/**
 * @param {string} path gateway path (or absolute URL)
 * @param {RequestInit & { headers?: Record<string, string> }} [init]
 * @param {{ getOpenBid?: (() => string)|string, panel?: string, unconfigured?: string, idempotencyKey?: string, deadlineMs?: number }} [opts]
 * @returns {Promise<Response>}
 */
export function gatewayFetch(path, init = {}, opts = {}) {
  const method = String(init.method || "GET").toUpperCase();
  const headers = { ...(init.headers || {}) };
  if (WRITE_METHODS.has(method) && !hasHeader(headers, "Idempotency-Key")) {
    headers["Idempotency-Key"] = opts.idempotencyKey || newIdempotencyKey();
  }
  const ms = Number(opts.deadlineMs);
  const deadlineMs = Number.isFinite(ms) && ms > 0 ? ms : undefined;
  return bidScopedFetch(path, { ...init, method, headers }, opts.getOpenBid ?? "", {
    unconfigured: opts.unconfigured,
    panel: opts.panel,
    deadlineMs,
  });
}

/**
 * JSON in, JSON out. Throws an Error with `status` and `body` on a non-2xx answer; a bid move
 * rejects with the `bid_moved` error (test with isBidMoved) and must not paint.
 * @param {string} path
 * @param {{ method?: string, body?: unknown, headers?: Record<string, string>, signal?: AbortSignal }} [req]
 * @param {Parameters<typeof gatewayFetch>[2]} [opts]
 */
export async function gatewayJson(path, req = {}, opts = {}) {
  const { body, ...rest } = req;
  const init = { ...rest, ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }) };
  const response = await gatewayFetch(path, init, opts);
  let parsed = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }
  if (!response.ok) {
    const err = new Error(`gateway ${response.status}`);
    err.status = response.status;
    err.body = parsed;
    throw err;
  }
  return parsed;
}
