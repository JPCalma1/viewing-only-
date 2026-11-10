/**
 * Pin the unapproved review that was opened. A late row from another bid
 * does not replace that manifest, prefix, or run.
 */

import { processPrefixFromManifestKey } from "./versions_bid_helpers.js";
import { isReviewPreviewRow } from "./versions_openable.js";

/**
 * @param {string} navUrl
 * @param {{ keyPrefix?: string, manifestKey?: string, key?: string, runId?: string, sourceRevision?: string }|null|undefined} row
 */
export function reviewNavUrl(navUrl, row) {
  const url = new URL(navUrl, "https://www.mdcc.online");
  const rawPrefix = String(row?.keyPrefix || "").trim().replace(/^\/+|\/+$/g, "");
  const prefix = rawPrefix
    ? processPrefixFromManifestKey(rawPrefix, rawPrefix)
    : processPrefixFromManifestKey(row?.manifestKey || row?.key || "", "");
  url.searchParams.set("review", "unapproved");
  url.searchParams.set("prefix", prefix);
  url.searchParams.set("run", String(row?.runId || ""));
  const source = String(row?.sourceRevision || "");
  if (source) url.searchParams.set("source", source);
  return url.toString();
}

export function versionNavUrl(navUrl, versions, manifestKey, row = null) {
  const key = String(manifestKey || "");
  const matched =
    row ||
    (Array.isArray(versions)
      ? versions.find((v) => String(v?.manifestKey || v?.key || "") === key)
      : null);
  return isReviewPreviewRow(matched) ? reviewNavUrl(navUrl, matched) : navUrl;
}

/**
 * @param {string|undefined|null} href
 */
export function pinnedReviewContext(href) {
  let url;
  try {
    url = new URL(String(href || ""), "https://www.mdcc.online");
  } catch {
    return null;
  }
  if (url.searchParams.get("review") !== "unapproved") return null;
  return {
    manifest: url.searchParams.get("manifest") || "",
    prefix: String(url.searchParams.get("prefix") || "").trim().replace(/^\/+|\/+$/g, ""),
    run: url.searchParams.get("run") || "",
    source: url.searchParams.get("source") || "",
  };
}

export function reviewContextMatches(pinned, next) {
  if (!pinned || !next) return false;
  return (
    pinned.manifest === next.manifest &&
    pinned.prefix === next.prefix &&
    pinned.run === next.run
  );
}

export function heldReviewContext(pinned, incoming) {
  if (!pinned) return null;
  if (incoming && reviewContextMatches(pinned, incoming)) return incoming;
  return pinned;
}
