/**
 * A pulled bid's card says what Process is doing (field 2026-10-21).
 *
 * After a SharePoint pull the gateway starts a check on its own (sharepoint_after_pull →
 * files_arrived). The card still read "Pulled — not processed yet", so people pressed
 * Request reprocess again and waited on nothing. This reads the bid's own check runs
 * (GET /v1/runtime/dryrun/{prefix}, already used for recovery) and names the newest one.
 * An unreadable check offers Refresh; nothing is invented.
 */
import { extractionSentence } from "./extraction_sentence.js";
import { livePulledLine, livePulledReading } from "./pulled_check_label.js";
import { pullProcessStageLine } from "./pull_process_stages.js";
import { outcomeReading, outcomeReason, readPulledOutcome } from "./pulled_process_outcome.js";
import { isBidMoved } from "./gateway/client.js";
import { liveOpenBid } from "./live_open_bid.js";
import { listDryRuns } from "./runtime_dryrun_client.js";
import { processNextPointer } from "./process_next_pointer.js";
import { lastCheckSeconds, processWaitEvidence } from "./process_wait_evidence.js";
import { processFailureLine } from "./process_failure_words.js";

const RUN_TIME = /^dry-(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/;
const PULL_STAMP_SLACK_MS = 2 * 60_000;

export function startedAt(runId) {
  const m = RUN_TIME.exec(String(runId || ""));
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : NaN;
}

// The receipt is rewritten right after the auto-start returns, so the run it started can be a little older than its ts.
function runIsHistory(outcome, runs, newestAt) {
  const pulledAt = Date.parse(outcome.pulledAt || "");
  if (!Number.isFinite(pulledAt) || !Number.isFinite(newestAt)) return false;
  if (outcome.runId && runs.some((r) => r.run_id === outcome.runId)) return false;
  return newestAt < pulledAt - PULL_STAMP_SLACK_MS;
}

/**
 * The newest check on this bid: running · quick_ready · finished · failed · none · unread.
 * @param {string} prefix
 * @param {{ list?: Function, readPulled?: Function, now?: () => number }} [opts]
 */
export async function readPulledProcess(prefix, opts = {}) {
  const list = typeof opts.list === "function" ? opts.list : listDryRuns;
  const readPulled = typeof opts.readPulled === "function" ? opts.readPulled : readPulledOutcome;
  const getOpenBid = typeof opts.getOpenBid === "function" ? opts.getOpenBid : liveOpenBid;
  const now = typeof opts.now === "function" ? opts.now() : Date.now();
  let body;
  try {
    body = await list(prefix);
  } catch {
    return { state: "unread" };
  }
  const runs = Array.isArray(body?.runs) ? body.runs.filter((r) => r && r.run_id) : null;
  if (!runs) return { state: "unread" };
  let outcome = null;
  try {
    const receipt = await readPulled(prefix, { getOpenBid });
    const live = livePulledReading(receipt, now);
    if (live) {
      const seconds = lastCheckSeconds(runs, live.runId);
      return seconds == null ? live : { ...live, lastCheckSeconds: seconds };
    }
    outcome = outcomeReading(receipt);
  } catch (err) {
    if (isBidMoved(err)) return null;
    return { state: "unread" };
  }
  if (!runs.length) return outcome || { state: "none" };
  const ordered = [...runs].sort((a, b) => String(b.run_id).localeCompare(String(a.run_id)));
  if (outcome && runIsHistory(outcome, runs, startedAt(ordered[0].run_id))) return outcome;
  // The newest *check* is a full run — a finished quick review on top of a
  // still-running check is quick_ready, never "Check finished".
  const newest = ordered.find((r) => r?.manifest?.depth !== "quick") || ordered[0];
  const man = newest.manifest && typeof newest.manifest === "object" ? newest.manifest : null;
  const at = startedAt(newest.run_id);
  const minutes = Number.isFinite(at) ? Math.max(0, Math.round((now - at) / 60_000)) : null;
  if (!man || !man.finished) {
    // BS-1: a finished quick pass of this full run is a review a person can open now.
    const quick = runs.find((r) => r.manifest?.depth === "quick" && r.manifest?.full_run_id === newest.run_id);
    if (quick?.manifest?.finished && String(quick.manifest.exit_status) === "0") {
      return { state: "quick_ready", runId: newest.run_id, quickRunId: quick.run_id, minutes };
    }
    const seconds = lastCheckSeconds(runs, newest.run_id);
    return { state: "running", runId: newest.run_id, minutes, ...(seconds == null ? {} : { lastCheckSeconds: seconds }) };
  }
  if (String(man.exit_status) === "0") {
    return {
      state: "finished",
      runId: newest.run_id,
      // Published manifests keep their own compute run ids, so the only honest
      // link back to this check is time: its version lands at/after the run start.
      notBefore: Number.isFinite(at) ? new Date(at).toISOString() : "",
      extractionLine: extractionSentence({
        outcomes: man.file_outcomes,
        parts: man.part_count,
        intent: man.intent_count,
      }),
    };
  }
  const failureCode = String(man.original_failure || man.write_error || "").trim();
  return {
    state: "failed",
    runId: newest.run_id,
    exit: man.exit_status,
    ...(failureCode ? { failureCode } : {}),
  };
}

/**
 * Paint that reading onto a pulled card's note and button.
 * @param {{ note: HTMLElement, button: HTMLButtonElement, reading: object, tr: Function }} ctx
 * @returns {"wait"|"open_quick"|"approve"|"open"|"reprocess"|"refresh"|null} the button's new job, or null when unchanged.
 *   "approve" opens Platform Command to watch the runtime publish; "open"
 *   reloads Versions and opens the finished check's published version.
 *   R2′: the machine publishes a clean run; the ticket is the human bypass.
 */
export function paintPulledProcess({ note, button, reading, tr, label, bid }) {
  const t = typeof tr === "function" ? tr : (s) => s;
  if (!note || !button || !reading) return null;
  const pulled = t("Pulled · {bid}").replace("{bid}", String(bid || ""));
  const stageLine = pullProcessStageLine(reading, t);
  const staged = (text) => (stageLine ? `${stageLine} · ${text}` : text);
  if (reading.state === "unread" || reading.state === "none") {
    const unread = reading.state === "unread";
    note.textContent = unread
      ? t("Check status could not be read — Refresh to try again.")
      : t("No check was started — Request reprocess to check these files.");
    if (label) label.textContent = `${pulled} · ${note.textContent}`;
    button.textContent = unread ? t("Refresh") : t("Request reprocess");
    button.disabled = false;
    button.setAttribute("aria-busy", "false");
    return unread ? "refresh" : "reprocess";
  }
  if (reading.state === "queued" || reading.state === "running") {
    if ("elapsed" in reading) {
      note.textContent = livePulledLine(reading, bid, t);
      if (label) label.textContent = note.textContent;
      button.textContent = t("Checking…");
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
      return "wait";
    }
    const ago = reading.minutes == null ? "" : ` (${t("started {n} min ago").replace("{n}", String(reading.minutes))})`;
    note.textContent = staged(`${t("Process started on its own after the pull — checking the files")}${ago}. ${t("This card updates by itself.")} ${processWaitEvidence(reading, t)}`);
    if (label && bid) label.textContent = `${pulled} · ${t("Checking…")}`;
    button.textContent = t("Checking…");
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    return "wait";
  }
  if (reading.state === "quick_ready") {
    note.textContent = staged(`${t("Quick review ready: drawings' text and spreadsheets are read. Scanned pages are still being read")}. ${t("This card updates by itself.")}`);
    if (label && bid) label.textContent = `${pulled} · ${t("Quick review ready")}`;
    button.textContent = t("Open quick review →");
    button.disabled = false;
    button.setAttribute("aria-busy", "false");
    return "open_quick";
  }
  if (reading.state === "finished") {
    const line = String(reading.extractionLine || "").trim();
    const base = t("Check finished — the runtime publishes this version itself. Hold or Approve on Platform Command is your bypass.");
    const prior = String(note.textContent || "");
    if (label && bid) {
      label.textContent = t("Check finished · {bid}. The runtime publishes this version itself.").replace("{bid}", bid);
    }
    if (line) note.textContent = `${base} ${line}`;
    else if (!/extracted|Platform Command/.test(prior)) note.textContent = base;
    button.textContent = t("Open this version →");
    button.disabled = false;
    button.setAttribute("aria-busy", "false");
    return "open";
  }
  if (reading.state === "failed") {
    const codeOrExit =
      reading.failureCode ||
      (reading.exit != null && reading.exit !== "" ? `exit_${reading.exit}` : "");
    const words = processFailureLine(codeOrExit);
    note.textContent = `${t(words)} ${t("Request reprocess to try again.")}`;
    if (reading.detail) note.textContent = `${reading.detail}. ${t("Check failed — Request reprocess to try again.")}`;
    if (label && bid) label.textContent = `${pulled} · ${t("Check stopped")}`;
    // The click reprocesses — the label must name that, whatever face it wore.
    button.textContent = t("Request reprocess");
    button.disabled = false;
    button.setAttribute("aria-busy", "false");
    return "reprocess";
  }
  if (reading.state === "auto_queued") {
    note.textContent = `${t("Pulled")} · ${t("Auto-check queued — or click Request reprocess")}`;
    if (label && bid) label.textContent = `${pulled} · ${t("Auto-check queued")}`;
    button.textContent = t("Request reprocess");
    button.disabled = false;
    button.setAttribute("aria-busy", "false");
    return "reprocess";
  }
  if (reading.state === "auto_not_started") {
    note.textContent = `${t("Pulled")} · ${t("Auto-check did not start ({reason}) — click Request reprocess").replace(
      "{reason}",
      outcomeReason(reading, t),
    )}`;
    if (label && bid) label.textContent = `${pulled} · ${t("Auto-check did not start")}`;
    button.textContent = t("Request reprocess");
    button.disabled = false;
    button.setAttribute("aria-busy", "false");
    return "reprocess";
  }
  return null;
}

export function newestReadingStatus(reading, tr) {
  const t = typeof tr === "function" ? tr : (s) => s;
  if (reading?.state === "running") {
    return {
      text: `${t("Process started on its own after the pull — checking the files")}. ${t("This card updates by itself.")}`,
      cls: "versions-status-ok",
      pathwayId: processNextPointer("versions", "running").panelId,
      actionLabel: processNextPointer("versions", "running").button,
      useRowButton: false,
    };
  }
  if (reading?.state === "quick_ready") {
    return {
      text: `${t("Quick review ready: drawings' text and spreadsheets are read. Scanned pages are still being read")}.`,
      cls: "versions-status-ok",
      pathwayId: "",
      actionLabel: "Open quick review →",
      useRowButton: true,
    };
  }
  if (reading?.state === "finished") {
    return {
      text: t("Check finished — the runtime publishes this version itself. Hold or Approve on Platform Command is your bypass."),
      cls: "versions-status-ok",
      pathwayId: "",
      actionLabel: "Open this version →",
      useRowButton: true,
    };
  }
  return null;
}
