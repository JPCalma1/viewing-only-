/**
 * Upload / All-Ingest Process start — `publish_in_flight` is occupancy.
 *
 * Production dry runs occupy the runner for hours (`luxos` ~2,765 pages).
 * `notifyComplete(..., publishAfter=true)` then POSTs /v1/runtime/dryrun.
 * Live `postDryRun` throws HTTP 409 (`err.message = "publish_in_flight"`);
 * it does not return `{ ok:false, publish.detail }`. Treating that throw as
 * a failed upload lied — files are already saved. Versions watches the
 * check and opens its published version. Never invent yield.
 */

import { tr } from "./i18n.js";
import { processNextPointer } from "./process_next_pointer.js";

export function isPublishInFlightError(err) {
  const status = Number(err && err.status);
  const msg = String(err == null ? "" : err.message || err).trim();
  return status === 409 || /publish_in_flight/i.test(msg);
}

export function isPublishInFlightDetail(detail) {
  return /publish_in_flight/i.test(String(detail || ""));
}

/** Body `notifyComplete` returns when the dry-run POST 409s. Files already landed. */
export function occupancyCompleteBody(uploadData = {}) {
  const base = uploadData && typeof uploadData === "object" ? uploadData : {};
  const prior = base.publish && typeof base.publish === "object" ? base.publish : {};
  const runId = String(base.orchestrator?.run_id || prior.run_id || "").trim();
  return {
    ...base,
    reprocess: true,
    publish_dispatched: false,
    orchestrator: { run_id: runId },
    publish: { ...prior, status: "rejected", detail: "publish_in_flight" },
  };
}

export function uploadInFlightView(runPhrase = "") {
  return {
    text: [
      "Upload complete.",
      String(runPhrase || "").trim(),
      "A check is already running — your files are saved. Watch the check in Versions, then Open this version.",
    ]
      .filter(Boolean)
      .join(" "),
    kind: "mock",
    cta: { id: "open_versions", label: processNextPointer("versions", "running").button },
  };
}

export function ingestInFlightStatus() {
  return {
    text: tr("A check is already running — your files are saved. Watch the check in Versions, then Open this version."),
    cls: "versions-status-ok",
    pathwayId: processNextPointer("versions", "running").panelId,
    actionLabel: processNextPointer("versions", "running").button,
  };
}

/** Sticky banner / Live Bid Package next door. */
export function uploadStickyNextPanel(ctaId) {
  const id = String(ctaId || "").trim();
  if (id === "open_platform_command") return processNextPointer("versions", "running").panelId;
  if (id === "open_versions") return "versions";
  if (id === "open_files") return "files";
  return "bid_upload";
}
