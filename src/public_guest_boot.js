/**
 * Anonymous Entra cold load: public company door only.
 * Does not construct xeokit, spine, or drawers — the ops portal is employees.
 */

import { hideBootLoading } from "./boot_loading.js";
import { loginWithMicrosoft } from "./auth.js";
import { haltForCostingFace } from "./costing_boot.js";
import { haltForPlanningFace } from "./planning_boot.js";
import { haltForTechConsoleFace } from "./tech_console_boot.js";
import {
  mountPublicLanding,
  shouldShowPublicLanding,
} from "./public_landing.js";

/**
 * @param {{
 *   authEnabled?: boolean,
 *   account?: object|null,
 *   guestMode?: boolean,
 * }} [auth]
 * @returns {boolean} true when caller must not start the ops portal
 */
export function haltForPublicGuest(auth = {}) {
  if (haltForCostingFace(auth)) return true;
  if (haltForPlanningFace(auth)) return true;
  if (haltForTechConsoleFace(auth)) return true;
  if (
    !shouldShowPublicLanding({
      authEnabled: Boolean(auth.authEnabled),
      account: auth.account || null,
      guestMode: Boolean(auth.guestMode),
    })
  ) {
    return false;
  }
  mountPublicLanding({
    onSignIn: () => {
      try {
        void loginWithMicrosoft();
      } catch {
        try {
          window.dispatchEvent(new Event("luxon:request-sign-in"));
        } catch {
          /* ignore */
        }
      }
    },
  });
  hideBootLoading();
  return true;
}
