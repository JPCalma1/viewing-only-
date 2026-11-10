/** Decision Space transition hop — Idempotency-Key on Approve. No second store. */

import { ownerPrefix } from "./bid_prefix.js";
import { keyForRetryableWrite, settleRetryableWrite, withIdempotencyKey } from "./idempotency_header.js";

export function decisionTransitionPath(entryId, prefix) {
  const id = encodeURIComponent(String(entryId || ""));
  const pre = encodeURIComponent(ownerPrefix(prefix));
  return `/v1/decision-space/entries/${id}/transition?prefix=${pre}`;
}

export function decisionTransitionFingerprint(entryId, prefix, toState, overrideNotes) {
  return `ds-transition:${prefix}:${entryId}:${toState}:${overrideNotes || ""}`;
}

export async function postDecisionTransition(
  entryId,
  prefix,
  toState,
  overrideNotes = "",
  hooks = {},
) {
  const gatewayFetch = hooks.gatewayFetch;
  const throwHttp = hooks.throwHttp;
  if (typeof gatewayFetch !== "function") {
    return { ok: false, detail: "no_gateway" };
  }
  const fp = decisionTransitionFingerprint(entryId, prefix, toState, overrideNotes);
  const key = keyForRetryableWrite(fp, `ds-transition:${prefix}:${entryId}`);
  const r = await gatewayFetch(decisionTransitionPath(entryId, prefix), {
    method: "POST",
    headers: withIdempotencyKey({}, key),
    body: JSON.stringify({ to_state: toState, override_notes: overrideNotes || "" }),
  });
  settleRetryableWrite(fp, r.status);
  if (r.status === 409) {
    const j = await r.json().catch(() => ({}));
    return { ok: false, requiresNotes: j?.detail === "requires_override_notes", detail: j?.detail || "conflict" };
  }
  if (!r.ok) {
    if (typeof throwHttp === "function") await throwHttp(r);
    return { ok: false, detail: `HTTP ${r.status}` };
  }
  return { ok: true, entry: await r.json(), idempotency_key: key };
}
