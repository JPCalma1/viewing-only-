/**
 * Versions Process affordance — keep Process-in-flight honest.
 *
 * After "Request reprocess", loadVersions re-renders receipt rows. Without
 * an explicit waiting state, the status snaps back to "Stored — needs Process"
 * and the button looks dead (employee report: click does nothing).
 *
 * Also: when the bid *already* has an older openable snapshot, the waiting
 * poll used to stop on the first refresh (hasOpenable===true). Track the
 * baseline run ids so we wait for a *new* openable after Process.
 *
 * Phases (honest status — never auto-Open / never auto-Go):
 *   idle → queued → running → failed | ready
 */

import { parseBidPrefixForViewer } from "./versions_bid_helpers.js";
import { versionRowPrefix } from "./versions_openable.js";
import { peekPdfNotesStagedServer, takePdfNotesStaged } from "./rcd_pdf_notes_pull.js";
import { peekNewPullStagedServer, takeNewPullStagedServer } from "./new_pull_staged.js";
import { lastIngestEtl } from "./loop_context_client.js";
import { processExtractWrittenLine } from "./process_complete_refresh.js";
import { noteTurnFailure } from "./turn_failed_face.js";
import { REQUEST_REPROCESS_LABEL, RETRY_REPROCESS_LABEL } from "./process_vocabulary.js";
import { processNextPointer } from "./process_next_pointer.js";

/** @typedef {"idle"|"queued"|"running"|"failed"|"ready"} ProcessPhase */

/**
 * @param {{ waiting?: boolean, phase?: ProcessPhase, errorMessage?: string }} opts
 * @returns {ProcessPhase}
 */
export function resolveProcessPhase(opts = {}) {
  const raw = String(opts.phase || "").trim().toLowerCase();
  if (raw === "queued" || raw === "running" || raw === "failed" || raw === "ready" || raw === "idle") {
    return /** @type {ProcessPhase} */ (raw);
  }
  return opts.waiting ? "running" : "idle";
}

/**
 * Leftover `_bid_manifest.jsonl` receipts after an openable exists (or after
 * Open) must not re-lock Process as the next move. Field UAT 2026-09-03:
 * operator already processed + Opened; Versions still said Process to publish.
 * Process again only after a new Pull — never a second Process for leftover.
 * A server transfer (PDF notes · vendor CSV · STEP · CAD) is that new Pull —
 * leftover lifts so Process can extract. Local queue still uses Add Files
 * Upload & Process.
 *
 * Newest-first list. A receipt with no openable above it has not been processed yet.
 * @param {Array<{ manifestKey?: string }>} versions
 * @param {number} index
 * @param {(manifestKey: string, row: object) => boolean} isOpenable
 */
export function receiptIsNewWork(versions, index, isOpenable) {
  if (!Array.isArray(versions) || index < 0) return false;
  const mine = versionRowPrefix(versions[index]);
  for (let i = 0; i < index; i += 1) {
    const row = versions[i];
    if (!(row && isOpenable(row.manifestKey || "", row))) continue;
    const other = versionRowPrefix(row);
    if (mine && other && mine !== other) continue;
    return false;
  }
  return true;
}

const RUNNER_OCCUPIED_PREFIX = "luxon-runner-occupied:";

export const RUNNER_OCCUPIED_NOTE =
  "A check is already running for this bid. Starting again does not.";

/** Remember a busy runner for this bid so the row does not ask for another start. */
export function markRunnerOccupied(prefix, storage) {
  const key = String(prefix || "").trim();
  if (!key) return;
  const store = storage || (typeof sessionStorage !== "undefined" ? sessionStorage : null);
  if (!store || typeof store.setItem !== "function") return;
  try {
    store.setItem(RUNNER_OCCUPIED_PREFIX + key, "1");
  } catch {
    /* privacy mode */
  }
}

