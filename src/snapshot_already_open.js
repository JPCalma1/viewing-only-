/**
 * An opened bid, a visited STEP library, or a loaded snapshot.
 * Separate from opened_loop_guard.js so the startup script does not carry the loop filter.
 */

import { snapshotIsOpen } from "./state/open_snapshot.js";
import { readStepLibraryVisited } from "./day_one_parts_evidence.js";
import { getOpenManifest } from "./open_manifest_bridge.js";
import { bidContext } from "./state/stores.js";

export function snapshotAlreadyOpen(ctx) {
  const current = ctx === undefined ? bidContext.get?.() : ctx;
  if (snapshotIsOpen(current)) return true;
  if (readStepLibraryVisited(current)) return true;
  const manifest = getOpenManifest();
  return Boolean(manifest && typeof manifest === "object");
}
