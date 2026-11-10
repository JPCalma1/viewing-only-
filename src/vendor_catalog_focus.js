/**
 * Land on one vendor after a cross-panel deep-link.
 * Scrolls to the row, expands it, and flashes it.
 */

import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";

export function focusVendorRow(panelEl, vendorId) {
  const id = String(vendorId || "").trim();
  if (!panelEl || !id) return false;
  const esc =
    typeof CSS !== "undefined" && typeof CSS.escape === "function"
      ? CSS.escape(id)
      : id.replace(/["\\\]]/g, "\\$&");
  const row = /** @type {HTMLElement|null} */ (
    panelEl.querySelector(`[data-vendor-row="${esc}"]`)
  );
  if (!row) return false;
  if (row.getAttribute("aria-expanded") !== "true") row.click();
  try {
    scrollIntoViewRespectingMotion(row, { block: "center" });
  } catch {
    /* older DOM — the flash still lands */
  }
  row.style.outline = "2px solid #6ea8fe";
  row.style.outlineOffset = "-2px";
  setTimeout(() => {
    row.style.outline = "";
    row.style.outlineOffset = "";
  }, 2400);
  return true;
}
