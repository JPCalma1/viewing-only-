/**
 * Gateway client for RUNTIME_FIRST R1 dry-run Process.
 * POST starts a sandbox run; GET lists the last five. Never writes live.
 */

export const LUXOS_DRYRUN_PREFIX = "luxon/mdcc/luxos";

/** The gateway waits up to 120 s for the runner inside this POST; the viewer must outwait it. */
export const DRYRUN_POST_DEADLINE_MS = 130_000;

async function _gw(path, init = {}, opts = {}) {
  // On the call, so the entry graph does not take the gateway client.
  const { gatewayFetch } = await import("./gateway/client.js");
  try {
    return await gatewayFetch(path, init, opts);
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

/** POST /v1/runtime/dryrun — operator; sandbox only. */
export async function postDryRun(keyPrefix, trigger = "requested") {
  const prefix = String(keyPrefix || "").trim().replace(/\/+$/, "");
  if (!prefix) {
    const err = new Error("Bid prefix is required.");
    err.status = 400;
    throw err;
  }
  return _json(
    await _gw(
      "/v1/runtime/dryrun",
      {
        method: "POST",
        body: JSON.stringify({ key_prefix: prefix, trigger: trigger || "requested" }),
      },
      { deadlineMs: DRYRUN_POST_DEADLINE_MS },
    ),
  );
}

/** GET /v1/runtime/dryrun/{prefix} — last five summaries. */
export async function listDryRuns(keyPrefix) {
  const prefix = String(keyPrefix || "").trim().replace(/\/+$/, "");
  if (!prefix) return { ok: false, runs: [], count: 0 };
  return _json(await _gw(`/v1/runtime/dryrun/${encodeURI(prefix)}`));
}
