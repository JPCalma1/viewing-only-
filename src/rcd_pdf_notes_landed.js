/**
 * Empty RCD¹ when PDF notes already landed on the Open snapshot.
 *
 * Field leftover: operator pulled PDFs, Process ran, table still empty —
 * "Pull PDF notes" is the wrong next click. Offer Load draft / Re-Process.
 * Counts come from readiness glances or published CSV URLs — never invented.
 * Extract is still PDF notes + table cells. Graph does not scrape. Never
 * mock rows.
 */

import { bidContext } from "./state/stores.js";
import { getOpenManifest } from "./open_manifest_bridge.js";
import {
  readArtifactGlance,
  readExtractionEvidence,
} from "./extraction_deficiency_board.js";
import {
  peekPdfNotesStaged,
  peekPdfNotesStagedServer,
  rcdPdfNotesPathwayPayload,
  rcdPdfNotesProcessPathwayPayload,
  RCD_PDF_NOTES_LABEL,
  RCD_PDF_NOTES_PROCESS_LABEL,
  RCD_PDF_NOTES_SERVER_LINE,
  RCD_PDF_NOTES_SERVER_PROCESS_LABEL,
  RCD_PDF_NOTES_STAGED_LINE,
} from "./rcd_pdf_notes_pull.js";

export const RCD_PDF_LANDED_LINE =
  "PDF notes already landed on this Open snapshot (plan_index / pdf_table_rows / pdf_page_index). Process extract still produced no RCD¹ draft — Load Process RCD¹ as draft, or Request reprocess in Versions. Do not pull the same PDFs again. Never invent rows. Graph does not scrape cells.";

export const RCD_PDF_LANDED_PROCESS_LABEL = "Request reprocess in Versions →";

export const RCD_PDF_LANDED_PANEL = "versions";

function _pickPdfUrls(obj) {
  if (!obj || typeof obj !== "object") return {};
  return {
    pdfPageIndexCsv: String(obj.pdfPageIndexCsv || "").trim(),
    pdfTableRowsCsv: String(obj.pdfTableRowsCsv || "").trim(),
  };
}

function _urlsFromBid(urls, urlsPassed) {
  if (urlsPassed) return _pickPdfUrls(urls);
  const ctx = bidContext.get?.() || {};
  const fromCtx = _pickPdfUrls(
    ctx.urls || ctx.outputArtifacts || ctx.viewer?.outputArtifacts || {},
  );
  if (fromCtx.pdfPageIndexCsv || fromCtx.pdfTableRowsCsv) return fromCtx;
  try {
    const man = getOpenManifest();
    return _pickPdfUrls(man?.viewer?.outputArtifacts || {});
  } catch {
    return fromCtx;
  }
}

/**
 * Reading only — present counts or published URLs. Absent stays unknown.
 * @param {{ extraction?: object|null, urls?: object|null }} [opts]
 * @returns {{ landed: boolean, pdfN: number|null, tableN: number|null, fromUrl: boolean }}
 */
export function rcdPdfNotesLandedGlance(opts = {}) {
  const extraction =
    opts.extraction !== undefined ? opts.extraction : readExtractionEvidence();
  const urlsPassed = Object.prototype.hasOwnProperty.call(opts, "urls");
  const urls = _urlsFromBid(opts.urls, urlsPassed);
  const plan = readArtifactGlance(extraction && extraction.plan_index);
  const tables = readArtifactGlance(extraction && extraction.pdf_table_rows);
  const pdfN = plan.present && plan.pdf != null ? plan.pdf : null;
  const tableN = tables.present && tables.rows != null ? tables.rows : null;
  const fromCount = (pdfN != null && pdfN > 0) || (tableN != null && tableN > 0);
  const pageUrl = String(urls.pdfPageIndexCsv || "").trim();
  const tableUrl = String(urls.pdfTableRowsCsv || "").trim();
  const fromUrl = Boolean(pageUrl || tableUrl);
  return {
    landed: Boolean(fromCount || fromUrl),
    pdfN: fromCount ? pdfN : null,
    tableN: fromCount ? tableN : null,
    fromUrl,
  };
}

/**
 * Next click after an empty extract. Pull only when notes are not on this Open
 * and this session has not already staged .pdf from the PDF-notes Pull.
 * @param {{ extraction?: object|null, urls?: object|null, staged?: boolean }} [opts]
 */
export function rcdEmptyNextAfterExtract(opts = {}) {
  const glance = rcdPdfNotesLandedGlance(opts);
  if (glance.landed) {
    return Object.freeze({
      kind: "landed",
      line: RCD_PDF_LANDED_LINE,
      label: RCD_PDF_LANDED_PROCESS_LABEL,
      payload: Object.freeze({ id: RCD_PDF_LANDED_PANEL }),
    });
  }
  const staged = Object.prototype.hasOwnProperty.call(opts, "staged")
    ? Boolean(opts.staged)
    : peekPdfNotesStaged();
  const stagedServer = Object.prototype.hasOwnProperty.call(opts, "stagedServer")
    ? Boolean(opts.stagedServer)
    : peekPdfNotesStagedServer();
  if (staged && stagedServer) {
    return Object.freeze({
      kind: "staged-server",
      line: RCD_PDF_NOTES_SERVER_LINE,
      label: RCD_PDF_NOTES_SERVER_PROCESS_LABEL,
      payload: Object.freeze({ id: RCD_PDF_LANDED_PANEL }),
    });
  }
  if (staged) {
    return Object.freeze({
      kind: "staged",
      line: RCD_PDF_NOTES_STAGED_LINE,
      label: RCD_PDF_NOTES_PROCESS_LABEL,
      payload: rcdPdfNotesProcessPathwayPayload(),
    });
  }
  return Object.freeze({
    kind: "pull",
    line: null,
    label: RCD_PDF_NOTES_LABEL,
    payload: rcdPdfNotesPathwayPayload(),
  });
}

export default {
  rcdPdfNotesLandedGlance,
  rcdEmptyNextAfterExtract,
};
