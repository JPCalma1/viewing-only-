/**
 * R-3 / U-5 — Issue is the Return pack.
 * Approved bytes in the bound library. Rename if a same-named file was kept.
 */

import { tr } from "./i18n.js";

export const RETURN_PACK_LINE =
  "Return pack — approved bytes in the bound library. Schedule: Issue is this pack.";
export const RETURN_PACK_RENAMED =
  "Return pack — approved bytes in the bound library · renamed (same-named file kept). Schedule: Issue is this pack.";
export const RETURN_PACK_OTHER_DEST =
  "Return pack — approved bytes · dest is not the bound library. Schedule: Issue is this pack.";
export const LANDED_AS_LINE = "landed as {name}";

/**
 * Mill `pack.landed_as` on visible text. Empty · 0 · % stay unread.
 * @param {unknown} step
 * @returns {string}
 */
export function returnLandedLine(step) {
  const pack = step && typeof step === "object" ? step.pack : null;
  const name = String((pack && pack.landed_as) || "").trim();
  if (!name || name === "0" || /%/.test(name)) return "";
  return tr(LANDED_AS_LINE).replace("{name}", name);
}

/**
 * @param {unknown} step
 * @returns {string}
 */
export function returnPackLine(step) {
  const pack = step && typeof step === "object" ? step.pack : null;
  if (!pack || typeof pack !== "object" || !pack.approved) return "";
  if (!pack.same_library) return tr(RETURN_PACK_OTHER_DEST);
  return pack.renamed ? tr(RETURN_PACK_RENAMED) : tr(RETURN_PACK_LINE);
}

export default { RETURN_PACK_LINE, LANDED_AS_LINE, returnLandedLine, returnPackLine };
