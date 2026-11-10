/**
 * Empty RCD¹ → Pull PDF notes. The button already said SharePoint; the
 * payload must land From SharePoint and open the picker so a first-week
 * operator can tick .pdf. Extract is PDF notes + table cells — not STP ·
 * CAD, not Graph scrape. Never mock rows.
 *
 * When the picker is armed for this hop, Pull stages .pdf only and names
 * skipped STP · CAD. The list still shows every file (never hide CAD).
 */

import { tr } from "./i18n.js";

export const RCD_PDF_NOTES_PANEL = "bid_upload";
export const RCD_PDF_NOTES_ROUTE = "sharepoint";
export const RCD_PDF_NOTES_FOCUS = "pdf-notes";

export const RCD_PDF_NOTES_LABEL = "Pull PDF notes from SharePoint →";

export const RCD_PDF_NOTES_HINT =
  "RCD¹ extract needs PDF notes + table cells — Open my SharePoint and tick .pdf (not STP · CAD). Graph does not scrape cells.";

export const RCD_PDF_NOTES_PICKER_BANNER =
  "This hop pulls PDF notes only. Tick .pdf — STP · CAD stay on the general Add Files hop. Graph does not scrape cells.";

export const RCD_PDF_NOTES_NONE_PULLED =
  "No PDF notes in that tick — STP · CAD stay on the general Add Files hop. Graph does not scrape cells.";

export const RCD_PDF_NOTES_SKIP_TAIL =
  "this hop is PDF notes + table cells, not STP · CAD. Graph does not scrape cells. Geometry stays on Add Files → From SharePoint.";

export const RCD_PDF_NOTES_PROCESS_FOCUS = "pdf-notes-process";

export const RCD_PDF_NOTES_PROCESS_LABEL = "Upload & Process PDF notes →";

export const RCD_PDF_NOTES_PROCESS_HINT =
  "PDF notes are staged in Add Files — Upload & Process (not Pull again). Extract is PDF notes + table cells, not STP · CAD. Graph does not scrape cells.";

export const RCD_PDF_NOTES_STAGED_LINE =
  "PDF notes are staged in this bid (this Pull). The Open snapshot still has no rcd_baseline_proposals.csv — Upload & Process so extract can land. Do not pull the same PDFs again. Never invent rows. Graph does not scrape cells.";

export const RCD_PDF_NOTES_SERVER_PROCESS_LABEL = "Process PDF notes in Versions →";

export const RCD_PDF_NOTES_SERVER_LINE =
  "PDF notes transferred server-side into this bid (this Pull). They are already in the package — Process in Versions (not leftover, not Pull again). Extract is PDF notes + table cells, not STP · CAD. Never invent rows. Graph does not scrape cells.";

/** Armed while the PDF-notes pathway owns the next picker Pull. */
let _pdfNotesPullArmed = false;

/** Armed only after a PDF-notes Pull actually staged ≥1 .pdf — never invented. */
let _pdfNotesStaged = false;

/** Armed when that Pull used gateway server transfer (already in the package). */
let _pdfNotesStagedServer = false;

export function armPdfNotesPullFocus() {
  _pdfNotesPullArmed = true;
}

export function peekPdfNotesPullFocus() {
  return _pdfNotesPullArmed;
}

/** Consume the arm so a later general Pull is unfiltered. */
export function takePdfNotesPullFocus() {
  const was = _pdfNotesPullArmed;
  _pdfNotesPullArmed = false;
  return was;
}

export function resetPdfNotesPullFocus() {
  _pdfNotesPullArmed = false;
}

export function armPdfNotesStaged(opts = {}) {
  _pdfNotesStaged = true;
  if (opts.via === "server") _pdfNotesStagedServer = true;
}

export function peekPdfNotesStaged() {
  return _pdfNotesStaged;
}

export function peekPdfNotesStagedServer() {
  return _pdfNotesStagedServer;
}

export function takePdfNotesStaged() {
  const was = _pdfNotesStaged;
  _pdfNotesStaged = false;
  _pdfNotesStagedServer = false;
  return was;
}

export function resetPdfNotesStaged() {
  _pdfNotesStaged = false;
  _pdfNotesStagedServer = false;
}

/** `request:open_panel` payload — route + focus, never just the panel id. */
export function rcdPdfNotesPathwayPayload() {
  return Object.freeze({
    id: RCD_PDF_NOTES_PANEL,
    route: RCD_PDF_NOTES_ROUTE,
    focus: RCD_PDF_NOTES_FOCUS,
  });
}

export function rcdPdfNotesProcessPathwayPayload() {
  return Object.freeze({
    id: RCD_PDF_NOTES_PANEL,
    route: RCD_PDF_NOTES_ROUTE,
    focus: RCD_PDF_NOTES_PROCESS_FOCUS,
  });
}

/** True when Add Files should land From SharePoint for the PDF-notes hop. */
export function isPdfNotesPullFocus(payload) {
  const focus = String(payload?.focus || "")
    .trim()
    .toLowerCase()
    .replace(/_/g, "-");
  return focus === RCD_PDF_NOTES_FOCUS;
}

/** True when empty RCD should land Add Files for Upload & Process, not Pull. */
export function isPdfNotesProcessFocus(payload) {
  const focus = String(payload?.focus || "")
    .trim()
    .toLowerCase()
    .replace(/_/g, "-");
  return focus === RCD_PDF_NOTES_PROCESS_FOCUS;
}

