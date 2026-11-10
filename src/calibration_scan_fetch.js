import { resolveGatewayAuth } from "./gateway_settings.js";

export async function fetchCalibrationScan(opts = {}) {
  const auth = await resolveGatewayAuth();
  if (!auth?.configured) return { kind: "calibration.v1", unread: true, status: 0 };
  const r = await (typeof opts.fetch === "function" ? opts.fetch : fetch)(
    `${String(auth.gatewayUrl || "").replace(/\/+$/, "")}/v1/calibration/scan`,
    { mode: "cors", cache: "no-store", headers: { Authorization: auth.authorization } },
  );
  if (r.status === 401 || r.status === 403) return { kind: "calibration.v1", unread: true, status: r.status };
  if (r.status === 404) return { kind: "calibration.v1", disabled: true };
  if (!r.ok) {
    const err = new Error(`HTTP ${r.status}`);
    err.status = r.status;
    throw err;
  }
  const body = await r.json();
  return body && typeof body === "object" ? body : { kind: "calibration.v1" };
}
