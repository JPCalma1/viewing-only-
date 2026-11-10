/** Decision Space and Withdraw bids for a pinned unapproved review. Not a geometry Open.
 * Bid-owned calls use the owning bid (ownerPrefix); review reads keep the run (read scope). */
import { resolveOpenSnapshotPrefix } from "./active_bid_prefix.js";
import { owningBidApiPrefix, ownerPrefix, pinnedBidApiPrefix, resolveBidApiPrefix } from "./bid_api_prefix.js";

/** Opened snapshot wins over a URL pin; leftover context is not an Open. */
export function decisionSpacePrefix(getActivePrefix, href = typeof location !== "undefined" ? location.href : "") {
  return ownerPrefix(owningBidApiPrefix(resolveOpenSnapshotPrefix(getActivePrefix), href) || pinnedBidApiPrefix(href));
}

/** Opened snapshot, then the pinned review, then the active bid context. */
export function packBidPrefix(getActivePrefix, href = typeof location !== "undefined" ? location.href : "") {
  return decisionSpacePrefix(getActivePrefix, href) || ownerPrefix(resolveBidApiPrefix(getActivePrefix, undefined, href));
}