export function clearRunnerOccupied(prefix, storage) {
  const key = String(prefix || "").trim();
  if (!key) return;
  const store = storage || (typeof sessionStorage !== "undefined" ? sessionStorage : null);
  if (!store || typeof store.removeItem !== "function") return;
  try {
    store.removeItem(RUNNER_OCCUPIED_PREFIX + key);
  } catch {
    /* privacy mode */
  }
}

export function isRunnerOccupied(prefix, storage) {
  const key = String(prefix || "").trim();
  if (!key) return false;
  const store = storage || (typeof sessionStorage !== "undefined" ? sessionStorage : null);
  if (!store || typeof store.getItem !== "function") return false;
  try {
    return store.getItem(RUNNER_OCCUPIED_PREFIX + key) === "1";
  } catch {
    return false;
  }
}

/** One dry-run start per receipt. A second paint does not start another. */
export function takeNewReceiptArm(manifestKey, storage) {
  const key = String(manifestKey || "").trim();
  if (!key) return false;
  const store = storage || (typeof sessionStorage !== "undefined" ? sessionStorage : null);
  if (!store || typeof store.getItem !== "function") return false;
  const id = `luxon-receipt-arm:${key}`;
  try {
    if (store.getItem(id) === "1") return false;
    store.setItem(id, "1");
    return true;
  } catch {
    return false;
  }
}

export function leftoverProcessAfterOpen(opts = {}) {
  const phase = resolveProcessPhase(opts);
  if (phase === "queued" || phase === "running") return false;
  const serverPull = Object.prototype.hasOwnProperty.call(opts, "newPullServer")
    ? Boolean(opts.newPullServer)
    : Object.prototype.hasOwnProperty.call(opts, "pdfNotesServerPull")
      ? Boolean(opts.pdfNotesServerPull)
      : peekPdfNotesStagedServer() || peekNewPullStagedServer();
  if (serverPull) return false;
  // A receipt with no newer openable is new work (a fresh upload), not a leftover.
  if (opts.newerThanOpenable) return false;
  return (
    Boolean(opts.opened) ||
    Boolean(opts.hasOpenable) ||
    Number(opts.openableCount) > 0
  );
}

/**
 * @param {{ waiting?: boolean, phase?: ProcessPhase, errorMessage?: string, opened?: boolean, hasOpenable?: boolean, openableCount?: number }} opts
 * @returns {{ phase: ProcessPhase, note: string, buttonLabel: string, disabled: boolean, waiting: boolean, leftover?: boolean, primary?: boolean, buttonClass?: string }}
 */
export function leftoverProcessReceiptNote(opts = {}) {
  const glance = Object.prototype.hasOwnProperty.call(opts, "ingestEtl")
    ? opts.ingestEtl
    : lastIngestEtl();
  const written = processExtractWrittenLine(glance);
  const named = String(opts.finishedLabel || "").trim();
  const again = named
    ? `Finished: ${named} is an openable version. These saved files are not that version. Open ${named}. Process again only after a new Pull.`
    : "Finished. Open the newest version. Process again only after a new Pull.";
  if (!written) return again;
  return `${written} ${again}`;
}

export function receiptProcessAffordance(opts = {}) {
  const phase = resolveProcessPhase(opts);
  if (phase === "queued") {
    return {
      phase,
      waiting: true,
      disabled: true,
      note: "Check queued.",
      buttonLabel: "Starting…",
    };
  }
  if (phase === "running") {
    return {
      phase,
      waiting: true,
      disabled: true,
      note: "Check running.",
      buttonLabel: "Checking…",
    };
  }
  if (phase === "failed") {
    const detail = String(opts.errorMessage || "").trim();
    return {
      phase,
      waiting: false,
      disabled: false,
      note: detail ? `Process failed — ${detail}` : `Process failed — ${RETRY_REPROCESS_LABEL}`,
      buttonLabel: RETRY_REPROCESS_LABEL,
    };
  }
  if (opts.occupied) {
    return {
      phase: "idle",
      waiting: false,
      disabled: true,
      occupied: true,
      note: RUNNER_OCCUPIED_NOTE,
      buttonLabel: "Waiting for the check",
    };
  }
  if (leftoverProcessAfterOpen({ ...opts, waiting: false, phase: "idle" })) {
    return {
      phase: "idle",
      waiting: false,
      disabled: false,
      leftover: true,
      primary: false,
      buttonClass: "versions-load-btn",
      note: leftoverProcessReceiptNote(opts),
      buttonLabel: "Process again (new Pull only)",
    };
  }
  return {
    phase: "idle",
    waiting: false,
    disabled: false,
      note: "File saved. Request reprocess reads the files and publishes an openable version; timing depends on file size. Platform Command is only for held tickets.",
      buttonLabel: "Request reprocess",
  };
}

