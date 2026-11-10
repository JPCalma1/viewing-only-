/**
 * WELL 23 — vendor paints stay off the entry graph.
 * import() from refreshTuesdayRail / I-01. Never a static import from main.js.
 */
export const VENDOR_ENTRY_OFF = "import() — not main.js";
export const VENDOR_ENTRY_ATTR = "data-vendor-entry";

export const VENDOR_PAINT_LEAVES = Object.freeze([
  "tuesday_rail_vendor_wants_paint.js",
  "tuesday_rail_vendor_decide_paint.js",
  "tuesday_rail_vendor_delta_paint.js",
  "tuesday_rail_vendor_costing_paint.js",
  "tuesday_rail_vendor_pack_paint.js",
  "tuesday_rail_catalog_join_paint.js",
  "viewer_climb_vendor.js",
  "viewer_climb_form_seek.js",
]);

export function staticVendorPaintsFromMain(mainSrc) {
  const src = String(mainSrc || "");
  if (!src) return [];
  return VENDOR_PAINT_LEAVES.filter((name) => {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(
      `(?:from|import)\\s*["'][^"']*${esc}["']|import\\s+[^;\\n]*${esc}`,
    ).test(src);
  });
}

export function paintVendorEntry(el, mainSrc) {
  if (!el) return el;
  const hit = staticVendorPaintsFromMain(mainSrc);
  if (hit.length) el.setAttribute(VENDOR_ENTRY_ATTR, hit.join(" · "));
  else el.setAttribute(VENDOR_ENTRY_ATTR, VENDOR_ENTRY_OFF);
  return el;
}

export async function loadVendorPaintLeaves(el, mainSrc) {
  await import("./tuesday_rail_catalog_join_paint.js");
  await import("./viewer_climb_vendor.js");
  return paintVendorEntry(el, mainSrc);
}

export default { loadVendorPaintLeaves, paintVendorEntry };
