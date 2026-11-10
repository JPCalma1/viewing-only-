/**
 * Required envelope beside the vendor's declared envelope, unit price, and fit.
 * Verdicts: fits · too large · envelope unread.
 */

import { tr } from "./i18n.js";
import { installSeamStatusStyles } from "./seam_status_styles.js";

export const FIT_FITS = "fits";
export const FIT_TOO_LARGE = "too large";
export const FIT_UNREAD = "envelope unread";

function text(value) {
  return String(value == null ? "" : value).trim();
}

function dims(value) {
  const nums = text(value).match(/\d+(?:\.\d+)?/g);
  if (!nums || !nums.length) return null;
  return nums.slice(0, 3).map(Number);
}

export function vendorFitVerdict(required, declared) {
  const need = dims(required);
  const have = dims(declared);
  if (!need || !have) return FIT_UNREAD;
  const n = Math.max(need.length, have.length);
  for (let i = 0; i < n; i += 1) {
    const req = need[i];
    const got = have[i];
    if (req == null || got == null) return FIT_UNREAD;
    if (got > req) return FIT_TOO_LARGE;
  }
  return FIT_FITS;
}

export function vendorRequirementComparison(row) {
  const src = row && typeof row === "object" ? row : {};
  const pre = src.requirement_comparison && typeof src.requirement_comparison === "object"
    ? src.requirement_comparison
    : null;
  if (pre) {
    const required = text(pre.required);
    const declared = text(pre.declared);
    const unitPrice = text(pre.unit_price || pre.unitPrice);
    const verdict = text(pre.verdict) || vendorFitVerdict(required, declared);
    if (verdict || required || declared || unitPrice) {
      return { required, declared, unitPrice, verdict };
    }
  }
  const requirement = src.requirement && typeof src.requirement === "object" ? src.requirement : src;
  const vendor = src.vendor && typeof src.vendor === "object" ? src.vendor : src.quote && typeof src.quote === "object" ? src.quote : src;
  const required = text(
    requirement.required_envelope || requirement.requiredEnvelope || src.required_envelope || requirement.envelope,
  );
  const declared = text(
    vendor.declared_envelope || vendor.declaredEnvelope || vendor.vendor_envelope || src.declared_envelope,
  );
  const unitPrice = text(vendor.unit_price || vendor.unit_price_php || vendor.unitPrice || src.unit_price);
  if (!required && !declared && !unitPrice) return null;
  const verdict = vendorFitVerdict(required, declared);
  return { required, declared, unitPrice, verdict };
}

export function paintVendorRequirementComparison(host, row, doc = host?.ownerDocument || document) {
  const cmp = vendorRequirementComparison(row);
  if (!host || !cmp || !doc) return null;
  installSeamStatusStyles(doc);
  const el = doc.createElement("div");
  el.className = "vendor-requirement-comparison";
  el.dataset.vendorFit = cmp.verdict;
  const price = cmp.unitPrice || tr("price unread");
  const declared = cmp.declared || tr("unread");
  const required = cmp.required || tr("unread");
  el.textContent = `${tr("Required")} ${required} ${tr("vs vendor")} ${declared} · ${price} · ${tr(cmp.verdict)}`;
  host.appendChild(el);
  return el;
}