/**
 * Chrome after dispatch refuse / exception — Failed, not silent "needs Process".
 * @param {{ detail?: string, error?: { message?: string }|string|null }} [opts]
 * @returns {{ note: string, buttonLabel: string, statusText: string, statusCls: string, pathwayId: string }}
 */
export function processStartFailureView(opts = {}) {
  const detail = String(opts.detail || "").trim();
  const err = opts.error;
  const errMsg =
    err == null
      ? ""
      : String(typeof err === "string" ? err : err?.message || err).trim();
  const aff = receiptProcessAffordance({
    phase: "failed",
    errorMessage: detail || errMsg,
  });
  let statusText = `Process failed — publishing was not dispatched. ${RETRY_REPROCESS_LABEL} or open Live Bid Package.`;
  // Turn-failed face (FABLE_3_0 B2): the disease and the fix, not the raw code alone;
  // counted as integration_fail:process_{disease}. The raw message rides as detail.
  const failure = noteTurnFailure("process", errMsg || detail || "", "versions");
  if (errMsg || detail) statusText = failure.text;
  return {
    note: aff.note,
    buttonLabel: aff.buttonLabel,
    statusText,
    statusCls: "versions-status-error",
    pathwayId: failure.disease === "session_rejected" ? failure.pathway || "chat" : "bid_upload",
    disease: failure.disease,
  };
}

/** Local ceiling copy until the server reading replaces it. Not a failed check. */
export const PROCESS_WAIT_READING_TEXT =
  processNextPointer("versions", "reading").message;
/** Catalog fallback when no server sentence was supplied. */
export const PROCESS_FAILED_TIMEOUT_TEXT =
  processNextPointer("versions", "failed").message;

/**
 * Honest wait clock — whole minutes only, so the stable-face paint key
 * changes at most once a minute (never every poll tick).
 * @param {number} [elapsedMs]
 * @returns {string} e.g. "Still checking (3 min elapsed)." — "" when unknown
 */
export function processElapsedNote(elapsedMs) {
  const ms = Number(elapsedMs);
  if (!Number.isFinite(ms) || ms <= 0) return "";
  const min = Math.floor(ms / 60000);
  if (min < 1) return "Still checking every few seconds (under a minute in).";
  return `Still checking every few seconds (${min} min elapsed).`;
}

const PROCESS_RUNNING_REST =
  "A clean check publishes the version itself — Platform Command is only for held tickets (Approve or Hold there), then Open. Parts fill after Open when this snapshot has STEP.";

function processRunningText(elapsedMs) {
  const clock = processElapsedNote(elapsedMs);
  return (
    "Process running — timing depends on file size. " +
    (clock ? clock + " " : "") +
    PROCESS_RUNNING_REST
  );
}

/**
 * Status line for a Versions list that still has upload receipts only.
 * @param {{ waiting?: boolean, phase?: ProcessPhase, elapsedMs?: number }} opts
 * @returns {{ text: string, cls: string, pathwayId: string, phase?: ProcessPhase }}
 */
