/**
 * Check again after mint_pending: re-read the live Open snapshot + part_types.
 * The deposit / geometry "Check again" used to re-paint the same in-memory
 * Open. Async leaf mint patches the snapshot and part_index after Process
 * already announced — refresh must fetch. Never invents types.
 */

import { bidIsOpened, prefixFromBidContext } from "./active_bid_prefix.js";
import { hydratePartsBankFromPrefix } from "./loop_context_client.js";
import { setOpenManifest } from "./open_manifest_bridge.js";
import { bidContext, partsBankPartTypes } from "./state/stores.js";

/**
 * @param {{
 *   readContext?: () => object|null,
 *   fetchFn?: typeof fetch,
 *   gatewayFetch?: Function,
 *   hydrate?: typeof hydratePartsBankFromPrefix,
 *   setManifest?: typeof setOpenManifest,
 * }} [opts]
 * @returns {Promise<{
 *   ok: boolean,
 *   hydrated: boolean,
 *   manifest: object|null,
 *   partTypes: number|null,
 * }>}
 */
export async function refreshOpenSnapshotForMint(opts = {}) {
  const readContext = opts.readContext || (() => bidContext.get?.() || null);
  const setManifest = opts.setManifest || setOpenManifest;
  const hydrate = opts.hydrate || hydratePartsBankFromPrefix;
  const fetchFn =
    opts.fetchFn || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
  const ctx = readContext();
  if (!bidIsOpened(ctx)) {
    return {
      ok: false,
      hydrated: false,
      manifest: null,
      partTypes: partsBankPartTypes.get?.() ?? null,
    };
  }
  const url = String(ctx.manifestUrl || "").trim();
  let manifest = null;
  if (url && typeof fetchFn === "function") {
    try {
      const r = await fetchFn(url, { cache: "no-store", mode: "cors" });
      if (r && r.ok && typeof r.json === "function") {
        const body = await r.json();
        if (body && typeof body === "object" && !Array.isArray(body)) {
          manifest = body;
          setManifest(body);
        }
      }
    } catch {
      /* keep the known Open snapshot */
    }
  }
  const prefix = prefixFromBidContext(ctx);
  let partTypes = partsBankPartTypes.get?.() ?? null;
  if (prefix) {
    partTypes = await hydrate(prefix, opts.gatewayFetch, readContext);
  }
  return { ok: true, hydrated: Boolean(prefix), manifest, partTypes };
}
