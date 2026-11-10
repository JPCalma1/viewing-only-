/** Tech Console gateway client — admin-gated reads + the one governed write. */

async function _gw(path, init = {}) {
  // On the call, so the entry graph does not take the gateway client.
  const { gatewayFetch } = await import("./gateway/client.js");
  try {
    return await gatewayFetch(path, init);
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
      /* keep the status message */
    }
    throw err;
  }
  const body = await r.json();
  return body && typeof body === "object" ? body : {};
}

/** GET /v1/admin/console/health — ops-flag glance (admin only). */
export async function fetchConsoleHealth() {
  return _json(await _gw("/v1/admin/console/health"));
}

/** GET /v1/admin/console/acl — resolved ACL doc + sha + writability. */
export async function fetchConsoleAcl() {
  return _json(await _gw("/v1/admin/console/acl"));
}

/** PUT /v1/admin/console/acl — replace the Spaces ACL doc (sha-guarded). */
export async function putConsoleAcl(doc, expectedSha256) {
  return _json(
    await _gw("/v1/admin/console/acl", {
      method: "PUT",
      body: JSON.stringify({ doc, expected_sha256: expectedSha256 || "" }),
    }),
  );
}
