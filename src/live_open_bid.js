/**
 * The open bid at the moment of the call.
 *
 * Lazy panels pass this function into the gateway client. A prefix captured
 * when the panel started stays the old bid after Versions → Open.
 * The read goes through selectBidPrefix (NS-115); this file does not read
 * bidContext itself.
 */

import { selectBidPrefix } from "./state/prefix_selector.js";

export function liveOpenBid() {
  return selectBidPrefix();
}
