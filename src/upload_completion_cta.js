/**
 * upload_completion_cta.js — post-upload "what's next?" (UAT #16).
 *
 * After files land, testers often saw a quiet status line and missed that
 * Publish / Process is the next move. This module owns:
 *   • `uploadCompletionViewModel` — pure status + primary CTA choice
 *   • `paintUploadCompletion` — paints status text + one obvious next button
 *   • `applyUploadCompletion` — wires Process-now → re-publish without re-upload
 *
 * Kept out of `bid_upload.js` (frozen god-file) so the upload panel can shrink
 * while the CTA stays unit-tested on its own.
 */

import { lateResponseMayClaimNamedBid } from "./bid_late_response.js";
import { isProcessableBidPrefix } from "./bid_prefix.js";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { friendlyErrorLine } from "./error_messages.js";
import { tr } from "./i18n.js";
import {
  DRY_STARTED_WAIT_HINT,
  REQUEST_REPROCESS_LABEL,
  RETRY_REPROCESS_LABEL,
  WAIT_TICKET_VERSIONS_LABEL,
  dryStartedWaitTicket,
  uploadSavedNextReprocess,
} from "./process_vocabulary.js";
import { setProcessWaiting } from "./state/stores.js";
import { setOpenBid } from "./state/open_bid.js";
import "./session_work_logout.js";
import {
  isPublishInFlightError,
  occupancyCompleteBody,
  uploadInFlightView,
} from "./upload_inflight_ux.js";

/**
 * Select a named draft. Identity only — never invents Open stamps. In place by default (an upload's
 * next step, a row's Process); the Versions Bid picker passes `{ switch: true }`, so a switch away
 * from an open snapshot reloads onto the picked bid (PHASE_40 §4 rule 2).
 */
export function activateDraftPrefix(prefix, panel = null, opts = {}) {
  const trimmed = String(prefix || "").trim().replace(/\/+$/, "");
  if (!isProcessableBidPrefix(trimmed)) return false;
  const host =
    panel ||
    (typeof document !== "undefined" ? document.getElementById("bid_panel") : null);
  const input = host?.querySelector?.(".bid-prefix-input");
  if (input) input.value = trimmed;
  const [, project, ...parts] = trimmed.split("/");
  setOpenBid({ prefix: trimmed, project, bid: parts.join("/") }, { keep: !opts.switch, panel: "versions" });
  return true;
}

/** Arm Versions Process wait after Upload & Process (or Retry) succeeds. */
function startVersionsProcessWait(prefix, runId = "") {
  const keyPrefix = String(prefix || "").trim();
  if (!keyPrefix) return;
  setProcessWaiting(true);
  try {
    eventBus.publish(TOPICS.VERSIONS_START_WAITING_POLL, {
      source: "upload_completion",
      keyPrefix,
      runId: String(runId || "").trim(),
    });
  } catch {
    /* Versions may not be mounted yet — atom still shows Waiting on Process */
  }
}

/**
 * Pure: status copy + optional primary CTA after `/v1/uploads/complete`.
 * @param {{
 *   publishChecked?: boolean,
 *   publishDispatched?: boolean|null,
 *   runId?: string,
 *   fileCount?: number,
 *   publishDetail?: string,
 *   publishStatus?: string,
 * }} [input]
 * @returns {{ text: string, kind: "live"|"mock"|"error", cta: null|{ id: string, label: string } }}
 */
