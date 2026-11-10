/** GET /v1/vendors/me — bound profile probe; lazy so the entry stays lean. */
import { currentAuthEpoch } from "./credential_session.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { _vendorMeProbeCached, _setVendorMeProbeCache } from "./vendor_catalog_client.js";

async function _fetch(path, init = {}) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) throw new Error("Gateway not configured.");
  const url = auth.gatewayUrl.replace(/\/+$/, "") + path;
  return fetchWithDeadline(url, {
    mode: "cors",
    cache: "no-store",
    ...init,
    headers: {
      Authorization: auth.authorization,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers || {}),
    },
  });
}

/*
 * Phase 7: opening a bid is a full page navigation (openSnapshotUrl), so the
 * module-memory answer alone re-sent this probe on every bid open. The 404
 * answer is held for the tab under the auth epoch; a sign-out re-probes.
 * Lives here (lazy) so the entry chunk does not carry it.
 */
const HELD_KEY = "luxon.vendorMe.probe.v1";

/** This tab's held 404 answer ("no_binding" | "disabled"), or "" — primes the page cache. */
export function heldVendorMeProbe() {
  try {
    const row = JSON.parse(sessionStorage.getItem(HELD_KEY) || "null");
    const held = row && row.epoch === currentAuthEpoch() ? String(row.result || "") : "";
    if (held) _setVendorMeProbeCache(held);
    return held;
  } catch {
    return "";
  }
}

/** Remember the answer for this page and this tab; "" forgets it (a bind landed). */
export function holdVendorMeProbe(result) {
  _setVendorMeProbeCache(result);
  try {
    sessionStorage.setItem(
      HELD_KEY,
      JSON.stringify({ epoch: currentAuthEpoch(), result: String(result || "") }),
    );
  } catch {
    /* private mode — this page still holds the answer */
  }
}

/** Probe once per tab session; null when unbound / disabled. */
export async function _probeVendorMe() {
  if (_vendorMeProbeCached() || heldVendorMeProbe()) return null;
  const r = await _fetch("/v1/vendors/me");
  if (r.status === 404) {
    const detail = await r.text().catch(() => "");
    holdVendorMeProbe(/self-registration disabled/i.test(detail) ? "disabled" : "no_binding");
    return null;
  }
  if (!r.ok) return null;
  return r.json();
}
