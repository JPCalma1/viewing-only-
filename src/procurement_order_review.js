/**
 * Order review extras that must not grow procurement_panel.js.
 * Vendor envelope fit, then the like-for-like quote comparison.
 */

import { paintQuoteCompare } from "./mai_quote_compare_face.js";
import { paintVendorRequirementComparison } from "./vendor_requirement_comparison.js";

export function paintProcurementOrderReview(host, order, opts = {}) {
  paintVendorRequirementComparison(host, order);
  if (typeof opts.fetcher === "function") void paintQuoteCompare(host, order, opts);
}