export function receiptOnlyStatus(opts = {}) {
  const phase = resolveProcessPhase(opts);
  if (phase === "running" || phase === "queued") {
    return {
      phase: "running",
      text: processRunningText(opts.elapsedMs),
      cls: "versions-status-ok",
      pathwayId: "",
    };
  }
  return {
    phase: "idle",
    text: `Files are saved. No version is ready to open. Next: ${REQUEST_REPROCESS_LABEL} on the newest saved-file row.`,
    cls: "versions-status-empty",
    pathwayId: "bid_upload", actionLabel: "Request reprocess →", reprocessNewest: true,
  };
}

/**
 * @param {{ waiting?: boolean, phase?: ProcessPhase, openableCount?: number, receiptCount?: number, elapsedMs?: number, opened?: boolean, hasOpenable?: boolean }} opts
 * @returns {{ text: string, cls: string, pathwayId: string, phase?: ProcessPhase, actionLabel?: string }}
 */
export function mixedVersionsStatus(opts = {}) {
  const n = Number(opts.openableCount) || 0;
  const r = Number(opts.receiptCount) || 0;
  const phase = resolveProcessPhase(opts);
  if (phase === "running" || phase === "queued") {
    return {
      phase: "running",
      text: processRunningText(opts.elapsedMs),
      cls: "versions-status-ok",
      pathwayId: "",
    };
  }
  if (leftoverProcessAfterOpen(opts)) {
    if (opts.opened) {
      const openedWord = opts.hasGeometry ? "Loaded" : "Opened — no 3D";
      return {
        phase: "ready",
        text: `${openedWord}. {n} version(s) ready, {r} saved file(s) already included. Process again only after a new Pull.`
          .replace("{n}", String(n))
          .replace("{r}", String(r)),
        cls: "versions-status-ok",
        pathwayId: "",
      };
    }
    return {
      phase: "ready",
      text: "{n} version(s) ready, {r} saved file(s). Next: Open this version on the newest row."
        .replace("{n}", String(n))
        .replace("{r}", String(r)),
      cls: "versions-status-ok",
      pathwayId: "versions",
      actionLabel: "Open this version →",
    };
  }
  return {
    phase: "idle",
    text: "{n} version(s) ready, {r} saved file(s). Next: Request reprocess — a clean check publishes the version itself."
      .replace("{n}", String(n))
      .replace("{r}", String(r)),
    cls: "versions-status-ok",
    pathwayId: "",
  };
}

/**
 * Status + whether the Process wait poll should stop after a Versions reload.
 * @param {{ openableCount?: number, receiptCount?: number, waiting?: boolean, waitDone?: boolean, timedOut?: boolean, failed?: boolean, errorMessage?: string, snapshotCount?: number, opened?: boolean }} opts
 * @returns {{ text: string, cls: string, pathwayId: string, stopWait: boolean, phase?: ProcessPhase }}
 */
