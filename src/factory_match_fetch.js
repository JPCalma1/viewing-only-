/**
 * POST /v1/vendors/factory-match — advisory ranks plus leftover honesty.
 * Drawer-lazy. Never grows the entry-graph vendor catalog client.
 */

import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";

export async function factoryMatch(requirement) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) throw new Error("Gateway not configured.");
  const url = auth.gatewayUrl.replace(/\/+$/, "") + "/v1/vendors/factory-match";
  const r = await fetchWithDeadline(url, {
    method: "POST",
    mode: "cors",
    cache: "no-store",
    body: JSON.stringify(requirement),
    headers: {
      Authorization: auth.authorization,
      "Content-Type": "application/json",
    },
  });
  if (r.status === 404) return { matches: [], disabled: true, unproven: false, line: "" };
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  const body = await r.json();
  return {
    matches: Array.isArray(body?.matches) ? body.matches : [],
    disabled: false,
    unproven: Boolean(body?.unproven),
    line: String(body?.line || ""),
  };
}
