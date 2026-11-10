/**
 * Honest copy while owner STEP leaf mint is still running in the background.
 * Publish stamps viewer.ownerGltf.decomposeStatus === "mint_pending"
 * (decomposeReason "async_scheduled") until the worker patches the same
 * manifest to leaves_minted or assembly_only.
 */

import { tr } from "./i18n.js";
import { readOwnerGltfDecomposeStatus } from "./primary_gltf_open.js";

/** Short waiting-chip / GPS label. */
export const MINT_PENDING_CHIP_LABEL = tr("Minting parts (background)…");

/**
 * @param {unknown} manifest
 * @returns {boolean}
 */
export function isOwnerGltfMintPending(manifest) {
  return readOwnerGltfDecomposeStatus(manifest) === "mint_pending";
}

/** Canonical operator sentence — one line, every surface. */
export function mintPendingLine() {
  return tr("Parts are being minted in the background — timing depends on file size. Refresh to check.");
}

/** Primary pathway label: stay here and re-read the open snapshot. */
export function mintPendingRefreshLabel() {
  return tr("Check again →");
}

/** Problem-board How — wait/refresh, never deposit or Re-Process. */
export function mintPendingClearHow() {
  return tr("How: Wait and refresh — parts are being minted in the background. They appear automatically.");
}
