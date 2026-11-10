/**
 * Files-list URL for Package check and the Files panel.
 * Flat MDCC asks as project ``mdcc`` / bid ``_legacy``. A known bid prefix
 * scopes that request so one version row does not list every other bid.
 */

import { prefixTailSegments } from "./project_slug.js";

const LEGACY_FLAT_BID = "_legacy";

/**
 * Owning bid prefix to send as ``?prefix=`` when the route bid is ``_legacy``.
 * Empty for a concrete bid route, a project-only prefix, or no prefix.
 * @param {string} prefix
 * @param {string} bid
 * @returns {string}
 */
export function legacyFilesQueryPrefix(prefix, bid) {
  if (String(bid || "").trim() !== LEGACY_FLAT_BID) return "";
  const raw = String(prefix || "")
    .trim()
    .replace(/^\/+|\/+$/g, "");
  if (!raw) return "";
  const dry = raw.indexOf("/_dryrun/");
  const owner = dry > 0 ? raw.slice(0, dry) : raw;
  const tail = prefixTailSegments(owner);
  if (tail.length < 2 || tail[1] === LEGACY_FLAT_BID) return "";
  return owner;
}

/**
 * @param {string} project
 * @param {string} bid
 * @param {string} [prefix]
 * @returns {string}
 */
export function filesListPath(project, bid, prefix = "") {
  const base = `/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(bid)}/files`;
  const scoped = legacyFilesQueryPrefix(prefix, bid);
  if (!scoped) return base;
  return `${base}?prefix=${encodeURIComponent(scoped)}`;
}
