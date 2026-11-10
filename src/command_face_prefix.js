/**
 * Platform Command sub-faces share one bid prefix.
 * A named three-segment bid stays ahead of a soft `_legacy` context.
 * A literal `luxon/{project}/_legacy` folder is used when no other bid is active.
 */

import { isProcessableBidPrefix } from "./bid_prefix.js";
import { ownerPrefixOf as _stripDry } from "./state/prefix_selector.js";

export function commandFacePrefix(fromCtx, activePrefix = "") {
  const ctx = _stripDry(fromCtx);
  const active = _stripDry(activePrefix);
  if (isProcessableBidPrefix(ctx) && !ctx.endsWith("/_legacy")) return ctx;
  return active || ctx;
}
