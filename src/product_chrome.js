/**
 * Operator-facing product name in chrome (boot, empty canvas, public hero).
 * Doctrine / Help may still say WFH; first paint must not.
 */

export const PRODUCT_CHROME_NAME = "MDCC Ops · assemblies";

export const PRODUCT_BOOT_TITLE = "Starting MDCC Ops…";

export const PRODUCT_BOOT_SUB = "Loading the workspace";

/** Empty canvas — 3D object is not an open bid. */
export const LANDING_DEMO_HEADING = "Demo — no bid open";

export const LANDING_DEMO_SUB = "Open a bid in Versions to load the model.";

/** Yellow GPS when nothing is Open. */
export const COLD_GPS_LINE = "Open a bid to fill these panels";

/**
 * Tab title + shell name after Microsoft sign-in. Public landing owns
 * document.title until this runs.
 * @param {Document} [doc]
 */
export function applyEmployeeProductChrome(doc = typeof document !== "undefined" ? document : null) {
  if (!doc) return;
  try {
    doc.title = PRODUCT_CHROME_NAME;
  } catch {
    /* ignore */
  }
  try {
    const shell = doc.getElementById("luxon_shell");
    if (shell) shell.setAttribute("aria-label", PRODUCT_CHROME_NAME);
  } catch {
    /* ignore */
  }
}
