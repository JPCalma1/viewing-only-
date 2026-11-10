/**
 * Viewer GET /v1/calibration (TARGET_STATE P8).
 *
 * Fetch only — the Tech Console paint stays in calibration_face.js so
 * Decision Space / Procurement / canvas can read the payload without
 * pulling the console card into the landing graph.
 */

import { resolveGatewayAuth } from "./gateway_settings.js";

export async function fetchCalibration(prefix, opts = {}) {
  const kp = String(prefix || "").trim();
  if (!kp) return { kind: "calibration.v1" };
  const auth = await resolveGatewayAuth();
  if (!auth?.configured) {
    return { kind: "calibration.v1", unread: true, status: 0, detail: "gateway_not_configured" };
  }
  const doFetch = typeof opts.fetch === "function" ? opts.fetch : fetch;
  const url = `${String(auth.gatewayUrl || "").replace(/\/+$/, "")}/v1/calibration?prefix=${encodeURIComponent(kp)}`;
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
    return { kind: "calibration.v1", unread: true, status: r.status, detail };
  }
  if (r.status === 404) {
    let detail = "disabled";
    try {
      const body = await r.json();
      if (body && body.detail) detail = String(body.detail);
    } catch {
      /* keep */
    }
    return { kind: "calibration.v1", disabled: true, detail };
  }
  if (!r.ok) {
    const err = new Error(`HTTP ${r.status}`);
    err.status = r.status;
    throw err;
  }
  const body = await r.json();
  return body && typeof body === "object" ? body : { kind: "calibration.v1" };
}
