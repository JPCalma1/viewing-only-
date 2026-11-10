/**
 * Resolve the Spaces key_prefix for the bid that is actually loaded.
 *
 * Panels historically trusted only `manifest.viewer.spacesKeyPrefix`. When a
 * published bid is active in host/bidContext but the manifest field is empty
 * or stale, that produced a false "Open a published bid" empty state.
 */

import {
  prefixFromBidContext,
  sameBidIdentity,
  preserveOpenStamps,
  bidIsOpened,
} from "./open_stamps.js";
import { selectBidPrefix } from "./state/prefix_selector.js";

export { prefixFromBidContext, sameBidIdentity, preserveOpenStamps, bidIsOpened, selectBidPrefix };

/**
 * @param {(() => string)|string|null|undefined} getActivePrefix
 * @param {() => object|null|undefined} [readContext]
 * @returns {string}
 */
export function resolveActiveBidPrefix(getActivePrefix, readContext) {
  return selectBidPrefix({ getter: getActivePrefix, ctx: typeof readContext === "function" ? readContext : undefined });
}

/**
 * Decision Space prefix = Open snapshot only.
 * Getter (manifest / host) is the Opened bid. Bid-context fallback
 * requires Open stamps — never a leftover last-bid localStorage pick.
 */
export function resolveOpenSnapshotPrefix(getActivePrefix, readContext) {
  return selectBidPrefix({ getter: getActivePrefix, ctx: typeof readContext === "function" ? readContext : undefined, need: "open" });
}
