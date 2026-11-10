/**
 * Viewer GET /v1/bids/{key_prefix}/loop-turns (TARGET_STATE P9).
 *
 * Fetch only — paint stays in loop_hud.js so landing / main.js do not
 * pull the HUD. Never POST.
 */

import { resolveGatewayAuth } from "./gateway_settings.js";

export async function fetchLoopTurns(prefix, opts = {}) {
  const kp = String(prefix || "").trim().replace(/^\/+|\/+$/g, "");
  if (!kp) return { kind: "loop_turns.v1" };
  const auth = await resolveGatewayAuth();
  if (!auth?.configured) {
    return { kind: "loop_turns.v1", unread: true, status: 0, detail: "gateway_not_configured" };
  }
  const doFetch = typeof opts.fetch === "function" ? opts.fetch : fetch;
  const url = `${String(auth.gatewayUrl || "").replace(/\/+$/, "")}/v1/bids/${kp}/loop-turns`;
  const r = await doFetch(url, {
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization },
  });
  if (r.status === 401 || r.status === 403) {
    let detail = r.status === 401 ? "missing bearer" : "forbidden";
    try {
      const body = await r.json();
      if (body && body.detail) detail = String(body.detail);
    } catch {
      /* keep */
    }
    return { kind: "loop_turns.v1", unread: true, status: r.status, detail };
  }
  if (!r.ok) {
    const err = new Error(`HTTP ${r.status}`);
    err.status = r.status;
    throw err;
  }
  const body = await r.json();
  return body && typeof body === "object" ? body : { kind: "loop_turns.v1" };
}
