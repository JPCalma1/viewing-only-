/**
 * Costing face boot — host-gated shell. Does not start xeokit / spine.
 */

import { hideBootLoading } from "./boot_loading.js";
import { loginWithMicrosoft } from "./auth.js";
import { isCostingFace } from "./costing_host.js";
import { mountCostingProjector } from "./costing_projector.js";

function startSignIn() {
  try {
    void loginWithMicrosoft();
  } catch {
    try {
      window.dispatchEvent(new Event("luxon:request-sign-in"));
    } catch {
      /* ignore */
    }
  }
}

/**
 * @param {{
 *   authEnabled?: boolean,
 *   account?: object|null,
 *   location?: { hostname?: string, href?: string, origin?: string },
 * }} [auth]
 * @returns {boolean} true when the ops portal must not start
 */
export function haltForCostingFace(auth = {}) {
  const loc = auth.location || (typeof window !== "undefined" ? window.location : null);
  if (!isCostingFace(loc)) return false;
  hideBootLoading();
  mountCostingProjector({
    account: auth.account || null,
    onSignIn: startSignIn,
  });
  return true;
}
