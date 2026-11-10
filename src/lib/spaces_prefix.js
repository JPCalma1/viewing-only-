/**
 * Pure parser for Luxon Spaces key prefixes of the form:
 *   "luxon/<project>/<bid>/..."
 *   "luxon-bids/<project>/<bid>/..." (legacy alias)
 *   or bare "<project>/<bid>/..."
 *
 * Flat MDCC (prod): ``luxon/{runId}/…`` resolves project to ``mdcc`` and bid
 * to ``_legacy`` so ACL / ONM / RCD match gateway synthesis.
 */

import {
  resolveProjectBidFromPrefix,
} from "../project_slug.js";

/**
 * @param {string} rawPrefix
 * @returns {{ prefix: string, project: string, bid: string }}
 */
export function parseSpacesPrefix(rawPrefix) {
  let prefix = String(rawPrefix || "")
    .replace(/\/+$/, "")
    .trim();
  const dryAt = prefix.indexOf("/_dryrun/");
  if (dryAt > 0) prefix = prefix.slice(0, dryAt);

  if (!prefix) {
    return { prefix: "", project: "", bid: "" };
  }

  const parts = prefix.split("/").filter(Boolean);
  const hasKnownRoot = parts[0] === "luxon-bids" || parts[0] === "luxon";

  if (hasKnownRoot) {
    const { project, bid } = resolveProjectBidFromPrefix(prefix);
    return { prefix, project, bid };
  }

  if (parts.length >= 2) {
    return {
      prefix,
      project: String(parts[0] || ""),
      bid: String(parts[1] || ""),
    };
  }

  return { prefix, project: parts[0] || "", bid: "" };
}

export default { parseSpacesPrefix };
