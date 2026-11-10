/**
 * Per-file status copy after a Spaces PUT succeeds.
 *
 * "Uploaded" alone implied the file was processed / openable. Be honest:
 * Spaces success ≠ publish, PDF parse, or STEP preview.
 *
 * Files panel (Feedback 4.0) reuses the same copy so refresh does not show
 * a raw "pending" that looks stuck after the queue was wiped.
 */

import { tr } from "./i18n.js";
import { fileOutcomeLabel } from "./file_outcome_label.js";

/**
 * @param {{ relPath?: string, file?: { name?: string }, sourceType?: string }} bf
 * @returns {string}
 */
export function storedRowMessage(bf) {
  const name = String((bf && bf.file && bf.file.name) || (bf && bf.relPath) || "");
  const ext = (name.split(".").pop() || "").toLowerCase();
  const source = String((bf && bf.sourceType) || "").toLowerCase();
  if (ext === "step" || ext === "stp" || ext === "stpz" || source === "cad") {
    return tr("Stored — STEP preview needs Request reprocess");
  }
  if (ext === "pdf" || source === "intent" || source === "vendor") {
    return tr("Stored — parse needs Request reprocess");
  }
  if (ext === "csv" || ext === "xlsx" || ext === "xls") {
    return tr("Stored in cloud — listed after Register");
  }
  return tr("Stored in cloud");
}

/**
 * Honest status for Upload log rows from GET …/files (JSONL).
 * @param {{ relPath?: string, sourceType?: string, status?: string }|null|undefined} row
 * @returns {string}
 */
export function filesRowStatusMessage(row) {
  if (String(row?.outcome || "").trim()) {
    return fileOutcomeLabel(row);
  }
  const outcome = String(row?.outcome || "").toLowerCase().trim();
  const reason = String(row?.reason || "").trim();
  const lowReason = reason.toLowerCase();
  if (outcome === "extracted") {
    return tr("Extracted");
  }
  if (lowReason.includes("budget_exceeded") || lowReason.includes("skipped_budget")) {
    const prog = reason.match(/\(\d+(?:\/\d+)?\s+pages?(?:\s+read)?\)/i);
    const base = tr("Partial checkpoint saved — reprocess resumes remaining pages.");
    return prog ? `${base} ${prog[0]}` : base;
  }
  if (lowReason === "xls_not_read") {
    return tr("Stored — .xls not read; save as .xlsx or .csv to extract BOQ");
  }
  if (outcome === "unsupported" || lowReason === "skp_not_read" || lowReason === "asm_not_read") {
    return tr("Stored — unsupported CAD format; export STEP (.stp), IFC, or DXF");
  }
  const st = String(row?.status || "").toLowerCase().trim();
  if (st === "pending" || st === "uploading" || st === "queued") {
    return tr("Not registered yet — finish Add Files, then Request reprocess");
  }
  if (st === "error" || st === "failed") {
    return tr("Upload error — retry in Add Files");
  }
  if (st === "done" || st === "uploaded" || st === "stored" || !st) {
    return storedRowMessage({
      relPath: row?.relPath,
      sourceType: row?.sourceType,
    });
  }
  return String(row?.status || "");
}
