/**
 * Versions project/bid / Process-prefix helpers (extracted from versions_panel
 * for file-budget). Re-exported from versions_panel.js for stable imports.
 */

import { resolveProjectBidFromPrefix } from "./project_slug.js";
import { isProcessableBidPrefix } from "./bid_prefix.js";
import { bidSlugFromVersionRow } from "./versions_openable.js";
import {
  isFlatLegacyProject,
  markFlatLegacyProject,
  readProjectBidSlugs,
  readVersionsList,
  rememberVersionsList,
} from "./versions_list_session.js";

export const LEGACY_FLAT_BID_SLUG = "_legacy";

/** Spaces key prefix for the Versions project/bid selection. */
export function prefixForSelection(getCurrentPrefix, project, bid) {
  const current = String(getCurrentPrefix?.() || "").replace(/\/+$/, "");
  const root =
    current === "luxon-bids" || current.startsWith("luxon-bids/")
      ? "luxon-bids"
      : "luxon";
  const p = String(project || "").trim();
  const b = String(bid || "").trim();
  if (!p) return current;
  if (!b || b === LEGACY_FLAT_BID_SLUG) return `${root}/${p}`;
  return `${root}/${p}/${b}`;
}

/**
 * @param {string} prefix
 * @returns {{project: string, bid: string} | null}
 */
export function parseBidPrefixForViewer(prefix) {
  const resolved = resolveProjectBidFromPrefix(prefix);
  if (!resolved.project) return null;
  return {
    project: resolved.project,
    bid: resolved.bid || LEGACY_FLAT_BID_SLUG,
  };
}

/**
 * @param {string|undefined|null} preferred
 * @param {string[]} availableSlugs
 * @param {string} [fallback]
 * @returns {string}
 */
export function coerceBidSlugToAvailable(
  preferred,
  availableSlugs,
  fallback = LEGACY_FLAT_BID_SLUG,
) {
  const want = String(preferred || "").trim();
  const list = Array.isArray(availableSlugs)
    ? availableSlugs.map((s) => String(s || "").trim()).filter(Boolean)
    : [];
  if (want && list.includes(want)) return want;
  if (fallback && list.includes(fallback)) return fallback;
  return list[0] || fallback;
}

/**
 * @param {unknown} err
 * @returns {boolean}
 */
export function isEmptyVersionsError(err) {
  const msg = String((err && /** @type {Error} */ (err).message) || err || "");
  if (!/^HTTP 404\b/.test(msg)) return false;
  return /no manifests found|project\/bid not found|no published versions under this project\/bid|lists manifests only under bidSlug/i.test(
    msg,
  );
}

export function isFlatLegacyBidsList(bids) {
  return (
    Array.isArray(bids) &&
    bids.length === 1 &&
    bids[0]?.bidSlug === LEGACY_FLAT_BID_SLUG &&
    bids[0]?.isLegacyFlat === true
  );
}

export function filterFlatLegacyVersionsForBid(versions, bid) {
  const list = Array.isArray(versions) ? versions : [];
  const want = String(bid || "").trim();
  if (!want || want === LEGACY_FLAT_BID_SLUG) return list;
  return list.filter((v) => bidSlugFromVersionRow(v) === want);
}

export function expandFlatLegacyBids(project, bids, wantedBid = "", legacyVersions = null) {
  if (!isFlatLegacyBidsList(bids)) return Array.isArray(bids) ? bids : [];
  const counts = new Map();
  if (Array.isArray(legacyVersions)) {
    for (const row of legacyVersions) {
      const slug = bidSlugFromVersionRow(row);
      if (slug && slug !== LEGACY_FLAT_BID_SLUG) {
        counts.set(slug, (counts.get(slug) || 0) + 1);
      }
    }
  }
  const addSlug = (raw) => {
    const s = String(raw || "").trim();
    if (s && s !== LEGACY_FLAT_BID_SLUG && !counts.has(s)) counts.set(s, 0);
  };
  for (const s of readProjectBidSlugs(project)) addSlug(s);
  addSlug(wantedBid);
  if (!counts.size) return bids;
  const named = [...counts.entries()].map(([bidSlug, versionCount]) => ({
    bidSlug,
    isLegacyFlat: false,
    ...(versionCount > 0 ? { versionCount } : {}),
  }));
  return [...named, ...bids];
}

