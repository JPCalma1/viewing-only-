/** GET /v1/costing/fleet — read-only advisory book. Global: not stamped to a bid. */
export async function fetchCostingFleet() {
  // On the call, so the entry graph does not take the gateway client.
  const { gatewayFetch } = await import("./gateway/client.js");
  let r;
  try {
    r = await gatewayFetch("/v1/costing/fleet");
  } catch (err) {
    if (err && err.code === "no_gateway") {
      const wrapped = new Error("Gateway not configured.");
      wrapped.status = 0;
      throw wrapped;
    }
    throw err;
  }
  const err = new Error(`HTTP ${r.status}`);
  err.status = r.status;
  if (r.status === 401 || r.status === 403) throw err;
  if (!r.ok) throw err;
  const body = await r.json();
  return body && typeof body === "object" ? body : {};
}
