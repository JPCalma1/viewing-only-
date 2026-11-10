/**
 * Decide asks the gateway to read the live snapshot before it lists rows.
 * A moved acceptance comes back stale. The accepted value stays.
 * Viewer role, feature off, or a gateway miss leaves the list as it was.
 */

export async function sweepRevisionStale(gatewayFetch, prefix) {
  const bid = String(prefix || "").trim();
  if (!bid || typeof gatewayFetch !== "function") return { swept: false, marked: 0 };
  let r;
  try {
    r = await gatewayFetch("/v1/decision-space/revision-stale/sweep", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key_prefix: bid }),
    });
  } catch {
    return { swept: false, marked: 0 };
  }
  if (!r || !r.ok) return { swept: false, marked: 0, status: r ? r.status : 0 };
  const body = await r.json().catch(() => ({}));
  const pending = Array.isArray(body?.pending) ? body.pending : [];
  return {
    swept: true,
    marked: Array.isArray(body?.marked) ? body.marked.length : 0,
    pending,
  };
}

export default { sweepRevisionStale };
