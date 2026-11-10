/**
 * The one book — user-facing handy Organization Manual.
 *
 * Not a new dashboard. Help + Chat + welcome point here. The PDF/HTML are
 * a short How we talk extract (3 wins · 2 boards · 1 success · FFF gravity · tabs).
 */

import { JOURNEY_BOOK_HREF } from "./journey_book_href.js";

export const ORG_MANUAL_PDF_HREF = "/manuals/the-one-book.pdf";
export const ORG_MANUAL_READ_HREF = "/manuals/the-one-book.html";
// The FULL manual — every section as written (field 2026-09-08: "wtf you hiding it then").
export const ORG_MANUAL_FULL_PDF_HREF = "/manuals/luxon-organization-manual.pdf";
export const ORG_MANUAL_FULL_READ_HREF = "/manuals/luxon-organization-manual.html";
// The Journey Book URL lives in journey_book_href.js (entry-safe); re-exported here.
export { JOURNEY_BOOK_HREF };

// Field 2026-09-08: "why can't I find the org manual in the platform?" — because the door said
// "The one book", a house noun. It leads with the words a person searches for.
export const ORG_MANUAL_TITLE = "Organization Manual";
export const ORG_MANUAL_HANDY_FACE =
  "The Organization Manual is how MDCC works this portal: your first week in plain words, the five moves — Pull · Process · Open · Approve · Return — who does what, and how to get unstuck. Pocket edition (the one book) or the full manual — PDF or in the browser. Ask Chat: manual.";

const LINK_STYLE = [
  "display:inline-block",
  "background:var(--lux-move-strong,#2c5fb8)",
  "color:var(--lux-move-on,#fff)",
  "border:none",
  "border-radius:6px",
  "padding:7px 13px",
  "font:inherit",
  "font-weight:600",
  "text-decoration:none",
  "cursor:pointer",
  "margin:0 8px 6px 0",
].join(";");

const READ_STYLE = [
  "display:inline-block",
  "color:#8ab4f8",
  "font:inherit",
  "font-weight:600",
  "text-decoration:underline",
  "text-underline-offset:2px",
  "margin:0 8px 6px 0",
].join(";");

/**
 * Paint the findable Organization Manual door (PDF + read). Always visible, first in Help.
 * @param {HTMLElement} host
 * @param {{ document?: Document, tr?: (s: string) => string, pdfHref?: string, readHref?: string }} [opts]
 */
export function appendOrgManualHandy(host, opts = {}) {
  if (!host) return;
  const doc = opts.document || host.ownerDocument || document;
  const t = typeof opts.tr === "function" ? opts.tr : (s) => s;
  const pdfHref = opts.pdfHref || ORG_MANUAL_PDF_HREF;
  const readHref = opts.readHref || ORG_MANUAL_READ_HREF;

  const wrap = doc.createElement("section");
  wrap.className = "help-section help-manual-dl";
  wrap.dataset.orgManualHandy = "1";

  const h = doc.createElement("h3");
  h.dataset.orgManualHandyTitle = "1";
  h.textContent = t(ORG_MANUAL_TITLE);
  h.setAttribute("style", "margin:0 0 4px;font-size:var(--lux-fs-sm, 0.875rem);");
  wrap.appendChild(h);

  const face = doc.createElement("p");
  face.dataset.orgManualHandyFace = "1";
  face.textContent = t(ORG_MANUAL_HANDY_FACE);
  wrap.appendChild(face);

  const row = doc.createElement("p");
  row.style.margin = "8px 0 0";

  const pdf = doc.createElement("a");
  pdf.className = "help-manual-link";
  pdf.href = pdfHref;
  pdf.setAttribute("download", "the-one-book.pdf");
  pdf.rel = "noopener";
  pdf.textContent = t("Download the Organization Manual (PDF)");
  pdf.setAttribute("style", LINK_STYLE);
  row.appendChild(pdf);

  const read = doc.createElement("a");
  read.className = "help-manual-read";
  read.href = readHref;
  read.target = "_blank";
  read.rel = "noopener";
  read.textContent = t("Read the Organization Manual in the browser");
  read.setAttribute("style", READ_STYLE);
  row.appendChild(read);

  wrap.appendChild(row);

  // Second row: the full manual — nothing held back.
  const fullRow = doc.createElement("p");
  fullRow.style.margin = "4px 0 0";
  fullRow.dataset.orgManualFull = "1";
  const fullLabel = doc.createElement("span");
  fullLabel.textContent = t("Full manual — every section:");
  fullLabel.setAttribute("style", "font-size:var(--lux-fs-xs, 0.8rem);opacity:.85;margin-right:6px;");
  fullRow.appendChild(fullLabel);
  const fullPdf = doc.createElement("a");
  fullPdf.className = "help-manual-full-pdf";
  fullPdf.href = opts.fullPdfHref || ORG_MANUAL_FULL_PDF_HREF;
  fullPdf.setAttribute("download", "aep-ai-organization-manual.pdf");
  fullPdf.rel = "noopener";
  fullPdf.textContent = t("PDF");
  fullPdf.setAttribute("style", READ_STYLE);
  fullRow.appendChild(fullPdf);
  const fullRead = doc.createElement("a");
  fullRead.className = "help-manual-full-read";
  fullRead.href = opts.fullReadHref || ORG_MANUAL_FULL_READ_HREF;
  fullRead.target = "_blank";
  fullRead.rel = "noopener";
  fullRead.textContent = t("read in the browser");
  fullRead.setAttribute("style", READ_STYLE);
  fullRow.appendChild(fullRead);
  wrap.appendChild(fullRow);

  const bookRow = doc.createElement("p");
  bookRow.style.margin = "4px 0 0";
  bookRow.dataset.journeyBook = "1";
  const bookLabel = doc.createElement("span");
  bookLabel.textContent = t("Step by step, with every error and its fix:");
  bookLabel.setAttribute("style", "font-size:var(--lux-fs-xs, 0.8rem);opacity:.85;margin-right:6px;");
  bookRow.appendChild(bookLabel);
  const book = doc.createElement("a");
  book.className = "help-journey-book";
  book.href = opts.journeyBookHref || JOURNEY_BOOK_HREF;
  book.target = "_blank";
  book.rel = "noopener";
  book.textContent = t("Open the AEP AI Journey Book");
  book.setAttribute("style", READ_STYLE);
  bookRow.appendChild(book);
  wrap.appendChild(bookRow);

  const cap = doc.createElement("p");
  cap.className = "help-manual-cap";
  cap.textContent = t("The buttons above are the pocket edition (the one book): your first week · how we talk · pocket clicks. The full manual is every section as written.");
  cap.setAttribute("style", "margin:6px 0 0;font-size:var(--lux-fs-xs, 0.8rem);opacity:.7;");
  wrap.appendChild(cap);

  host.appendChild(wrap);
}