export async function resolveEffectiveBidsForProject(gatewayGet, project, bids, wantedBid = "") {
  if (!isFlatLegacyBidsList(bids)) return bids;
  markFlatLegacyProject(project);
  let legacyVersions = readVersionsList(project, LEGACY_FLAT_BID_SLUG);
  if (!legacyVersions) {
    try {
      const lb = await gatewayGet(
        `/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(LEGACY_FLAT_BID_SLUG)}/versions`,
      );
      if (Array.isArray(lb?.versions)) {
        legacyVersions = lb.versions;
        rememberVersionsList(project, LEGACY_FLAT_BID_SLUG, legacyVersions);
      }
    } catch {
      /* best-effort */
    }
  }
  return expandFlatLegacyBids(project, bids, wantedBid, legacyVersions);
}

export async function fetchVersionsBodyForBid(gatewayGet, project, bid, remembered, { quiet = false } = {}) {
  if (remembered) {
    // Phase 5: on a flat-legacy project a named bid's rows live inside the
    // `_legacy` umbrella list — a remembered list is only trusted when it
    // provably holds this bid's rows, else the panel re-paints the old bid.
    if (isFlatLegacyProject(project) && bid !== LEGACY_FLAT_BID_SLUG) {
      const scoped = filterFlatLegacyVersionsForBid(remembered, bid);
      if (scoped.length) return { versions: scoped, fromRemembered: true };
    } else {
      return { versions: remembered, fromRemembered: true };
    }
  }
  if (isFlatLegacyProject(project) && bid !== LEGACY_FLAT_BID_SLUG) {
    const cachedLegacy = !quiet ? readVersionsList(project, LEGACY_FLAT_BID_SLUG) : null;
    if (cachedLegacy) {
      return { versions: filterFlatLegacyVersionsForBid(cachedLegacy, bid), fromRemembered: false };
    }
    const lb = await gatewayGet(
      `/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(LEGACY_FLAT_BID_SLUG)}/versions`,
    );
    const raw = Array.isArray(lb?.versions) ? lb.versions : [];
    rememberVersionsList(project, LEGACY_FLAT_BID_SLUG, raw);
    return { versions: filterFlatLegacyVersionsForBid(raw, bid), fromRemembered: false };
  }
  try {
    const body = await gatewayGet(
      `/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(bid)}/versions`,
    );
    const list = Array.isArray(body?.versions) ? body.versions : [];
    rememberVersionsList(project, bid, list);
    return { versions: list, fromRemembered: false };
  } catch (err) {
    const msg = String(err?.message || err || "");
    if (bid !== LEGACY_FLAT_BID_SLUG && /lists manifests only under bidSlug/i.test(msg)) {
      markFlatLegacyProject(project);
      const lb = await gatewayGet(
        `/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(LEGACY_FLAT_BID_SLUG)}/versions`,
      );
      const raw = Array.isArray(lb?.versions) ? lb.versions : [];
      rememberVersionsList(project, LEGACY_FLAT_BID_SLUG, raw);
      return { versions: filterFlatLegacyVersionsForBid(raw, bid), fromRemembered: false };
    }
    throw err;
  }
}

/**
 * @param {string} prefix
 * @returns {boolean}
 */
export function isUnsafeProcessPrefix(prefix, _bid, _runId) {
  return !isProcessableBidPrefix(prefix);
}

/**
 * @param {string|undefined|null} manifestKey
 * @param {string} [fallback]
 * @returns {string}
 */
export function processPrefixFromManifestKey(manifestKey, fallback = "") {
  const k = String(manifestKey || "")
    .trim()
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");
  const fb = String(fallback || "")
    .trim()
    .replace(/\/+$/, "");
  if (!k) return fb;
  if (k.endsWith("_bid_manifest.jsonl")) {
    return k.replace(/\/?_bid_manifest\.jsonl$/, "") || fb;
  }
  const dryrunAt = k.indexOf("/_dryrun/");
  if (dryrunAt > 0) return k.slice(0, dryrunAt);
  const manifestsAt = k.indexOf("/_manifests/");
  if (manifestsAt > 0) return k.slice(0, manifestsAt);
  const pulledAt = k.indexOf("/_sharepoint/");
  if (pulledAt > 0) return k.slice(0, pulledAt);
  const lastSlash = k.lastIndexOf("/");
  if (lastSlash > 0 && k.slice(lastSlash + 1).includes(".")) {
    return k.slice(0, lastSlash);
  }
  return k || fb;
}

/**
 * @param {{ keyPrefix?: string, manifestKey?: string }|null|undefined} row
 * @param {string} [fallback]
 * @returns {string}
 */
export function resolveProcessPrefix(row, fallback = "") {
  const fromApi = String(row?.keyPrefix || "")
    .trim()
    .replace(/^\/+|\/+$/g, "");
  if (fromApi) return processPrefixFromManifestKey(fromApi, fromApi);
  return processPrefixFromManifestKey(row?.manifestKey, fallback);
}