export function versionsListStatusAfterLoad(opts = {}) {
  const openableCount = Number(opts.openableCount) || 0;
  const receiptCount = Number(opts.receiptCount) || 0;
  const waiting = Boolean(opts.waiting);
  const waitDone = Boolean(opts.waitDone);
  const timedOut = Boolean(opts.timedOut);
  const failed = Boolean(opts.failed);
  const errorMessage = String(opts.errorMessage || "").trim();
  // Timeout / explicit fail beats any older Open row — do not greenwash Ready.
  if (failed) {
    return {
      phase: "failed",
      text: errorMessage
        ? `Process failed — ${errorMessage}`
        : PROCESS_FAILED_TIMEOUT_TEXT,
      cls: "versions-status-error",
      pathwayId: processNextPointer("versions", "failed").panelId,
      stopWait: true,
    };
  }
  if (timedOut) {
    return {
      phase: "running",
      text: PROCESS_WAIT_READING_TEXT,
      cls: "versions-status-error",
      pathwayId: processNextPointer("versions", "unknown").panelId,
      stopWait: false,
    };
  }
  const stillWaiting = waiting && !waitDone;
  const elapsedMs = Number(opts.elapsedMs) || 0;
  if (openableCount && receiptCount) {
    const st = mixedVersionsStatus({ waiting: stillWaiting, openableCount, receiptCount, elapsedMs, opened: Boolean(opts.opened), hasOpenable: true, hasGeometry: Boolean(opts.hasGeometry) });
    return { ...st, stopWait: waitDone };
  }
  if (!openableCount && receiptCount) {
    return { ...receiptOnlyStatus({ waiting: stillWaiting, elapsedMs }), stopWait: waitDone };
  }
  if (stillWaiting) {
    return { phase: "running", text: processRunningText(elapsedMs), cls: "versions-status-ok", pathwayId: "", stopWait: false };
  }
  if (openableCount) {
    if (opts.opened) {
      return {
        ...mixedVersionsStatus({
          openableCount,
          receiptCount: 0,
          opened: true,
          hasOpenable: true,
          hasGeometry: Boolean(opts.hasGeometry),
        }),
        stopWait: true,
      };
    }
    return { phase: "ready", text: "A version is ready. Next: Open this version on the newest row.", cls: "versions-status-ok", pathwayId: "versions", actionLabel: "Open this version →", stopWait: true };
  }
  const n = Number(opts.snapshotCount) || 0;
  return {
    phase: "idle",
    text: `${n} version${n === 1 ? "" : "s"} loaded.`,
    cls: "versions-status-ok",
    pathwayId: "",
    stopWait: true,
  };
}

/**
 * Newest openable manifest, preferring the run the Process wait was armed for.
 * @param {object[]} versions
 * @param {(manifestKey: string, row: object) => boolean} isOpenable
 * @param {string} [preferRunId]
 * @returns {string}
 */
export function newestOpenableManifestKey(versions, isOpenable, preferRunId = "", preferPrefix = "") {
  const want = String(preferRunId || "").trim();
  const scope = String(preferPrefix || "").trim().replace(/^\/+|\/+$/g, "");
  let best = null;
  let bestTs = -Infinity;
  for (const row of Array.isArray(versions) ? versions : []) {
    if (!row || typeof isOpenable !== "function" || !isOpenable(row.manifestKey, row)) continue;
    const rowPrefix = versionRowPrefix(row);
    if (scope && rowPrefix && rowPrefix !== scope) continue;
    if (want && String(row.runId || "").trim() === want) return String(row.manifestKey || "");
    const ts = Date.parse(String(row.lastModified || "")) || 0;
    if (!best || ts >= bestTs) {
      best = row;
      bestTs = ts;
    }
  }
  return best ? String(best.manifestKey || "") : "";
}

/**
 * Status action. A real onAction opens the snapshot; a pathway id only navigates.
 * @param {HTMLElement | null} statusEl
 * @param {{ document?: Document, pathwayId?: string, actionLabel?: string, nextTone?: boolean, onAction?: (() => void) | null, pathwayButton?: Function, tr?: (s: string) => string }} [opts]
 */
export function paintVersionsStatusAction(statusEl, opts = {}) {
  if (!statusEl) return;
  const doc = opts.document || statusEl.ownerDocument || document;
  const label = String(opts.actionLabel || "").trim();
  const tr = typeof opts.tr === "function" ? opts.tr : (s) => s;
  if (typeof opts.onAction === "function" && label) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "luxon-pathway-btn";
    btn.dataset.versionsOpenSnapshot = "1";
    btn.textContent = tr(label);
    btn.addEventListener("click", () => {
      try {
        opts.onAction();
      } catch {
        /* navigation is the action */
      }
    });
    statusEl.appendChild(doc.createTextNode(" "));
    statusEl.appendChild(btn);
    return;
  }
  const pathwayId = String(opts.pathwayId || "").trim();
  if (!pathwayId || typeof opts.pathwayButton !== "function") return;
  statusEl.appendChild(doc.createTextNode(" "));
  statusEl.appendChild(
    opts.pathwayButton(tr(label || pathwayId), { id: pathwayId }, { next: Boolean(opts.nextTone) }),
  );
}

