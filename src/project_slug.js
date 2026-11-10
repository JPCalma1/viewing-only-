/**
 * Resolve project / bid slugs from a Spaces key_prefix.
 *
 * Prod (LUXON_BIDS_FLAT_PROJECT_SLUG=mdcc) stores legacy runs as
 * ``luxon/{runId}/…``. ONM/RCD packages and ACL grants live under ``mdcc``,
 * not the run id — panels that take ``parts[1]`` as the project slug split-brain.
 */

import { DEFAULT_BIDS_ROOT, DEFAULT_FLAT_PROJECT } from "./bid_prefix.js";

const LEGACY_FLAT_BID = "_legacy";
const RUN_ID_PREFIX = "luxon-";

/**
 * @param {string} seg
 * @returns {boolean}
 */
export function looksLikeRunId(seg) {
  const s = String(seg || "").trim();
  return s.startsWith(RUN_ID_PREFIX) && s.length > RUN_ID_PREFIX.length;
}

/**
 * Strip bids roots (``luxon/`` or legacy ``luxon-bids/``) and return tail segments.
 * @param {string} prefix
 * @param {{ root?: string }} [opts]
 * @returns {string[]}
 */
export function prefixTailSegments(prefix, opts = {}) {
  const root =
    String(opts.root || DEFAULT_BIDS_ROOT).replace(/^\/+|\/+$/g, "") || DEFAULT_BIDS_ROOT;
  let trimmed = String(prefix || "")
    .trim()
    .replace(/^\/+|\/+$/g, "");
  if (!trimmed) return [];
  if (trimmed.startsWith("luxon-bids/")) {
    trimmed = trimmed.slice("luxon-bids/".length);
  } else if (trimmed === "luxon-bids") {
    return [];
  } else if (trimmed.startsWith(`${root}/`)) {
    trimmed = trimmed.slice(root.length + 1);
  } else if (trimmed === root) {
    return [];
  } else if (trimmed.startsWith("luxon/")) {
    trimmed = trimmed.slice("luxon/".length);
  } else if (trimmed === "luxon") {
    return [];
  }
  const dryAt = trimmed.indexOf("/_dryrun/");
  if (dryAt > 0) trimmed = trimmed.slice(0, dryAt);
  return trimmed.split("/").filter(Boolean);
}

/**
 * @param {string} prefix
 * @param {{ root?: string, flatProject?: string }} [opts]
 * @returns {{ project: string, bid: string }}
 */
export function resolveProjectBidFromPrefix(prefix, opts = {}) {
  const flatProject =
    String(opts.flatProject || DEFAULT_FLAT_PROJECT).replace(/^\/+|\/+$/g, "") ||
    DEFAULT_FLAT_PROJECT;
  const parts = prefixTailSegments(prefix, opts);
  if (!parts.length) return { project: "", bid: "" };

  // Flat synthesis (prod LUXON_BIDS_FLAT_PROJECT_SLUG=mdcc): a single segment
  // under the bids root is a run-id (run-a, luxon-…Z, …), not a project slug.
  // Matches Live Bid upload normalisation in bid_prefix.js.
  if (parts.length === 1) {
    const only = parts[0];
    if (only === flatProject) return { project: flatProject, bid: "" };
    return { project: flatProject, bid: LEGACY_FLAT_BID };
  }

  // Nested under flat project: luxon/mdcc/{bid}/…
  if (parts[0] === flatProject) {
    return { project: flatProject, bid: parts[1] || LEGACY_FLAT_BID };
  }

  // Run-id first segment (defensive): luxon/{runId}/…
  if (looksLikeRunId(parts[0])) {
    return { project: flatProject, bid: LEGACY_FLAT_BID };
  }

  return { project: parts[0], bid: parts[1] || "" };
}

/**
 * @param {string} prefix
 * @param {{ root?: string, flatProject?: string }} [opts]
 * @returns {string}
 */
export function resolveProjectSlugFromPrefix(prefix, opts = {}) {
  return resolveProjectBidFromPrefix(prefix, opts).project;
}

/**
 * @param {string} prefix
 * @param {{ root?: string, flatProject?: string }} [opts]
 * @returns {string}
 */
export function resolveBidSlugFromPrefix(prefix, opts = {}) {
  return resolveProjectBidFromPrefix(prefix, opts).bid;
}
