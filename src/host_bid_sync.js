/**
 * Boot re-sync guard for `_syncHostCurrentBid` (viewer_main_boq.js).
 *
 * main() syncs the host's bid twice during boot: once early, and again after
 * `await resolveXktAndManifest()`. A bid opened on the bus inside that await
 * (My Projects, the upload CTA, a deep-linked panel) used to be erased by the
 * second sync's empty `bid:context_changed` — every prefix-scoped panel then
 * refetched with no bid, and the bid-scoped read guard dropped the answer
 * that was already in flight (field-walk-return-write flaked on exactly this).
 *
 * The host speaks only for a bid it holds. With no manifest, no prefix of its
 * own, and no bid it published before, it has no news about a bid someone
 * else opened — so the sync leaves that bid alone.
 */

import { preserveOpenStamps, prefixFromBidContext } from "./open_stamps.js";

const _mirroredBuses = new WeakSet();

/**
 * @param {{
 *   hostPrefix?: string,
 *   manifestUrl?: string,
 *   lastHostPrefix?: string,
 *   openContext?: object | null,
 * }} state
 * @returns {boolean} true when the host sync must not publish or touch state.
 */
export function hostSyncHasNoNews({ hostPrefix, manifestUrl, lastHostPrefix, openContext } = {}) {
  if (String(hostPrefix || "").trim()) return false;
  if (String(manifestUrl || "").trim()) return false;
  // The host held a bid and now holds none: clearing it IS news.
  if (String(lastHostPrefix || "").trim()) return false;
  return Boolean(prefixFromBidContext(openContext));
}

export function applyBidContextToHost(cb, payload) {
  if (!cb || typeof cb !== "object" || !payload || typeof payload !== "object") return;
  const m = preserveOpenStamps(cb, payload) || payload;
  const p = String(m.prefix || m.keyPrefix || m.key_prefix || m.spacesKeyPrefix || "").trim().replace(/\/+$/, "");
  cb.project = String(m.project ?? "").trim();
  cb.bid = String(m.bid ?? "").trim();
  cb.prefix = cb.keyPrefix = cb.key_prefix = cb.spacesKeyPrefix = p;
  cb.version = cb.versionLabel = cb.computeRunId = String(m.computeRunId || m.version || "").trim();
  cb.manifestUrl = String(m.manifestUrl || "").trim();
}

export function ensureHostBidBusMirror(state, bus) {
  if (!bus || typeof bus.subscribe !== "function" || _mirroredBuses.has(bus)) return;
  _mirroredBuses.add(bus);
  bus.subscribe("bid:context_changed", (p) => applyBidContextToHost(state?._shell?.host?.currentBid, p));
}
