/**
 * Versions Process start — `publish_in_flight` is occupancy, not a failure.
 *
 * Production dry runs can occupy the runner for hours (`luxos` ~2,765 pages).
 * POST /v1/runtime/dryrun then 409s `publish_in_flight`. Painting that as
 * "Process failed" + `noteTurnFailure` lied (the ticket is live) and counted
 * occupancy as `integration_fail:process_*`. Chat already names the same
 * occupancy; this leaf is the Versions face.
 *
 * Pathway stays Platform Command (ticket + Open). Never invent yield.
 * Wait stays armed — a run is in flight; clearing it dropped the snapshot poll.
 */

import * as eventBus from "./event_bus.js";
import { tr } from "./i18n.js";
import { processNextPointer } from "./process_next_pointer.js";
import { announceProcessExtract } from "./process_complete_refresh.js";
import { loadProcessWait } from "./process_wait_persist.js";
import { recoverAcceptedRun } from "./process_run_recover.js";
import {
  applyDryRunAcceptChrome,
  isSandboxProcessBody,
  markRunnerOccupied,
  processStartFailureView,
  receiptProcessAffordance,
} from "./versions_process_ux.js";

/** Field 2026-10-21: the browser's own deadline says "signal timed out" (TimeoutError), not "aborted". */
export function isClientTimeout(err) {
  const name = String(err?.name || "");
  return name === "TimeoutError" || name === "AbortError" || /signal timed out|timed out/i.test(String(err?.message || ""));
}

export function processStartHttpStatus(err) {
  const status = Number(err?.status);
  if (status > 0) return status;
  return Number(String(err?.message || err || "").match(/\bHTTP (\d{3})\b/)?.[1] || 0);
}

/** What the card says when the answer never came back: the check may well be running. */
export const PROCESS_ANSWER_LATE =
  "The server took too long to answer. Your check may still be running — wait a minute, then refresh Versions before asking again.";

function _responseLost(err) {
  const msg = String(err?.message || err || "");
  return isClientTimeout(err) || /failed to fetch|networkerror|load failed|network ?error|aborted|the operation was aborted/i.test(msg);
}

function _processActionDoor(opts, pointer, datasetKey) {
  const note = opts.note;
  const doc = note?.ownerDocument;
  const selector =
    datasetKey === "processOpenDoor" ? "[data-process-open-door]" : "[data-process-watch-door]";
  if (!note || !doc || !note.parentNode || note.parentElement?.querySelector(selector)) return;
  const door = doc.createElement("button");
  door.type = "button";
  door.className = "versions-process-approve-door";
  door.dataset[datasetKey] = "1";
  door.textContent = tr(pointer.button);
  door.addEventListener("click", () => {
    eventBus.publish("request:open_panel", {
      id: pointer.panelId,
      prefix: opts.prefix,
    });
  });
  note.after(door);
}

/**
 * The POST may have been accepted after the browser dropped the body.
 * Read the server receipt. Do not POST again.
 */
