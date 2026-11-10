/**
 * Gateway fetch for the purchase-order panel.
 * A 422 detail is shown as the sentence the operator can act on.
 * Reads ride bidScopedFetch (NS-115 3.1): a late answer for the previous bid is dropped as bid_mismatch.
 * Writes are stamped with no bid, so their answer is never dropped.
 */

import { bidScopedFetch } from "./bid_scoped_fetch.js";
import { selectBidPrefix } from "./state/prefix_selector.js";

export async function procurementGatewayFetch(path, init = {}) {
  const method = String(init.method || "GET").toUpperCase();
  const read = method === "GET" || method === "HEAD";
  return bidScopedFetch(path, init, read ? () => selectBidPrefix() : "", {
    unconfigured: "Gateway not configured.",
    panel: "procurement_panel",
  });
}

export async function procurementThrowHttp(response) {
  const raw = await response.text().catch(() => "");
  let detail = raw;
  try {
    const body = JSON.parse(raw);
    const value = body?.detail;
    detail = typeof value === "string"
      ? value
      : value?.message || value?.detail || (value == null ? raw : JSON.stringify(value));
  } catch {
    /* not JSON — keep the raw body */
  }
  throw new Error(`HTTP ${response.status}${detail ? `: ${String(detail).slice(0, 400)}` : ""}`);
}
