/**
 * Gateway client for RUNTIME_FIRST R4 — read-only trace page.
 * Never invents yield or hashes on the client.
 */

import { selectBidPrefix } from "./state/prefix_selector.js";

async function _read(path) {
  // On the call, so the entry graph does not take the gateway client.
  const { gatewayFetch } = await import("./gateway/client.js");
  try {
    return await gatewayFetch(path, {}, { getOpenBid: () => selectBidPrefix() });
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
    } catch {
      /* keep HTTP status */
    }
    throw err;
  }
  const body = await r.json();
  return body && typeof body === "object" ? body : {};
}

export async function fetchTracePage(keyPrefix, runId) {
  const prefix = String(keyPrefix || "").trim().replace(/\/+$/, "");
  if (!prefix) return null;
  const q = runId ? `?run_id=${encodeURIComponent(String(runId))}` : "";
  return _json(await _read(`/v1/runtime/trace/${encodeURI(prefix)}${q}`));
}

export default { fetchTracePage };