async function _recoverLostRun(opts, err) {
  if (!_responseLost(err)) return null;
  const recover = typeof opts.recoverAcceptedRun === "function" ? opts.recoverAcceptedRun : recoverAcceptedRun;
  const pending = loadProcessWait();
  let found = null;
  try {
    found = await recover(opts.prefix, { afterMs: pending?.at || 0 });
  } catch {
    found = null;
  }
  if (found?.unread) {
    const next = processNextPointer("versions", "unknown");
    const text = tr(next.message);
    const waitPrefix = String(opts.processWait?.prefix?.() || "").trim();
    const ownsWait = !waitPrefix || waitPrefix === String(opts.prefix || "").trim();
    if (ownsWait) {
      opts.processWait?.setServerPhase?.("unknown");
      try {
        opts.waitingPoll?.stop?.();
      } catch {
        /* poll stop is best-effort */
      }
    }
    const here = typeof opts.stillViewing === "function" ? Boolean(opts.stillViewing()) : true;
    if (!here) return { applied: false, unread: true, recovered: false, kind: "unknown", liveOpen: false };
    if (opts.processBtn) {
      opts.processBtn.disabled = false;
      opts.processBtn.setAttribute("aria-busy", "false");
    }
    if (opts.note) opts.note.textContent = text;
    opts.setStatus?.(text, "versions-status-error", next.panelId, next.button);
    return { applied: true, unread: true, recovered: false, kind: "unknown", liveOpen: false };
  }
  if (!found?.runId) return null;
  const runId = found.runId;
  try {
    opts.setRunId?.(opts.prefix, runId);
  } catch {
    /* run id paint is best-effort */
  }
  try {
    await opts.arm?.({ runId, expectRunId: runId, adoptSelection: false });
  } catch {
    /* arm is best-effort */
  }
  const still = () => (typeof opts.stillViewing === "function" ? Boolean(opts.stillViewing()) : true);
  const here = still();
  if (!here) return { applied: false, runId, recovered: true, kind: found.kind, liveOpen: false };
  if (found.kind === "completed") {
    applyDryRunAcceptChrome({
      processBtn: opts.processBtn,
      note: opts.note,
      setStatus: opts.setStatus,
      tr: typeof opts.tr === "function" ? opts.tr : (s) => s,
      processWait: opts.processWait,
      setProcessWaiting: opts.setProcessWaiting,
      waitingPoll: opts.waitingPoll,
    });
    return { applied: true, runId, recovered: true, kind: "completed", liveOpen: false };
  }
  if (found.kind === "dry-run") {
    return { applied: true, runId, recovered: true, kind: "dry-run", liveOpen: false, inFlight: true };
  }
  if (found.kind === "partial") {
    const text = tr(
      "The check finished incomplete. The last version you can open stays current.",
    );
    try {
      opts.processWait?.clear?.();
      opts.setProcessWaiting?.(false);
      opts.waitingPoll?.stop?.();
    } catch {
      /* the partial line still paints */
    }
    if (opts.processBtn) {
      opts.processBtn.disabled = false;
      opts.processBtn.setAttribute("aria-busy", "false");
    }
    if (opts.note) opts.note.textContent = text;
    const next = processNextPointer("versions", "failed");
    opts.setStatus?.(text, "versions-status-warn", next.panelId, next.button);
    return { applied: true, runId, recovered: true, kind: "partial", liveOpen: false };
  }
  applyProcessStartOutcome(processStartOutcomeView({ detail: found.kind }), {
    processBtn: opts.processBtn,
    note: opts.note,
    setStatus: opts.setStatus,
    tr: typeof opts.tr === "function" ? opts.tr : (s) => s,
    processWait: opts.processWait,
    setProcessWaiting: opts.setProcessWaiting,
    waitingPoll: opts.waitingPoll,
  });
  return { applied: true, runId, recovered: true, kind: found.kind, liveOpen: false };
}

function _blob(opts = {}) {
  const detail = String(opts.detail || "").trim();
  const err = opts.error;
  const errMsg =
    err == null
      ? ""
      : String(typeof err === "string" ? err : err?.message || err).trim();
  return `${detail} ${errMsg}`;
}

export function isPublishInFlight(opts = {}) {
  return _blob(opts).includes("publish_in_flight");
}

export function processInFlightView() {
  return {
    kind: "in_flight",
    note: tr("Check running."),
    buttonLabel: tr("Checking…"),
    statusText: tr(processNextPointer("versions", "running").message),
    statusCls: "versions-status-ok",
    pathwayId: processNextPointer("versions", "running").panelId,
    actionLabel: processNextPointer("versions", "running").button,
    disease: "",
  };
}

export function processQueuedView(operationId) {
  const operation = String(operationId || "").trim().slice(0, 8) || "not read";
  const text = tr("Check queued (#{op}) — waiting for a runner slot.").replace("{op}", operation);
  return {
    kind: "in_flight",
    note: text,
    statusText: text,
    buttonLabel: tr("Checking…"),
    statusCls: "versions-status-ok",
    pathwayId: processNextPointer("versions", "queued").panelId,
    actionLabel: tr(processNextPointer("versions", "queued").button),
  };
}

/** Panel entry: occupancy vs real start failure (`noteTurnFailure` only on failure). */
/** The answer came back too late to read: say so, keep the wait and the poll (never "failed"). */
export function processLateView() {
  return {
    kind: "in_flight",
    note: PROCESS_ANSWER_LATE,
    buttonLabel: "Checking…",
    statusText: PROCESS_ANSWER_LATE,
    statusCls: "versions-status-ok",
    pathwayId: processNextPointer("versions", "running").panelId,
    actionLabel: processNextPointer("versions", "running").button,
  };
}

export function processStartOutcomeView(opts = {}) {
  if (isPublishInFlight(opts)) return processInFlightView();
  const status = opts.error != null ? processStartHttpStatus(opts.error) : 0;
  if (status === 401 || status === 403 || status === 503) {
    const msg = String(opts.error?.message || opts.error || opts.detail || "").trim();
    const error = new RegExp(`\\bHTTP ${status}\\b`).test(msg)
      ? opts.error
      : new Error(`HTTP ${status}: ${msg}`);
    const base = processStartFailureView({ ...opts, error });
    let text;
    let pathwayId = "chat";
    let statusCls = base.statusCls;
    if (status === 401) {
      text = tr(
        "Process did not start — the gateway did not accept your sign-in (HTTP 401). Sign in again, then Request reprocess.",
      );
    } else if (status === 403) {
      text = tr(
        "Process did not start — your role on this project cannot start a check (HTTP 403). Sign in with an account that has the operator role, or ask an admin to grant it.",
      );
    } else {
      pathwayId = processNextPointer("versions", "failed").panelId;
      statusCls = "versions-status-warn";
      text =
        base.disease === "deploy_draining"
          ? tr(base.statusText)
          : tr(
              "Process did not start — the runner is unavailable right now (HTTP 503). Try again in a minute with Request reprocess.",
            );
    }
    return {
      kind: "failure",
      ...base,
      note: text,
      statusText: text,
      buttonLabel: tr("Request reprocess"),
      pathwayId,
      statusCls,
    };
  }
  return { kind: "failure", ...processStartFailureView(opts) };
}

