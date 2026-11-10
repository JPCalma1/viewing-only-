/**
 * A finishing upload or Process arm must not retarget the bid on screen.
 * The request keeps the prefix captured when it started.
 */

import { isProcessableBidPrefix, validateBidPrefix } from "./bid_prefix.js";
import { parseBidPrefixForViewer } from "./versions_bid_helpers.js";

function canonicalize(raw) {
  const s = String(raw || "").trim().replace(/\/+$/, "");
  if (!s) return "";
  try {
    const named = validateBidPrefix(s);
    if (isProcessableBidPrefix(named)) return String(named).replace(/\/+$/, "");
  } catch {
    /* partial name — compare the text as typed */
  }
  return s;
}

/** Same project and bid, including luxon vs luxon-bids. */
export function sameViewerBid(a, b) {
  const left = canonicalize(a);
  const right = canonicalize(b);
  if (!left || !right) return false;
  if (left === right) return true;
  const pa = parseBidPrefixForViewer(left);
  const pb = parseBidPrefixForViewer(right);
  if (!pa?.project || !pb?.project) return false;
  return pa.project === pb.project && String(pa.bid || "") === String(pb.bid || "");
}

/**
 * Empty name: the response may name the bid.
 * A name that is this bid: the response may confirm it.
 * Any other text on screen stays.
 * @param {string} responsePrefix
 * @param {string} visibleRaw
 */
export function lateResponseMayClaimNamedBid(responsePrefix, visibleRaw) {
  const raw = String(visibleRaw || "").trim();
  if (!raw) return true;
  return sameViewerBid(raw, responsePrefix);
}