/** Process wait fallback ceiling (~15 min at 4s poll) when expires_at is absent (NS-44). */
export const PROCESS_WAIT_MAX_MS = 15 * 60 * 1000;

function parseExpiresAtMs(value) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value > 1e11 ? value : value * 1000;
  }
  const text = String(value || "").trim();
  if (!text) return 0;
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Resolve whether receipt rows should paint as Processing… *before* DOM paint.
 * Clears the stuck case where wait finishes mid-loadVersions but rows were
 * already painted with the old global waiting flag.
 */
export function resolveProcessWaitPaint(opts = {}) {
  const processWait = opts.processWait;
  const ids = opts.openableRunIds || [];
  const maxMs = Number(opts.maxWaitMs) > 0 ? Number(opts.maxWaitMs) : PROCESS_WAIT_MAX_MS;
  const timedOut = Boolean(processWait?.isTimedOut?.(maxMs));
  const satisfied = Boolean(processWait?.isSatisfied?.(ids));
  const waitDone = satisfied;
  const active = Boolean(processWait?.isActive?.());
  const atom = Boolean(opts.atomWaiting);
  if (waitDone && (active || atom)) {
    return { showWaiting: false, stopWait: true, waitDone: true, timedOut: false };
  }
  if (timedOut && (active || atom)) {
    return { showWaiting: false, stopWait: false, waitDone: false, timedOut: true };
  }
  const showWaiting = (atom || active) && !waitDone;
  return { showWaiting, stopWait: false, waitDone, timedOut: false };
}

/**
 * Track openable run ids at Process click so the poll waits for a new one.
 * Also remembers the processed keyPrefix so only that receipt shows Processing…
 * (global waiting used to freeze every bid in the _legacy list).
 */
export function createProcessWaitTracker() {
  /** @type {Set<string>|null} */
  let baseline = null;
  let prefix = "";
  let begunAt = 0;
  let expiresAtMs = 0;
  /** @type {string} orchestrator run id from publish — satisfies when listed */
  let expectRunId = "";
  /** "" | "running" | "failed" | "completed" | "unknown" */
  let serverPhase = "";
  let ceilingClaimed = false;
  let generation = 0;
  return {
    begin(openableRunIds, opts = {}) {
      generation += 1;
      baseline = new Set(
        [...(openableRunIds || [])].map((id) => String(id || "").trim()).filter(Boolean),
      );
      prefix = String(opts?.prefix || "").trim();
      begunAt = Date.now();
      expiresAtMs = parseExpiresAtMs(opts?.expiresAt ?? opts?.expires_at);
      expectRunId = String(opts?.expectRunId || opts?.runId || "").trim();
      serverPhase = "running";
      ceilingClaimed = false;
    },
    clear() {
      generation += 1;
      baseline = null;
      prefix = "";
      begunAt = 0;
      expiresAtMs = 0;
      expectRunId = "";
      serverPhase = "";
      ceilingClaimed = false;
    },
    generation() { return generation; },
    invalidateReads() { generation += 1; ceilingClaimed = false; },
    /** One server reading per armed wait. A second timeout paint does not start another. */
    claimCeiling() {
      if (ceilingClaimed) return false;
      ceilingClaimed = true;
      return true;
    },
    /** Server reading for this operation. Failed and completed are not running. Unknown does not invent a busy control. */
    setServerPhase(phase) {
      const next = String(phase || "").trim().toLowerCase();
      serverPhase = next === "failed" || next === "completed" || next === "unknown" || next === "running" ? next : "";
    },
    serverPhase() { return serverPhase; },
    isActive() { return baseline != null; },
    prefix() { return prefix; },
    expectRunId() { return expectRunId; },
    expiresAtMs() { return expiresAtMs; },
    setExpiresAt(value) { expiresAtMs = parseExpiresAtMs(value); },
    /** Attach orchestrator run id after publish returns (same-prefix re-arm). */
    setExpectRunId(runId) {
      generation += 1;
      ceilingClaimed = false;
      expectRunId = String(runId || "").trim();
    },
    /** True when waiting but openable ids were unknown at arm time. */
    hasEmptyBaseline() { return baseline != null && baseline.size === 0; },
    /** First Versions load after arm([]) — adopt current openables as baseline so existing snapshots do not look like "Process finished". */
    adoptBaselineIfEmpty(openableRunIds) {
      if (baseline == null || baseline.size > 0) return false;
      for (const id of openableRunIds || []) {
        const s = String(id || "").trim();
        if (s) baseline.add(s);
      }
      return true;
    },
    isTimedOut(maxMs = PROCESS_WAIT_MAX_MS) {
      if (baseline == null || !begunAt) return false;
      if (expiresAtMs > 0) return Date.now() >= expiresAtMs;
      const ceiling = Number(maxMs) > 0 ? Number(maxMs) : PROCESS_WAIT_MAX_MS;
      return Date.now() - begunAt >= ceiling;
    },
    /** Honest wait clock — 0 when not armed. */
    elapsedMs() {
      if (baseline == null || !begunAt) return 0;
      return Date.now() - begunAt;
    },
    rowIsWaiting(rowPrefix) {
      if (baseline == null) return false;
      if (serverPhase === "failed" || serverPhase === "completed" || serverPhase === "unknown") return false;
      if (!prefix) return true;
      return processWaitOwnsListedPrefix(prefix, String(rowPrefix || "").trim());
    },
    isSatisfied(openableRunIds) {
      // Inactive ≠ done. Returning true here cleared Processing… on the first
      // Versions refresh whenever Upload/banner started the poll without begin().
      if (baseline == null) return false;
      const ids = [...(openableRunIds || [])].map((id) => String(id || "").trim()).filter(Boolean);
      // An explicit job is finished only by its own id. Another snapshot on the same bid is not that job's receipt.
      if (expectRunId) return ids.includes(expectRunId);
      for (const s of ids) {
        if (!baseline.has(s)) return true;
      }
      return false;
    },
  };
}