export function uploadCompletionViewModel({
  publishChecked = false,
  publishDispatched = null,
  runId = "",
  fileCount = 0,
  publishDetail = "",
  publishStatus = "",
} = {}) {
  const run = String(runId || "").trim();
  const runPhrase = run ? `Governed run ${run} started.` : "";
  const detail = String(publishDetail || "").trim();
  const reason = String(publishStatus || "").trim();

  if (publishChecked && publishDispatched === false) {
    const inFlight = detail.includes("publish_in_flight");
    const timedOut =
      reason === "timeout" || /did not respond in time/i.test(detail);
    if (inFlight) return uploadInFlightView(runPhrase);
    return {
      text: [
        "Upload complete.",
        runPhrase,
        timedOut
          ? "Publishing failed because the backend publish service didn't respond in time. Files are saved — Retry request first. If it says a publish is already running, open Versions and wait."
          : `Publishing was NOT dispatched${detail ? ` (${detail})` : reason ? ` (${reason})` : ""} — re-try publish or contact an operator.`,
      ]
        .filter(Boolean)
        .join(" "),
      // Timeout = files already saved; warn + retry, not a dead-end hard error.
      kind: timedOut ? "mock" : "error",
      cta: { id: "process_now", label: RETRY_REPROCESS_LABEL },
    };
  }

  if (run || publishDispatched === true) {
    return {
      text: dryStartedWaitTicket(run),
      kind: "live",
      cta: { id: "open_versions", label: WAIT_TICKET_VERSIONS_LABEL },
    };
  }

  const n = Number(fileCount) || 0;
  return {
    text: uploadSavedNextReprocess(n),
    kind: "live",
    cta: { id: "process_now", label: REQUEST_REPROCESS_LABEL },
  };
}

/**
 * Paint status + a single primary next CTA into the upload panel.
 * @param {HTMLElement} statusEl
 * @param {HTMLElement|null} ctaHost
 * @param {ReturnType<typeof uploadCompletionViewModel>} model
 * @param {{
 *   onProcessNow?: () => void|Promise<void>,
 *   document?: Document,
 * }} [handlers]
 */
export function paintUploadCompletion(statusEl, ctaHost, model, handlers = {}) {
  if (statusEl && model) {
    statusEl.textContent = tr(model.text);
    statusEl.className = `bid-status bid-status-${model.kind}`;
  }
  if (!ctaHost) return;
  ctaHost.replaceChildren();
  const cta = model && model.cta;
  if (!cta) return;

  const doc = handlers.document || ctaHost.ownerDocument || document;
  const row = doc.createElement("div");
  row.className = "bid-upload-next";
  row.dataset.uploadNext = cta.id;
  row.setAttribute("style", "margin:6px 0 8px");

  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "bid-upload-btn bid-upload-next-btn";
  btn.dataset.uploadNextCta = cta.id;
  btn.textContent = tr(cta.label);
  btn.addEventListener("click", () => {
    try {
      if (cta.id === "process_now" && typeof handlers.onProcessNow === "function") {
        void handlers.onProcessNow();
        return;
      }
      if (cta.id === "open_versions" || cta.id === "open_platform_command") {
        eventBus.publish("request:set_stage", {
          stage: "bring_in",
          source: "upload_completion",
        });
        eventBus.publish("request:open_panel", {
          id: "versions",
          source: "upload_completion",
        });
        return;
      }
      if (cta.id === "open_governance") {
        eventBus.publish("request:open_panel", { id: "ea", source: "upload_completion" });
        return;
      }
      if (cta.id === "open_all_ingest") {
        // All-Ingest is spine Box B (not a drawer id) — switch stage + open Files.
        eventBus.publish("request:set_stage", {
          stage: "bring_in",
          source: "upload_completion",
        });
        eventBus.publish("request:open_panel", {
          id: "files",
          source: "upload_completion",
        });
      }
    } catch {
      /* CTA is best-effort */
    }
  });
  row.appendChild(btn);
  if (cta.id === "process_now" || cta.id === "open_versions") {
    const hint = doc.createElement("div");
    hint.className = "bid-upload-next-hint";
    hint.setAttribute("style", "font-size:var(--lux-fs-xs, 0.8rem);line-height:1.4;opacity:0.85;margin-top:4px");
    hint.textContent = tr(
      cta.id === "open_versions"
        ? DRY_STARTED_WAIT_HINT
        : DRY_STARTED_WAIT_HINT,
    );
    row.appendChild(hint);
  }
  ctaHost.appendChild(row);
}

