/**
 * Ticket-mode vocabulary (ONE_EXPERIENCE W1 · RUNTIME_FIRST R2).
 *
 * ``notifyComplete(publishAfter=true)`` already POSTs ``/v1/runtime/dryrun``.
 * No face says "Process this bid now". The five moves still include Process
 * (who performs it changed — the runtime). The person's click is approve.
 */

import { WATCH_PROCESS_LABEL } from "./process_action_pointers.js";

export const REQUEST_REPROCESS_LABEL = "Request reprocess";

export const RETRY_REPROCESS_LABEL = "Retry request first";

export const REQUEST_REPROCESS_OPEN_VERSIONS_LABEL =
  "Request reprocess / Open in Versions →";

export const REQUEST_REPROCESS_OPEN_LABEL = "Request reprocess / Open →";

export const REVIEW_APPROVE_PLATFORM_LABEL =
  "Review / Approve on Platform Command →";

/** Dry started — ticket is not open yet. Never send Approve first. */
export const WAIT_TICKET_VERSIONS_LABEL =
  WATCH_PROCESS_LABEL;

export function dryStartedWaitTicket(runId) {
  const run = String(runId || "").trim();
  return run
    ? "Upload complete — dry run started. A dry writes a report and a ticket — not a live Approve queue. A clean check publishes the version itself; if the check is held, the ticket line appears on Platform Command. Parts fill after Open when this snapshot has STEP — not during the dry."
    : "Upload complete. Dry run dispatched — the check has not started reading yet. A clean check publishes the version itself; a held check's ticket line appears on Platform Command. Parts fill after Open when this snapshot has STEP.";
}

export const DRY_STARTED_WAIT_HINT =
  "A dry writes a report; a clean check publishes the version itself — Platform Command is only for held tickets. Parts fill after Open when this snapshot has STEP, never auto.";

export function uploadSavedNextReprocess(fileCount) {
  const n = Number(fileCount) || 0;
  return (
    `Upload complete — ${n} file(s) saved. Next: Request reprocess. ` +
    "A dry run reads the files and publishes an openable version; timing depends on file size."
  );
}

export function receiptsNeedReprocessDetail(snap = "") {
  return (
    `Files are stored as receipts only${snap}. ` +
    "Request reprocess in Versions before Understand or Issue."
  );
}

export const RECEIPTS_NEED_REPROCESS_OPS =
  "Upload landed as receipts only — panels stay empty until you Request reprocess in Versions.";