/**
 * Process wait belongs to one bid. Another bid's snapshot list must not
 * satisfy it, clear it, or paint "Process running" on that other bid.
 */
export function processWaitOwnsListedPrefix(waitPrefix, listedPrefix) {
  const wait = String(waitPrefix || "").replace(/\/+$/, "");
  const listed = String(listedPrefix || "").replace(/\/+$/, "");
  if (!wait || !listed || wait === listed) return true;
  const a = parseBidPrefixForViewer(wait);
  const b = parseBidPrefixForViewer(listed);
  if (!a?.project || !b?.project) return false;
  return a.project === b.project && String(a.bid || "") === String(b.bid || "");
}

/** The live tracker when this list is its bid; null when the list is another bid. */
export function processWaitForListedBid(processWait, listedPrefix) {
  const waitPrefix = String(processWait?.prefix?.() || "").replace(/\/+$/, "");
  const listed = String(listedPrefix || "").replace(/\/+$/, "");
  if (!processWait || !waitPrefix || !listed || processWaitOwnsListedPrefix(waitPrefix, listed)) {
    return processWait;
  }
  return null;
}

/** True when the Versions dropdowns still show the bid a request started on. */
export function versionsSelectionMatches(selectedProject, selectedBid, project, bid) {
  return (
    String(selectedProject || "") === String(project || "") &&
    String(selectedBid || "") === String(bid || "")
  );
}

/**
 * Arm Process wait before starting the Versions poll (Upload, banner, or row).
 * Requires a keyPrefix. Same-prefix re-arm keeps the baseline (avoids double-arm
 * wipe after Upload + onOrchestratorStarted).
 */