/**
 * Paint start outcome. Occupancy keeps the Process wait; failure clears it
 * (same as the old inline refuse / catch blocks).
 */
export function applyProcessStartOutcome(outcome, ctx = {}) {
  const view = outcome && typeof outcome === "object" ? outcome : processStartFailureView({});
  const kind = view.kind === "in_flight" ? "in_flight" : "failure";
  if (kind === "failure") {
    try {
      ctx.processWait?.clear?.();
    } catch {
      /* clear is best-effort */
    }
    try {
      ctx.setProcessWaiting?.(false);
    } catch {
      /* atom write is best-effort */
    }
    try {
      ctx.waitingPoll?.stop?.();
    } catch {
      /* poll stop is best-effort */
    }
  }
  const tr_ = typeof ctx.tr === "function" ? ctx.tr : (s) => s;
  const btn = ctx.processBtn;
  if (btn) {
    btn.disabled = false;
    btn.textContent = tr_(view.buttonLabel);
    btn.setAttribute("aria-busy", kind === "in_flight" ? "true" : "false");
  }
  if (ctx.note) ctx.note.textContent = tr_(view.note);
  ctx.setStatus?.(tr_(view.statusText), view.statusCls, view.pathwayId, view.actionLabel ? tr_(view.actionLabel) : "");
  return kind;
}

/**
 * Finish a Versions Process click on the bid it started on.
 * A switch away keeps the request on that prefix and does not paint the bid now showing.
 * @param {{
 *   prefix: string,
 *   stillViewing?: () => boolean,
 *   arm?: (opts?: object) => Promise<unknown>,
 *   notifyComplete: Function,
 *   setRunId?: Function,
 *   loadVersions?: () => Promise<unknown>,
 *   setStatus?: Function,
 *   tr?: Function,
 *   processBtn?: HTMLButtonElement,
 *   note?: HTMLElement,
 *   processWait?: object,
 *   setProcessWaiting?: Function,
 *   waitingPoll?: object,
 *   queuedStatus: string,
 *   runningStatus: string,
 * }} opts
 */
