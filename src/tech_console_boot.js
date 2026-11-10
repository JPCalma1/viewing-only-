/**
 * Tech Console face boot — host-gated shell. Does not start xeokit / spine.
 * Admin-only data: the gateway 403s non-admins; the face explains honestly.
 */

import { hideBootLoading } from "./boot_loading.js";
import { loginWithMicrosoft } from "./auth.js";
import { isTechConsoleFace } from "./tech_console_host.js";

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
 * @param {{ location?: { hostname?: string, href?: string } }} [auth]
 * @returns {boolean} true when the ops portal must not start
 */
export function haltForTechConsoleFace(auth = {}) {
  const loc = auth.location || (typeof window !== "undefined" ? window.location : null);
  if (!isTechConsoleFace(loc)) return false;
  hideBootLoading();
  // Face + calibration.v1 paint stay off the www landing graph (P5 T2).
  void import("./tech_console_face.js").then(({ mountTechConsole }) => {
    mountTechConsole({ onSignIn: startSignIn });
  });
  return true;
}