/**
 * Land From SharePoint and name Upload & Process. Do not open the picker.
 * @param {{ showSource?: (which: string) => void, statusEl?: HTMLElement|null, hint?: string }} opts
 */
export function applyPdfNotesProcessFace(opts = {}) {
  if (typeof opts.showSource === "function") opts.showSource("sharepoint");
  const statusEl = opts.statusEl;
  if (statusEl) {
    statusEl.textContent = opts.hint || tr(RCD_PDF_NOTES_PROCESS_HINT);
    statusEl.dataset.pdfNotesProcessHint = "1";
  }
}

/** PDF notes file — not a folder, not STP · CAD · images. Never invent. */
export function isPdfNotesFile(item) {
  if (!item || typeof item !== "object") return false;
  const kind = String(item.kind || "").toLowerCase();
  if (kind === "folder") return false;
  const mime = String(item.mimeType || item.mime || "").toLowerCase();
  if (mime === "application/pdf" || mime.endsWith("/pdf")) return true;
  const name = String(item.name || item.filename || item.path || "").trim();
  const base = name.split(/[/\\]/).pop() || name;
  return /\.pdf$/i.test(base);
}

/**
 * Split a picker tick so the host can say what was kept and skipped.
 * @param {Array<object>} items
 * @returns {{ notes: object[], skipped: object[] }}
 */
export function splitPdfNotesPull(items) {
  const list = Array.isArray(items) ? items : [];
  const notes = [];
  const skipped = [];
  for (const it of list) (isPdfNotesFile(it) ? notes : skipped).push(it);
  return { notes, skipped };
}

/**
 * Honesty line for a filtered PDF-notes pull — names skipped STP · CAD.
 * @param {number} kept
 * @param {object[]|number} skipped
 */
export function pdfNotesPullSkipNote(kept, skipped) {
  const list = Array.isArray(skipped) ? skipped : [];
  const n = typeof skipped === "number" ? skipped : list.length;
  if (!kept) return tr(RCD_PDF_NOTES_NONE_PULLED);
  const names = list
    .map((it) => String(it?.name || it?.filename || it?.id || "").trim())
    .filter(Boolean)
    .slice(0, 3);
  const extra = n > names.length ? ` +${n - names.length}` : "";
  const named = names.length ? ` (${names.join(", ")}${extra})` : "";
  return (
    `Pulled ${kept} PDF note${kept === 1 ? "" : "s"} · skipped ${n} other file${n === 1 ? "" : "s"}${named} — ` +
    tr(RCD_PDF_NOTES_SKIP_TAIL)
  );
}

/**
 * Filter only when this hop is armed. Speaks the skip on statusEl.
 * @param {Array<object>} items
 * @param {HTMLElement|null} [statusEl]
 * @returns {object[]}
 */
export function applyPdfNotesPullOnItems(items, statusEl) {
  const list = Array.isArray(items) ? items : [];
  if (!peekPdfNotesPullFocus()) return list;
  const { notes, skipped } = splitPdfNotesPull(list);
  if (statusEl && skipped.length) {
    statusEl.textContent = pdfNotesPullSkipNote(notes.length, skipped);
    statusEl.dataset.pdfNotesSkip = "1";
  } else if (statusEl && !notes.length) {
    statusEl.textContent = tr(RCD_PDF_NOTES_NONE_PULLED);
    statusEl.dataset.pdfNotesSkip = "1";
  }
  return notes;
}

/** Banner inside the picker while this hop is armed. */
export function paintPdfNotesPickerFace(el, opts = {}) {
  if (!el || !peekPdfNotesPullFocus()) return false;
  el.dataset.pdfNotesFocus = "1";
  el.textContent = opts.banner || tr(RCD_PDF_NOTES_PICKER_BANNER);
  return true;
}

/**
 * Switch the source segment, paint the PDF-notes hint, open the picker.
 * Browse click is the same control the operator would press.
 * @param {{ showSource?: (which: string) => void, statusEl?: HTMLElement|null, browseEl?: HTMLElement|null, hint?: string }} opts
 */
export function applyPdfNotesPullFace(opts = {}) {
  armPdfNotesPullFocus();
  if (typeof opts.showSource === "function") opts.showSource("sharepoint");
  const statusEl = opts.statusEl;
  if (statusEl) {
    statusEl.textContent = opts.hint || tr(RCD_PDF_NOTES_HINT);
    statusEl.dataset.pdfNotesHint = "1";
  }
  const browseEl = opts.browseEl;
  if (browseEl && typeof browseEl.click === "function") {
    try {
      browseEl.click();
    } catch {
      /* host opener is best-effort */
    }
  }
}

export default {
  rcdPdfNotesPathwayPayload,
  rcdPdfNotesProcessPathwayPayload,
  isPdfNotesPullFocus,
  isPdfNotesProcessFocus,
  applyPdfNotesPullFace,
  applyPdfNotesProcessFace,
  armPdfNotesPullFocus,
  peekPdfNotesPullFocus,
  takePdfNotesPullFocus,
  resetPdfNotesPullFocus,
  armPdfNotesStaged,
  peekPdfNotesStaged,
  peekPdfNotesStagedServer,
  takePdfNotesStaged,
  resetPdfNotesStaged,
  isPdfNotesFile,
  splitPdfNotesPull,
  pdfNotesPullSkipNote,
  applyPdfNotesPullOnItems,
  paintPdfNotesPickerFace,
};