/**
 * Apply post-upload status + Process-now CTA (no re-upload required).
 * @param {object} opts
 * @param {HTMLElement} opts.statusEl
 * @param {HTMLElement} opts.ctaHost
 * @param {object|null} opts.doneBody
 * @param {boolean} opts.publishChecked
 * @param {number} opts.fileCount
 * @param {string} opts.prefix
 * @param {HTMLInputElement} [opts.publishCb]
 * @param {(prefix:string, files:unknown[], publish:boolean, sessionId?:string)=>Promise<object>} opts.notifyComplete
 * @param {() => string} [opts.getWorkspaceSessionId]
 * @param {(runId:string, prefix:string)=>void} [opts.onOrchestratorStarted]
 * @param {(model: ReturnType<typeof uploadCompletionViewModel>) => void} [opts.onModelChange]
 */
export function applyUploadCompletion({
  statusEl,
  ctaHost,
  doneBody,
  publishChecked,
  fileCount,
  prefix,
  publishCb,
  notifyComplete,
  getWorkspaceSessionId,
  onOrchestratorStarted,
  onModelChange,
}) {
  const visibleName =
    typeof document !== "undefined"
      ? document.getElementById("bid_panel")?.querySelector(".bid-prefix-input")?.value
      : "";
  const claim = lateResponseMayClaimNamedBid(prefix, visibleName);
  // Files already persisted (`/v1/uploads/complete`). Select the named draft
  // so the Tuesday rail GET is not skipped. Identity only — not Open.
  // A different name typed while this request was in flight stays.
  if (claim) activateDraftPrefix(prefix);
  const runId = String(doneBody?.orchestrator?.run_id || "").trim();
  const model = uploadCompletionViewModel({
    publishChecked,
    publishDispatched: doneBody?.publish_dispatched,
    runId,
    fileCount,
    publishDetail: doneBody?.publish?.detail,
    publishStatus: doneBody?.publish?.status,
  });

  const sessionId = () =>
    typeof getWorkspaceSessionId === "function" ? String(getWorkspaceSessionId() || "") : "";

  const emitModel = (next) => {
    if (typeof onModelChange === "function") {
      try {
        onModelChange(next);
      } catch {
        /* sticky banner sync is best-effort */
      }
    }
  };

  if (!claim) {
    const text = tr("Files stayed on {prefix}. The bid name on screen was kept.").replace(
      "{prefix}",
      String(prefix || "").trim(),
    );
    if (statusEl) {
      statusEl.textContent = text;
      statusEl.className = "bid-status bid-status-live";
    }
    if (ctaHost) ctaHost.replaceChildren();
    const kept = { text, kind: "live", cta: null };
    emitModel(kept);
    if (publishChecked && (doneBody?.publish_dispatched === true || runId)) {
      startVersionsProcessWait(prefix, runId);
    }
    return kept;
  }

  const paint = (body, checked) => {
    const next = uploadCompletionViewModel({
      publishChecked: checked,
      publishDispatched: body?.publish_dispatched,
      runId: String(body?.orchestrator?.run_id || "").trim(),
      fileCount,
      publishDetail: body?.publish?.detail,
      publishStatus: body?.publish?.status,
    });
    paintUploadCompletion(statusEl, ctaHost, next, {
      onProcessNow: async () => {
        if (publishCb) publishCb.checked = true;
        try {
          const again = await notifyComplete(prefix, [], true, sessionId());
          const againRun = String(again?.orchestrator?.run_id || "").trim();
          if (againRun && typeof onOrchestratorStarted === "function") {
            try {
              onOrchestratorStarted(againRun, prefix);
            } catch {
              /* best-effort */
            }
          }
          paint(again, true);
        } catch (err) {
          if (isPublishInFlightError(err)) {
            paint(occupancyCompleteBody({}), true);
            return;
          }
          statusEl.textContent = friendlyErrorLine(err, { action: "starting publish" });
          statusEl.className = "bid-status bid-status-error";
        }
      },
    });
    emitModel(next);
    // Keep Processing… until a new openable lands — do not rely on
    // onOrchestratorStarted alone (missing when run_id is empty).
    if (
      checked &&
      (body?.publish_dispatched === true ||
        String(body?.orchestrator?.run_id || "").trim())
    ) {
      startVersionsProcessWait(
        prefix,
        String(body?.orchestrator?.run_id || "").trim(),
      );
    }
  };

  paint(doneBody, publishChecked);
  return model;
}
