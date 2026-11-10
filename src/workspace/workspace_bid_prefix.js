/** One live destination for the picker Bind face and its Pull request. */
import { resolveActiveBidPrefix } from "../active_bid_prefix.js";

export function workspaceBidPrefix(getPrefix) {
  return resolveActiveBidPrefix(getPrefix);
}
