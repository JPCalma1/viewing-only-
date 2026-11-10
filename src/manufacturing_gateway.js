/**
 * Platform Command gateway fetch — TARGET_STATE P11 T2.
 * Split from manufacturing_dashboard_panel.js so that file does not grow.
 * Reads stamp the open bid and drop when it changes.
 */

import { bidScopedFetch } from "./bid_scoped_fetch.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { bidContext } from "./state/stores.js";

let _getBid = () => "";

export function bindPlatformCommandBid(getOpenBid) {
  _getBid = typeof getOpenBid === "function" ? getOpenBid : () => "";
}

function platformBid() {
  try {
    const fromPanel = _getBid();
    if (String(fromPanel || "").trim()) return fromPanel;
    return selectBidPrefix();
  } catch {
    return "";
  }
}

export function _gatewayFetch(path, init = {}) {
  return bidScopedFetch(path, init, platformBid);
}
