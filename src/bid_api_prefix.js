/** Bid APIs own the project record; review assets keep their run directory. */
import { resolveActiveBidPrefix } from "./active_bid_prefix.js";
import { isProcessableBidPrefix } from "./bid_prefix.js";
import { pinnedReviewContext } from "./review_preview_face.js";

export { ownerPrefix, projectSlugFromPrefix, urlBidPrefix } from "./bid_prefix.js";

export function pinnedBidApiPrefix(href) {
  const pinned = String(pinnedReviewContext(href)?.prefix || "").replace(/\/+$/, "");
  return isProcessableBidPrefix(pinned) && !pinned.split("/").includes("_legacy") ? pinned : "";
}

export function owningBidApiPrefix(prefix, href = typeof location !== "undefined" ? location.href : "") {
  const loaded = String(prefix || "").trim().replace(/\/+$/, "");
  const pinned = pinnedBidApiPrefix(href);
  const run = String(pinnedReviewContext(href)?.run || "");
  return pinned && run && !run.includes("/") && loaded === `${pinned}/_dryrun/${run}` ? pinned : loaded;
}

export function resolveBidApiPrefix(getActivePrefix, readContext, href) {
  return owningBidApiPrefix(resolveActiveBidPrefix(getActivePrefix, readContext), href);
}
