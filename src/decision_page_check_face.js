/**
 * Values you can trust (push 4, 2026-10-21) — was the value found on the page it cites?
 *
 * The reading checks each requirement against its cited page's text (`payload.page_check`,
 * cad_pipeline/intelligence/pdf_value_on_page.py). The row says so beside the value, so a
 * person sees at a glance which numbers are not on their page. It never grades the
 * value and never Validates: a number can be on its page and still be the wrong reading.
 * Rows without the field (older readings, items) say nothing.
 */
import { tr } from "./i18n.js";

/** @param {unknown} entry @returns {string} */
export function decisionPageCheckLine(entry) {
  const p = entry && typeof entry === "object" ? /** @type {any} */ (entry).payload || {} : {};
  // The reading only judges a value against a cited page number; without one it is unread.
  const n = Number.isInteger(p.page) && p.page > 0 ? String(p.page) : "";
  if (n && p.page_check === "found_on_page") return tr("✓ found on page {n}").replace("{n}", n);
  if (n && p.page_check === "not_found") return tr("⚠ not on page {n} — check the sheet before Validate").replace("{n}", n);
  if (p.page_check === "unread") return tr("page not checked");
  return "";
}
