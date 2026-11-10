/**
 * Vendor climb — autocomplete walks ①→⑤ for global catalog master data.
 * Parallel to SOS climb; never a sixth SOS rung and never bid Versions.
 */

import { pathwayLabelForPanelId } from "./runtime_plain_labels.js";

/** @type {ReadonlyArray<{ id: string, label: string }>} */
export const VENDOR_LADDER = Object.freeze([
  { id: "identity", label: "Vendor identity" },
  { id: "accredited", label: "Accreditation" },
  { id: "catalog_ingested", label: "Catalog ingested" },
  { id: "product_part_links", label: "Product↔part links" },
  { id: "priced_ready", label: "Priced for PO" },
]);

/**
 * Build rung statuses from a light vendor-list probe (list summaries + optional /me).
 * @param {object} [snap]
 * @param {Array<object>} [snap.vendors]
 * @param {boolean} [snap.disabled]
 * @param {boolean} [snap.selfRegPending]
 * @param {boolean} [snap.bidOpen]
 * @param {boolean|null} [snap.hasPartOptions]  null = unknown (best-effort pass when links+bid)
 * @returns {{ status: string, rungs: Record<string, {status: string, notes?: string}>, notes?: string }}
 */
export function deriveVendorClimbSnapshot(snap = {}) {
  if (snap.disabled) {
    return {
      status: "warning",
      disabled: true,
      notes: "Vendor Catalog is disabled (OPENCLAW_VENDOR_CATALOG_ENABLED).",
      rungs: {
        identity: { status: "fail", notes: "Catalog feature flag off — open Chat settings." },
        accredited: { status: "fail" },
        catalog_ingested: { status: "fail" },
        product_part_links: { status: "fail" },
        priced_ready: { status: "fail" },
      },
    };
  }

  const vendors = Array.isArray(snap.vendors) ? snap.vendors : [];
  const selfRegPending = Boolean(snap.selfRegPending);
  const bidOpen = Boolean(snap.bidOpen);
  const hasPartOptions = snap.hasPartOptions;

  let productCount = 0;
  let linkedCount = 0;
  let unlinkedCount = 0;
  let accreditedCount = 0;
  /** True when any vendor has products but list omitted unlinked_product_count. */
  let linksUnknown = false;
  for (const v of vendors) {
    if (!v || typeof v !== "object") continue;
    const pc = Number(v.product_count) || 0;
    productCount += pc;
    const hasUl =
      Object.prototype.hasOwnProperty.call(v, "unlinked_product_count") &&
      v.unlinked_product_count !== null &&
      v.unlinked_product_count !== "";
    const ul = hasUl ? Number(v.unlinked_product_count) : NaN;
    if (pc > 0 && !Number.isFinite(ul)) {
      // Never invent "all linked" when the rollup is missing (stale index).
      linksUnknown = true;
    } else {
      const unlinked = Number.isFinite(ul) ? ul : 0;
      unlinkedCount += unlinked;
      linkedCount += Math.max(0, pc - unlinked);
    }
    const acc = String(v.accreditation_status || v.accreditation?.status || "")
      .trim()
      .toLowerCase();
    if (acc === "accredited" || acc === "provisional") accreditedCount += 1;
    // Admin-created catalog with products skips hard accreditation for climb.
    if (pc > 0 && (acc === "" || acc === "unaccredited")) accreditedCount += 1;
  }

  const hasIdentity = vendors.length > 0 || selfRegPending;
  const hasAccredited =
    accreditedCount > 0 || (productCount > 0 && vendors.length > 0);
  const hasCatalog = productCount > 0;
  const hasLinks = linkedCount > 0;
  const pricedPass =
    hasLinks &&
    !linksUnknown &&
    bidOpen &&
    (hasPartOptions === true || hasPartOptions == null);

  /** @type {Record<string, {status: string, notes?: string}>} */
  const rungs = {
    identity: hasIdentity
      ? {
          status: "pass",
          notes: selfRegPending && !vendors.length ? "Self-register pending review." : "",
        }
      : {
          status: "fail",
          notes: "No vendors yet — register or create a vendor.",
        },
    accredited: !hasIdentity
      ? { status: "fail" }
      : hasAccredited
        ? { status: "pass" }
        : {
            status: "warning",
            notes: "No provisional/accredited vendor yet — finish accreditation or ingest as admin.",
          },
    catalog_ingested: !hasIdentity
      ? { status: "fail" }
      : hasCatalog
        ? { status: "pass" }
        : {
            status: "fail",
            notes: "No products — ingest a price/spec CSV (admin or bound vendor /me/catalog).",
          },
    product_part_links: !hasCatalog
      ? { status: "fail" }
      : linksUnknown
        ? {
            status: "warning",
            notes: "Link counts not confirmed yet — open Vendor Links.",
          }
        : hasLinks
          ? { status: "pass" }
          : {
              status: unlinkedCount > 0 ? "fail" : "warning",
              notes:
                unlinkedCount > 0
                  ? `${unlinkedCount} unlinked SKU(s) — open Vendor Links.`
                  : "No product↔part links yet — open Vendor Links.",
            },
    priced_ready: !hasLinks || linksUnknown
      ? { status: linksUnknown ? "warning" : "fail" }
      : !bidOpen
        ? {
            status: "warning",
            notes: "Links exist — open a bid so declared prices can surface on parts.",
          }
        : pricedPass
          ? { status: "pass" }
          : {
              status: "warning",
              notes: "Bid open but no live part-options yet — check Vendor Catalog prices.",
            },
  };

  const actionable = firstActionableVendorRung(rungs);
  const status = actionable
    ? actionable.status === "fail"
      ? "fail"
      : "warning"
    : "pass";

  return { status, rungs, notes: actionable?.notes || "" };
}

