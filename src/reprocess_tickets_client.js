/**
 * Gateway client for RUNTIME_FIRST R2 tickets.
 * Approve / deny / force never invent a live snapshot on the client.
 */

import { isBidBoundPrefix } from "./bid_prefix.js";
import {
  keyForRetryableWrite,
  settleRetryableWrite,
  withIdempotencyKey,
} from "./idempotency_header.js";

async function _gw(path, init = {}) {
  // On the call, so the entry graph does not take the gateway client.
  const { gatewayFetch } = await import("./gateway/client.js");
  try {
    return await gatewayFetch(path, init);
  } catch (err) {
    if (err && err.code === "no_gateway") {
      const wrapped = new Error("Gateway not configured.");
      wrapped.status = 0;
      throw wrapped;
    }
    throw err;
  }
}

async function _json(r) {
  const err = new Error(`HTTP ${r.status}`);
  err.status = r.status;
  if (!r.ok) {
    try {
      const body = await r.json();
      if (body && body.detail) err.message = String(body.detail);
      if (body && body.code) err.code = String(body.code);
    } catch {
      /* keep HTTP status */
    }
    throw err;
  }
  const body = await r.json();
  return body && typeof body === "object" ? body : {};
}

export async function listTickets(keyPrefix) {
  const prefix = String(keyPrefix || "").trim().replace(/\/+$/, "");
  if (!prefix || !isBidBoundPrefix(prefix)) return { tickets: [], open: 0 };
  return _json(await _gw(`/v1/runtime/tickets/${encodeURI(prefix)}`));
}

export async function approveTicket(ticketId, keyPrefix) {
  const tid = String(ticketId || "").trim();
  const prefix = String(keyPrefix || "").trim().replace(/\/+$/, "");
  const key = keyForRetryableWrite(`${tid}|${prefix}`, `ticket-approve:${tid}`);
  return _json(
    await _gw(`/v1/runtime/tickets/${encodeURIComponent(tid)}/approve`, {
      method: "POST",
      headers: withIdempotencyKey({}, key),
      body: JSON.stringify({ key_prefix: prefix }),
    }),
  );
}

export async function denyTicket(ticketId, keyPrefix, reason) {
  const tid = String(ticketId || "").trim();
  const prefix = String(keyPrefix || "").trim().replace(/\/+$/, "");
  const why = String(reason || "").trim();
  const key = keyForRetryableWrite(`${tid}|${prefix}|${why}`, `ticket-deny:${tid}`);
  return _json(
    await _gw(`/v1/runtime/tickets/${encodeURIComponent(tid)}/deny`, {
      method: "POST",
      headers: withIdempotencyKey({}, key),
      body: JSON.stringify({ key_prefix: prefix, reason: why }),
    }),
  );
}

export async function holdTicket(keyPrefix, reason = "") {
  const prefix = String(keyPrefix || "").trim().replace(/\/+$/, "");
  const why = String(reason || "");
  const fp = `${prefix}|hold|${why}`;
  const key = keyForRetryableWrite(fp, `ticket-hold:${prefix}`);
  const response = await _gw("/v1/runtime/tickets/hold", {
    method: "POST",
    headers: withIdempotencyKey({}, key),
    body: JSON.stringify({ key_prefix: prefix, reason: why }),
  });
  settleRetryableWrite(fp, response.status);
  return _json(response);
}

export async function releaseHold(keyPrefix) {
  const prefix = String(keyPrefix || "").trim().replace(/\/+$/, "");
  const fp = `${prefix}|release`;
  const key = keyForRetryableWrite(fp, `ticket-release:${prefix}`);
  const response = await _gw("/v1/runtime/tickets/release", {
    method: "POST",
    headers: withIdempotencyKey({}, key),
    body: JSON.stringify({ key_prefix: prefix }),
  });
  settleRetryableWrite(fp, response.status);
  return _json(response);
}

export async function forceLiveProcess(keyPrefix, reason) {
  const prefix = String(keyPrefix || "").trim().replace(/\/+$/, "");
  const why = String(reason || "").trim();
  const key = keyForRetryableWrite(`${prefix}|${why}`, `ticket-force:${prefix}`);
  return _json(
    await _gw("/v1/runtime/tickets/force", {
      method: "POST",
      headers: withIdempotencyKey({}, key),
      body: JSON.stringify({ key_prefix: prefix, reason: why }),
    }),
  );
}
