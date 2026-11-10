/**
 * Honest leftover when a processed .stp is here but part_types cannot mint
 * because OCC / pythonocc-core is missing on the publish droplet.
 *
 * Preview is not a bank. Do not invent types. Do not say "empty bank"
 * as if no file landed.
 */

import { getOpenManifest } from "./open_manifest_bridge.js";
import {
  readOwnerGltfDecomposeReason,
  readOwnerGltfDecomposeStatus,
  readOwnerGltfSkipReason,
} from "./primary_gltf_open.js";

/** Closed stamps that mean Process could not run OCC leaf mint. */
export const OCC_BLOCK_REASONS = Object.freeze(["mint_import_failed"]);
export const OCC_BLOCK_STATUSES = Object.freeze(["decompose_unavailable"]);
export const OCC_BLOCK_SKIPS = Object.freeze(["step_extract_failed"]);

/** Operator sentence — STEP library, board, Chat. Callers `tr()` this. */
export const OCC_DROPLET_LINE =
  "This .stp is here — not an empty bank. Types need OCC (pythonocc-core) on the publish droplet, then Re-Process. Canvas preview is not part types.";

/** Short reason on the decompose receipt. Callers `tr()` this. */
export const OCC_DROPLET_REASON =
  "OCC / pythonocc-core missing on the publish droplet — leaf mint cannot run";

/**
 * @param {{
 *   decomposeReason?: string,
 *   decomposeStatus?: string,
 *   skipReason?: string,
 *   reason?: string,
 *   status?: string,
 * }} [input]
 * @returns {boolean}
 */
export function isOwnerStepOccBlocked(input = {}) {
  const reason = String(input.decomposeReason || input.reason || "").trim();
  const status = String(input.decomposeStatus || input.status || "").trim();
  const skip = String(input.skipReason || "").trim();
  return (
    OCC_BLOCK_REASONS.includes(reason) ||
    OCC_BLOCK_STATUSES.includes(status) ||
    OCC_BLOCK_SKIPS.includes(skip)
  );
}

/**
 * @param {unknown} manifest
 * @returns {boolean}
 */
export function isOwnerStepOccBlockedFromManifest(manifest) {
  return isOwnerStepOccBlocked({
    decomposeStatus: readOwnerGltfDecomposeStatus(manifest),
    decomposeReason: readOwnerGltfDecomposeReason(manifest),
    skipReason: readOwnerGltfSkipReason(manifest),
  });
}

/**
 * Prefer an explicit opt-in; else the live Open snapshot.
 * @param {{ occBlocked?: boolean }} [opts]
 * @returns {boolean}
 */
export function occBlockedFromOpenManifest(opts = {}) {
  if (opts && opts.occBlocked != null) return Boolean(opts.occBlocked);
  try {
    return isOwnerStepOccBlockedFromManifest(getOpenManifest());
  } catch {
    return false;
  }
}