/**
 * @param {Record<string, {status?: string, notes?: string}>|null|undefined} rungs
 * @returns {{ id: string, label: string, status: string, notes?: string }|null}
 */
export function firstActionableVendorRung(rungs) {
  if (!rungs || typeof rungs !== "object") return null;
  for (const want of ["fail", "warning"]) {
    for (let i = 0; i < VENDOR_LADDER.length; i++) {
      const step = VENDOR_LADDER[i];
      const row = rungs[step.id];
      if (!row) continue;
      const st = String(row.status || "").trim().toLowerCase();
      if (st === want) {
        return {
          id: step.id,
          label: `${i + 1}· ${step.label}`,
          status: st,
          notes: String(row.notes || "").trim(),
        };
      }
    }
  }
  return null;
}

/**
 * @param {string} rungId
 * @param {{ selfRegPending?: boolean }} [opts]
 * @returns {{ id: string, label: string }}
 */
export function pathwayForVendorRungId(rungId, opts = {}) {
  if (opts.disabled) {
    return { id: "chat", label: "Open Chat settings →" };
  }
  switch (String(rungId || "").trim()) {
    case "identity":
      return opts.selfRegPending
        ? {
            id: "vendor_self_register",
            label: pathwayLabelForPanelId("vendor_self_register"),
          }
        : {
            id: "vendor_catalog",
            label: pathwayLabelForPanelId("vendor_catalog"),
          };
    case "accredited":
    case "catalog_ingested":
      return {
        id: "vendor_catalog",
        label: pathwayLabelForPanelId("vendor_catalog"),
      };
    case "product_part_links":
      return {
        id: "vendor_links",
        label: pathwayLabelForPanelId("vendor_links"),
      };
    case "priced_ready":
      return {
        id: "procurement",
        label: pathwayLabelForPanelId("procurement"),
      };
    default:
      return {
        id: "vendor_catalog",
        label: pathwayLabelForPanelId("vendor_catalog"),
      };
  }
}

/**
 * @param {object|null|undefined} climbSnap  deriveVendorClimbSnapshot result or {rungs,status}
 * @param {{ selfRegPending?: boolean }} [opts]
 */
export function vendorClimbProgress(climbSnap, opts = {}) {
  const total = VENDOR_LADDER.length;
  const rungs =
    climbSnap &&
    typeof climbSnap === "object" &&
    climbSnap.rungs &&
    typeof climbSnap.rungs === "object"
      ? climbSnap.rungs
      : {};
  let pass = 0;
  for (const step of VENDOR_LADDER) {
    const st = String(rungs[step.id]?.status || "")
      .trim()
      .toLowerCase();
    if (st === "pass") pass += 1;
  }
  const status = String(climbSnap?.status || "")
    .trim()
    .toLowerCase();
  const current = firstActionableVendorRung(rungs);
  const blocked = Boolean(current) || status === "fail" || status === "warning";
  const complete = !blocked && pass === total;
  const pathway = current
    ? pathwayForVendorRungId(current.id, {
        selfRegPending: Boolean(opts.selfRegPending || climbSnap?.selfRegPending),
        disabled: Boolean(opts.disabled || climbSnap?.disabled),
      })
    : null;
  const climbLine = complete
    ? `Vendor climb ${pass}/${total} · complete`
    : current
      ? `Vendor climb ${pass}/${total} · next ${current.label}`
      : blocked
        ? `Vendor climb ${pass}/${total} · needs attention`
        : Object.keys(rungs).length
          ? `Vendor climb ${pass}/${total}`
          : "Vendor climb — no evidence yet";
  const suggestedTitle = current
    ? `Vendor ${current.label}`
    : blocked
      ? `Vendor climb (${status || "blocked"})`
      : "";
  return {
    pass,
    total,
    complete,
    blocked,
    current,
    pathway,
    climbLine,
    suggestedTitle,
  };
}

/**
 * @returns {ReadonlyArray<{ id: string, index: number, label: string, panelId: string }>}
 */
export function vendorClimbTargets() {
  return VENDOR_LADDER.map((step, i) => ({
    id: step.id,
    index: i + 1,
    label: step.label,
    panelId: pathwayForVendorRungId(step.id).id,
  }));
}
