/**
 * Planning face boot — host-gated shell. Does not start xeokit / spine.
 */

import { hideBootLoading } from "./boot_loading.js";
import { loginWithMicrosoft } from "./auth.js";
import { isPlanningFace } from "./planning_host.js";
import { mountPlanningProjector } from "./planning_projector.js";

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
export function haltForPlanningFace(auth = {}) {
  const loc = auth.location || (typeof window !== "undefined" ? window.location : null);
  if (!isPlanningFace(loc)) return false;
  hideBootLoading();
  mountPlanningProjector({
    account: auth.account || null,
    onSignIn: startSignIn,
  });
  return true;
}
