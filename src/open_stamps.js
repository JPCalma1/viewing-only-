/**
 * Open-session stamps — Versions → Open leaves version / manifestUrl /
 * computeRunId on bidContext. Soft activate (My Projects) and other
 * same-prefix `bid:context_changed` payloads must not wipe them, or
 * yellow GPS bounces to "Open a bid" while the canvas is still live.
 *
 * Leaf: no stores import (stores.js consumes this).
 */

import { normalizeBidPrefix } from "./bid_prefix.js";

/** Open stamps — Versions → Open. Soft project activate must not wipe these. */
export const OPEN_STAMPS = Object.freeze(["version", "manifestUrl", "computeRunId"]);

/**
 * @param {object|null|undefined} ctx
 * @returns {string}
 */
export function prefixFromBidContext(ctx) {
  if (!ctx || typeof ctx !== "object") return "";
  const direct = String(
    ctx.prefix || ctx.keyPrefix || ctx.key_prefix || ctx.spacesKeyPrefix || "",
  )
    .trim()
    .replace(/\/+$/, "");
  if (direct) return direct;
  const manifestUrl = String(ctx.manifestUrl || "").trim();
  const fromManifest = manifestUrl ? _prefixFromManifestUrl(manifestUrl) : "";
  const project = String(ctx.project || "").trim();
  const bid = String(ctx.bid || "").trim();
  if (project && bid) {
    const paired = normalizeBidPrefix(`${project}/${bid}`, { flatProject: project }).replace(
      /\/+$/,
      "",
    );
    if (bid === "_legacy" && _flatLegacyPrefix(fromManifest, project)) return fromManifest;
    return paired;
  }
  if (fromManifest) return fromManifest;
  return "";
}

/**
 * On a `bid:"_legacy"` payload, a real manifest prefix always beats the
 * `luxon/<project>` umbrella the soft activate produces: `luxon/mdcc/_legacy`,
 * `luxon/mdcc/<bid>`, and flat runs (`luxon/<runId>`) all name concrete
 * storage. Only the bare project roots are refused (nothing to open there).
 */
function _flatLegacyPrefix(prefix, project) {
  const p = String(prefix || "").trim().replace(/\/+$/, "");
  if (!p) return false;
  const proj = String(project || "").trim();
  return p !== `luxon/${proj}` && p !== `luxon-bids/${proj}`;
}

export function prefixFromManifestUrl(rawUrl) {
  let path = String(rawUrl || "").trim();
  try {
    path = new URL(path, "http://localhost").pathname;
  } catch {
    /* keep raw string */
  }
  path = path.replace(/^\/+/, "");
  let cut = path.indexOf("/_manifests/");
  if (cut <= 0) {
    const manifestJson = path.indexOf("/manifest.json");
    if (manifestJson > 0) cut = manifestJson;
  }
  if (cut <= 0) return "";
  let prefix = path.slice(0, cut);
  const bidsAt = prefix.indexOf("luxon-bids/");
  const rootAt = bidsAt >= 0 ? bidsAt : prefix.indexOf("luxon/");
  if (rootAt > 0) prefix = prefix.slice(rootAt);
  return _bidOwnerPrefix(prefix);
}

const _prefixFromManifestUrl = prefixFromManifestUrl;

function _bidOwnerPrefix(prefix) {
  const s = String(prefix || "").trim().replace(/\/+$/, "");
  const cut = s.indexOf("/_dryrun/");
  return cut > 0 ? s.slice(0, cut) : s;
}

function _canonicalBidOwnerPrefix(prefix) {
  return _bidOwnerPrefix(prefix).replace(/^luxon-bids\//i, "luxon/");
}

function _isSoftLegacyProjectActivate(prev, next) {
  if (!prev || !next || typeof prev !== "object" || typeof next !== "object") return false;
  if (bidIsOpened(next)) return false;
  const nextBid = String(next.bid || "").trim();
  if (nextBid && nextBid !== "_legacy") return false;
  const nextPfx = _bidOwnerPrefix(String(next.prefix || next.keyPrefix || next.spacesKeyPrefix || "").trim());
  const nextParts = nextPfx.split("/").filter(Boolean);
  if (nextParts.length >= 3 && nextParts[2] !== "_legacy") return false;
  const p1 = String(prev.project || "").trim();
  const p2 = String(next.project || "").trim();
  const b1 = String(prev.bid || "").trim();
  return Boolean(p1 && p2 && p1 === p2 && ((b1 && b1 !== "_legacy") || bidIsOpened(prev)));
}

/**
 * True when prev and next name the same bid (prefix, or project+bid).
 * @param {object|null|undefined} prev
 * @param {object|null|undefined} next
 * @returns {boolean}
 */
export function sameBidIdentity(prev, next) {
  if (!prev || !next || typeof prev !== "object" || typeof next !== "object") return false;
  if (_isSoftLegacyProjectActivate(prev, next)) return true;
  const a = _canonicalBidOwnerPrefix(prefixFromBidContext(prev));
  const b = _canonicalBidOwnerPrefix(prefixFromBidContext(next));
  if (a && b) return a === b;
  const p1 = String(prev.project || "").trim();
  const p2 = String(next.project || "").trim();
  const b1 = String(prev.bid || "").trim();
  const b2 = String(next.bid || "").trim();
  return Boolean(p1 && p2 && b1 && b2 && p1 === p2 && b1 === b2);
}

/**
 * When the new payload is the same bid but omits Open stamps, keep the prior
 * stamps so yellow GPS does not bounce to "Open a bid" on a live snapshot.
 * Explicit non-empty stamps on `next` always win.
 * @param {object|null|undefined} prev
 * @param {object|null|undefined} next
 * @returns {object|null|undefined}
 */
export function preserveOpenStamps(prev, next) {
  if (!next || typeof next !== "object") return next;
  if (!sameBidIdentity(prev, next)) return next;
  const out = { ...next };
  if (_isSoftLegacyProjectActivate(prev, next)) {
    out.bid = prev.bid;
    const prevPfx = prefixFromBidContext(prev);
    if (prevPfx) {
      out.prefix = prevPfx;
      out.keyPrefix = prevPfx;
      out.spacesKeyPrefix = prevPfx;
    }
  }
  for (const k of OPEN_STAMPS) {
    if (!String(out[k] || "").trim() && String(prev?.[k] || "").trim()) {
      out[k] = prev[k];
    }
  }
  return out;
}

/**
 * True when Versions → Open has loaded a published snapshot into the session.
 * Selecting project/bid alone is not enough. Stamp presence — same three
 * keys `preserveOpenStamps` keeps. Import this leaf; do not duplicate.
 * @param {object|null|undefined} bidContext
 * @returns {boolean}
 */
/** Same-bid merge. Explicit stamps on `next` win; a different bid is not merged. */
export function mergeOpenStampsOnSameBid(prev, next) {
  return preserveOpenStamps(prev, next);
}

export function bidIsOpened(bidContext) {
  if (!bidContext || typeof bidContext !== "object") return false;
  return Boolean(
    String(bidContext.manifestUrl || "").trim() ||
      String(bidContext.version || "").trim() ||
      String(bidContext.computeRunId || "").trim(),
  );
}