export async function runVersionsProcessClick(opts) {
  const tr_ = typeof opts.tr === "function" ? opts.tr : (s) => s;
  const still = () => (typeof opts.stillViewing === "function" ? Boolean(opts.stillViewing()) : true);
  const chrome = {
    processBtn: opts.processBtn,
    note: opts.note,
    setStatus: opts.setStatus,
    tr: tr_,
    prefix: opts.prefix,
    processWait: opts.processWait,
    setProcessWaiting: opts.setProcessWaiting,
    waitingPoll: opts.waitingPoll,
  };
  try {
    // No list rebuild and no poll until the publish answer is known.
    // A rebuild detaches the clicked button. A poll tick was replacing
    // the dry-run sentence with the receipt line.
    await opts.arm?.({ adoptSelection: still(), paint: false, poll: false });
    if (still()) opts.setStatus?.(opts.queuedStatus, "versions-status-ok");
    const body = await opts.notifyComplete(opts.prefix, [], true);
    const runId = String(body?.orchestrator?.run_id || "").trim();
    if (runId) opts.setRunId?.(opts.prefix, runId);
    const here = still();
    if (!here) {
      if (runId) void opts.arm?.({ runId, adoptSelection: false, paint: false, poll: false });
      return { applied: false, runId };
    }
    // A dry-run 409 returns reprocess:true. Occupancy is not a sandbox accept.
    const detail = String(body?.publish?.detail || body?.publish?.status || "").trim();
    const queueRunningWithoutRun =
      !runId && body?.queue_state === "running" && Boolean(body?.operation_id);
    if (isPublishInFlight({ detail }) && !queueRunningWithoutRun) {
      markRunnerOccupied(opts.prefix);
      if (runId) void opts.arm?.({ runId, adoptSelection: false, paint: false, poll: true });
      applyProcessStartOutcome(processStartOutcomeView({ detail }), chrome);
      return { applied: true, runId, inFlight: true };
    }
    if (body?.refused === true) {
      applyProcessStartOutcome(
        processStartOutcomeView({
          detail: String(body?.publish?.detail || body?.publish?.status || "").trim(),
        }),
        chrome,
      );
      return { applied: true, runId, refused: true };
    }
    if (body?.queued === true) {
      opts.waitingPoll?.start?.();
      applyProcessStartOutcome(processQueuedView(body.operation_id), chrome);
      _processActionDoor(chrome, processNextPointer("versions", "queued"), "processWatchDoor");
      return { applied: true, queued: true, operationId: body.operation_id, runId };
    }
    if (!runId && body?.queue_state === "running" && body?.operation_id) {
      markRunnerOccupied(opts.prefix);
      opts.waitingPoll?.start?.();
      applyProcessStartOutcome(processInFlightView(), chrome);
      return { applied: true, inFlight: true, operationId: body.operation_id, runId };
    }
    // Same stored inputs: the server did not start Process again.
    if (body?.idempotent_replay === true) {
      try {
        opts.processWait?.clear?.();
      } catch {
        /* wait clear is best-effort */
      }
      try {
        opts.setProcessWaiting?.(false);
      } catch {
        /* atom write is best-effort */
      }
      try {
        opts.waitingPoll?.stop?.();
      } catch {
        /* poll stop is best-effort */
      }
      const bid = String(opts.prefix || "").split("/").filter(Boolean).pop() || "not read";
      const shown = tr("Check {run} already finished for {bid}. It did not start again. The stored files stay.")
        .split("{run}")
        .join(runId || "not read")
        .split("{bid}")
        .join(bid);
      const next = tr(processNextPointer("versions", "finished").message);
      const replayNote = `${shown} ${next}`;
      if (opts.processBtn) {
        opts.processBtn.disabled = false;
        opts.processBtn.textContent = tr("Open this version →");
        opts.processBtn.dataset.versionsReplayOpen = "1";
        opts.processBtn.dataset.versionsReplayRunId = runId;
        opts.processBtn.setAttribute("aria-busy", "false");
      }
      if (opts.note) opts.note.textContent = replayNote;
      opts.setStatus?.(replayNote, "versions-status-ok");
      _processActionDoor(opts, processNextPointer("versions", "finished"), "processOpenDoor");
      return { applied: true, replay: true, runId };
    }
    if (isSandboxProcessBody(body, runId)) {
      // Name the accepted check before the chrome clears the wait, so a reload finds it and never posts again.
      if (runId) await opts.arm?.({ runId, adoptSelection: false, paint: false, poll: false });
      applyDryRunAcceptChrome(chrome);
      _processActionDoor(chrome, processNextPointer("versions", "running"), "processWatchDoor");
      // The poll is what used to publish this. A sandbox accept stops that poll, so say it here.
      announceProcessExtract(eventBus, { prefix: opts.prefix });
      return { applied: true, runId, dry: true };
    }
    if (body?.publish_dispatched === false) {
      applyProcessStartOutcome(
        processStartOutcomeView({
          detail: String(body?.publish?.detail || body?.publish?.status || "").trim(),
        }),
        chrome,
      );
      return { applied: true, runId, refused: true };
    }
    if (runId) void opts.arm?.({ runId, adoptSelection: false, paint: false, poll: true });
    else opts.waitingPoll?.start?.();
    const running = receiptProcessAffordance({ phase: "running" });
    if (opts.processBtn) {
      opts.processBtn.disabled = running.disabled;
      opts.processBtn.textContent = tr_(running.buttonLabel);
      opts.processBtn.setAttribute("aria-busy", "true");
    }
    if (opts.note) opts.note.textContent = tr_(running.note);
    opts.setStatus?.(opts.runningStatus, "versions-status-ok");
    await opts.loadVersions?.();
    return { applied: true, runId };
  } catch (err) {
    const answered = [401, 403, 503].includes(processStartHttpStatus(err));
    const recovered = answered ? null : await _recoverLostRun(opts, err);
    if (recovered) return recovered;
    if (!answered && isClientTimeout(err)) {
      // No accepted run found yet: a late answer is not a failed check. Keep watching the list.
      if (still()) applyProcessStartOutcome(processLateView(), chrome);
      opts.waitingPoll?.start?.();
      return { applied: still(), late: true };
    }
    if (!still()) {
      applyProcessStartOutcome(processStartOutcomeView({ error: err }), {
        processWait: opts.processWait,
        setProcessWaiting: opts.setProcessWaiting,
        waitingPoll: opts.waitingPoll,
        tr: tr_,
      });
      return { applied: false, error: err };
    }
    applyProcessStartOutcome(processStartOutcomeView({ error: err }), chrome);
    return { applied: true, error: err };
  }
}
