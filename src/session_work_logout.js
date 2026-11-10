/**
 * Drop leftover bid work after logout. Imported from Bind / upload / Pull
 * Process modules so the landing entry chunk does not grow. Storage keys
 * are wiped synchronously in credential_session.
 */

import { subscribeAuthSession } from "./credential_session.js";
import { setProcessWaiting, setRcd } from "./state/stores.js";
import { setOpenBid } from "./state/open_bid.js";

export function dropLeftoverBidWork() {
  setProcessWaiting(false);
  setRcd(null);
  try {
    if (typeof document !== "undefined") {
      for (const el of document.querySelectorAll(".bid-prefix-input")) {
        el.value = "";
      }
    }
  } catch {
    /* painted bid name hide is best-effort */
  }
  try {
    // The one writer clears the open bid in the store and announces it (PHASE_40 §4 rule 1).
    setOpenBid(null);
  } catch {
    /* bus clear is best-effort */
  }
}

subscribeAuthSession((detail) => {
  if (detail?.type !== "logout") return;
  dropLeftoverBidWork();
});