export function armProcessWait(processWait, opts = {}) {
  if (!processWait?.begin) return;
  const nextPrefix = String(opts.keyPrefix || opts.prefix || "").trim();
  if (!nextPrefix) return;
  try {
    if (opts.poll === false) opts.waitingPoll?.stop?.();
  } catch {
    /* cancel the prior cycle before arming the non-polling wait */
  }
  processWait.invalidateReads?.();
  const samePrefix =
    Boolean(processWait.isActive?.()) &&
    String(processWait.prefix?.() || "") === nextPrefix;
  const expectRunId = String(opts.expectRunId || opts.runId || "").trim();
  const expiresAt = opts.expiresAt ?? opts.expires_at;
  if (!samePrefix) {
    processWait.begin(opts.openableRunIds || [], {
      prefix: nextPrefix,
      expectRunId,
      expiresAt,
    });
  } else {
    if (expectRunId) {
      try {
        processWait.setExpectRunId?.(expectRunId);
      } catch {
        /* optional */
      }
    }
    if (expiresAt != null && expiresAt !== "") {
      try {
        processWait.setExpiresAt?.(expiresAt);
      } catch {
        /* optional */
      }
    }
  }
  try {
    opts.setProcessWaiting?.(true, {
      prefix: nextPrefix,
      runId: expectRunId,
    });
  } catch {
    /* atom write is best-effort */
  }
  try {
    takePdfNotesStaged();
  } catch {
    /* staged arm is session-only */
  }
  try {
    takeNewPullStagedServer();
  } catch {
    /* staged arm is session-only */
  }
  if (opts.poll === false) return;
  try {
    opts.waitingPoll?.start?.();
  } catch {
    /* poll start is best-effort */
  }
}

export function isSandboxProcessBody(body, runId) {
  return Boolean(body && body.reprocess) || String(runId || "").startsWith("dry-");
}

/** Status after Request reprocess accepts. A later list paint must put this back. */
export const DRY_ACCEPT_STATUS =
  "Check accepted. The report is in the check folder (_dryrun). A clean check publishes the version itself — Platform Command is for held tickets.";

/** Prefix whose check-accepted sentence a later list paint must not cover. */
let dryAcceptPrefix = "";

export function holdDryAcceptStatus(prefix) {
  dryAcceptPrefix = String(prefix || "").trim();
}

export function releaseDryAcceptStatus() {
  dryAcceptPrefix = "";
}

export function dryAcceptStatusHeld() {
  return Boolean(dryAcceptPrefix);
}

/**
 * A Versions refresh that finishes after Request reprocess must not replace
 * the check-accepted sentence with the saved-files line. A running check,
 * a failure, or a version ready to open still paints.
 * @param {{ phase?: string, actionLabel?: string, pathwayId?: string }} [st]
 * @param {string} [listedPrefix]
 */
export function shouldKeepDryAcceptStatus(st, listedPrefix = "") {
  if (!dryAcceptPrefix) return false;
  const listed = String(listedPrefix || "").replace(/\/+$/, "");
  const held = dryAcceptPrefix.replace(/\/+$/, "");
  if (listed && held && !processWaitOwnsListedPrefix(held, listed)) return false;
  const phase = String(st?.phase || "");
  if (phase === "running" || phase === "queued" || phase === "failed") return false;
  if (st?.actionLabel && !st?.reprocessNewest) return false;
  if (st?.pathwayId === "manufacturing") return false;
  return true;
}

export function applyDryRunAcceptChrome(opts = {}) {
  try {
    opts.processWait?.clear?.();
  } catch {
    /* clear is best-effort */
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
  const btn = opts.processBtn;
  const tr_ = typeof opts.tr === "function" ? opts.tr : (s) => s;
  holdDryAcceptStatus(opts.prefix);
  if (btn) {
    btn.disabled = false;
    btn.textContent = tr_("Request reprocess");
    btn.setAttribute("aria-busy", "false");
  }
  if (opts.note) opts.note.textContent = tr_("Check accepted. A clean check publishes the version itself.");
  opts.setStatus?.(tr_(DRY_ACCEPT_STATUS), "versions-status-ok");
  return true;
}
