/**
 * One Versions row inside a flat legacy list.
 *
 * Finished names this bid and this run. Open uses this prefix's snapshot.
 * New Pull only follows the server revision. Inspecting does not start Process.
 */

import { readBidJourney } from "./bid_journey_assessment.js";
import { notifyComplete } from "./bid_upload_api.js";
import { publish } from "./event_bus.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { resolveGatewayAuth, setOrchestratorRunIdForPrefix } from "./gateway_settings.js";
import { tr } from "./i18n.js";
import { mountAdminForce } from "./reprocess_force_face.js";
import { activateDraftPrefix } from "./upload_completion_cta.js";
import { isProcessableBidPrefix } from "./bid_prefix.js";
import { LEGACY_FLAT_BID_SLUG, resolveProcessPrefix } from "./versions_bid_helpers.js";
import { bidSlugFromVersionRow, isCurrentVersionManifest } from "./versions_openable.js";
import { runVersionsProcessClick } from "./versions_inflight_ux.js";
import {
  newestReadingStatus,
  paintPulledProcess,
  readPulledProcess,
  startedAt,
} from "./pulled_row_process.js";
import { reprocessWaitGate, withReprocessFlight } from "./versions_reprocess_guard.js";
import {
  newestOpenableManifestKey,
  receiptProcessAffordance,
} from "./versions_process_ux.js";
import { processFailureLine } from "./process_failure_words.js";
import { liveOpenBid } from "./live_open_bid.js";

function fill(text, map) {
  let out = text;
  for (const [key, val] of Object.entries(map)) {
    out = out.split(`{${key}}`).join(val);
  }
  return out;
}

function snapshotOnBid(row, key) {
  const snap = String(key || "");
  const prefix = resolveProcessPrefix(row, "").replace(/\/$/, "");
  if (!snap || !prefix) return "";
  if (snap === prefix || snap.startsWith(`${prefix}/`)) return snap;
  return "";
}

function bidOf(trace, row) {
  const named = String(trace?.bid || "").trim();
  if (named) return named;
  const prefix = resolveProcessPrefix(row, "");
  return prefix.split("/").filter(Boolean).pop() || "not read";
}

function runOf(trace) {
  return String(trace?.snapshotRunId || trace?.process?.runId || "").trim() || "not read";
}

function runStartedAtIso(runId) {
  const at = startedAt(runId);
  return Number.isFinite(at) ? new Date(at).toISOString() : "";
}

/**
 * Status Open stays on one prefix. A mixed legacy list has no single newest snapshot.
 * @param {object[]} versions
 * @param {{ text?: string, actionLabel?: string, pathwayId?: string }} st
 * @param {(manifestKey: string, row: object) => boolean} isOpenable
 * @param {string} [preferRunId]
 * @param {string} [preferPrefix]
 * @param {{ bid?: string }} [opts]  selected bid — a named bid's list is never "mixed"
 */
export function applyLegacyOpenTarget(versions, st, isOpenable, preferRunId = "", preferPrefix = "", opts = {}) {
  const text = String(st?.text || "");
  const actionLabel = String(st?.actionLabel || "");
  if (!actionLabel) return { text, actionLabel: "", openKey: "", mixed: false };
  const rows = Array.isArray(versions) ? versions : [];
  const bid = String(opts.bid || "").trim();
  const prefixes = new Set();
  for (const row of rows) {
    if (!row || typeof isOpenable !== "function" || !isOpenable(row.manifestKey, row)) continue;
    const prefix = resolveProcessPrefix(row, "");
    if (prefix) prefixes.add(prefix);
  }
  if (prefixes.size > 1 && (!bid || bid === LEGACY_FLAT_BID_SLUG)) {
    return {
      text: "Each bid opens its own version. Use Open on that row.",
      actionLabel: "",
      openKey: "",
      mixed: true,
    };
  }
  // Phase 5: a list already filtered to one named bid is never "mixed" — stray
  // foreign-prefix rows (receipts) must not hide the Open CTA. Prefer this
  // bid's rows for the newest openable key; fall back to the whole list.
  const candidates = bid && bid !== LEGACY_FLAT_BID_SLUG
    ? rows.filter((r) => bidSlugFromVersionRow(r) === bid)
    : rows;
  const openKey = newestOpenableManifestKey(candidates.length ? candidates : rows, isOpenable, preferRunId, preferPrefix);
  return { text, actionLabel, openKey, mixed: false };
}

/** Read the finished run before the wait tracker is cleared. */
export function finishedRunBeforeClear(processWait, paint, ownsWait) {
  if (!ownsWait || !paint?.waitDone) return { runId: "", prefix: "" };
  return {
    runId: String(processWait?.expectRunId?.() || "").trim(),
    prefix: String(processWait?.prefix?.() || "").trim(),
  };
}

export function paintVersionRunCell(tdRun, labelText, badgeKind) {
  const label = document.createElement("span");
  label.dataset.versionsRunLabel = "1";
  label.textContent = labelText;
  tdRun.appendChild(label);
  if (badgeKind === "active" || badgeKind === "newest") {
    tdRun.appendChild(document.createTextNode(" · "));
    const mark = document.createElement("span");
    const active = badgeKind === "active";
    mark.className = active ? "versions-active-mark" : "versions-newest-mark";
    mark.textContent = tr(active ? "Active" : "Newest");
    tdRun.appendChild(mark);
  }
  return label;
}

export function reprocessNewestAction(st, tableBody) {
  if (!st?.reprocessNewest) return null;
  return () => {
    const btn = tableBody?.querySelector("button[data-versions-process]");
    if (btn && !btn.disabled) btn.click();
    else publish("request:open_panel", { id: "bid_upload" });
  };
}

/**
 * Phase 5: a pathway button *inside* the Versions panel must not re-publish
 * `request:open_panel {id:"versions"}` — that is a self-loop. Click the
 * newest enabled row action instead; fall back to Add Files.
 * @param {HTMLElement} anchorEl
 */
export function reprocessInPanelAction(anchorEl) {
  return () => {
    try {
      // The clicked row's own button only — another row's button runs that
      // row's job (pull / open / Process) on a different snapshot.
      const btn = anchorEl?.closest?.("tr")?.querySelector?.("button[data-versions-process]:not([disabled])");
      if (btn) btn.click();
      else publish("request:open_panel", { id: "bid_upload" });
    } catch {
      /* the reprocess pathway is best-effort */
    }
  };
}

function syncNewestStatus(ctx, reading, processBtn) {
  const st = newestReadingStatus(reading, tr);
  if (!st || !ctx.statusEl || typeof ctx.setStatus !== "function") return;
  const hasReprocess = [...ctx.statusEl.querySelectorAll("button")].some(
    (b) => b.textContent === tr("Request reprocess →"),
  );
  if (!hasReprocess) return;
  ctx.setStatus(
    st.text,
    st.cls,
    st.pathwayId,
    st.actionLabel,
    false,
    st.useRowButton ? () => processBtn.click() : null,
  );
}

function idleFace(extra = {}) {
  const aff = receiptProcessAffordance({ waiting: false, phase: "idle" });
  return {
    ...aff,
    openKey: "",
    recovery: "reprocess",
    forceRelevant: false,
    filled: false,
    ...extra,
  };
}

/**
 * Receipt chrome for one bid. Group-wide Open and the session Pull flag do not decide it.
 * @param {{ row?: object, waiting?: boolean, occupied?: boolean, phase?: string, errorMessage?: string }} opts
 */
export function receiptRowFace(opts = {}) {
  if (opts.row?.kind === "pulled") {
    const bid = bidOf(null, opts.row);
    if (opts.row.checkFinished === true) {
      const line = String(opts.row.extractionLine || "").trim();
      const base = fill(tr("Check finished · {bid}. The runtime publishes this version itself."), { bid });
      return {
        ...idleFace(),
        note: line ? `${base} ${line}` : base,
        buttonLabel: "Open this version →",
        recovery: "open",
        openRunId: opts.row.processRunId || "",
        openNotBefore: runStartedAtIso(opts.row.processRunId),
        filled: true,
      };
    }
    return {
      ...idleFace(),
      note: fill(
        tr("Pulled · {bid} — click Request reprocess to read the files and publish an openable version; timing depends on file size."),
        { bid },
      ),
      buttonLabel: "Request reprocess",
      recovery: "reprocess",
      filled: true,
    };
  }
  const journey = readBidJourney(opts.row);
  if (journey.state === "scope_mismatch" || journey.state === "unread") {
    return {
      ...idleFace(),
      note: journey.state === "scope_mismatch"
        ? tr("This row's evidence does not match its bid. Refresh versions before continuing.")
        : tr("This bid's file and processing status could not be read. Refresh versions before pulling or processing again."),
      buttonLabel: "Check status",
      recovery: "refresh",
      filled: true,
    };
  }
  // A fresh server terminal result supersedes a remembered 409, never an active click.
  if (journey.overridesOccupancy && !opts.activeOperation && !opts.waiting && opts.phase !== "queued" && opts.phase !== "running") {
    opts = { ...opts, occupied: false };
  }
  if (opts.waiting || opts.phase === "queued" || opts.phase === "running" || opts.phase === "failed" || opts.occupied) {
    const aff = receiptProcessAffordance(opts);
    const recovery = aff.waiting || opts.occupied ? "wait" : "reprocess";
    return { ...aff, openKey: "", recovery, forceRelevant: false, filled: false };
  }
  const trace = journey.trace;
  if (!trace || typeof trace !== "object") return idleFace();
  if (journey.processPhase) {
    const aff = receiptProcessAffordance({ waiting: true, phase: journey.processPhase });
    return { ...aff, openKey: "", recovery: "wait", forceRelevant: false, filled: false };
  }
  if (trace.terminal === "failed" || trace.process?.status === "failed") {
    const traceFailure =
      trace.process?.failureLine ||
      (trace.process?.failureCode || trace.process?.originalFailure
        ? processFailureLine(trace.process.failureCode || trace.process.originalFailure)
        : "");
    const aff = receiptProcessAffordance({
      phase: "failed",
      errorMessage: opts.errorMessage || traceFailure,
    });
    return {
      ...aff,
      openKey: snapshotOnBid(opts.row, trace.snapshotKey),
      recovery: "reprocess",
      forceRelevant: Boolean(trace.forceRelevant),
      filled: false,
    };
  }
  const bid = bidOf(trace, opts.row);
  const run = runOf(trace);
  const snap = snapshotOnBid(opts.row, trace.snapshotKey);
  const revision = String(trace.revision || "");
  const stored = Boolean(trace.stored);
  if (!stored) {
    return {
      ...idleFace(),
      note: fill(tr("Files for {bid} are not in this bid. Pull again. Uploading from this computer does not fix SharePoint."), { bid }),
      buttonLabel: "Pull again",
      recovery: "pull",
      filled: true,
      openKey: "",
      forceRelevant: false,
    };
  }
  if (revision === "covered" && snap) {
    const alreadyOpen = isCurrentVersionManifest(snap, opts.currentManifestUrl || "");
    const sentence = alreadyOpen
      ? trace.geometry === "absent"
        ? tr("Finished {bid} · {run} is open. This version has no 3D.")
        : tr("Finished {bid} · {run} is open.")
      : trace.geometry === "absent"
        ? tr("Finished {bid} · {run}. Open this version. This version has no 3D.")
        : tr("Finished {bid} · {run}. Open this version.");
    return {
      note: fill(sentence, { bid, run }),
      buttonLabel: "Process again (new Pull only)",
      disabled: false,
      waiting: false,
      leftover: true,
      buttonClass: "versions-load-btn",
      openKey: snap,
      recovery: "reprocess",
      forceRelevant: false,
      filled: true,
    };
  }
  if (revision === "differs") {
    if (trace.process?.status === "done") {
      return {
        ...idleFace(),
        note: fill(tr("Older version {run} for {bid} can still be opened. This Pull is not in it. Request reprocess on these saved files."), { bid, run }),
        buttonLabel: "Request reprocess",
        recovery: "reprocess",
        openKey: snap,
        filled: true,
        forceRelevant: Boolean(trace.forceRelevant),
      };
    }
    return {
      ...idleFace(),
      note: fill(tr("This Pull's revision is not in {bid} · {run}. The size can match. Request reprocess — the files are already stored."), { bid, run }),
      buttonLabel: "Request reprocess",
      openKey: snap,
      filled: true,
      forceRelevant: false,
    };
  }
  if (revision === "size_only") {
    return {
      ...idleFace(),
      note: fill(tr("Size matches for {bid}. The revision was not checked. Request reprocess — the files are already stored."), { bid }),
      buttonLabel: "Request reprocess",
      openKey: snap,
      filled: true,
      forceRelevant: false,
    };
  }
  if (snap && (revision === "not read" || trace.terminal === "openable_unverified")) {
    const ref = String(trace.transfer?.supportId || "not read").trim() || "not read";
    return {
      ...idleFace(),
      note: fill(tr("A version exists for {bid} · {run}. Whether it includes this Pull was not read. Support reference {ref}."), { bid, run, ref }),
      buttonLabel: "Request reprocess",
      openKey: snap,
      filled: true,
      forceRelevant: false,
    };
  }
  if (!snap && trace.process?.status === "done") {
    return {
      ...idleFace(),
      note: fill(tr("Check {run} finished for {bid}. Next: Open this version; Refresh Versions if it is not listed yet."), { bid, run }),
      buttonLabel: "Open this version →",
      recovery: "open",
      openRunId: trace.process.runId || "",
      openNotBefore: runStartedAtIso(trace.process.runId),
      openKey: "",
      filled: true,
      forceRelevant: Boolean(trace.forceRelevant),
    };
  }
  return {
    ...idleFace(),
    note: fill(tr("No openable version for {bid}. The files are already stored. Request reprocess."), { bid }),
    buttonLabel: "Request reprocess",
    openKey: snap,
    filled: true,
    forceRelevant: Boolean(trace.forceRelevant),
  };
}

/**
 * Record the manifest this row asked to open. Does not start Process.
 * A key outside this bid is not sent.
 * @param {string} prefix
 * @param {string} manifestKey
 */
export async function noteOpenAttempt(prefix, manifestKey) {
  const key = String(manifestKey || "");
  const bid = resolveProcessPrefix({ keyPrefix: prefix, manifestKey: key }, "").replace(/\/$/, "");
  // A 2-segment flat-run prefix (luxon/20260502T074918Z) is not a bid the
  // reliability ledger can hold — the server would reject with a 400.
  if (!isProcessableBidPrefix(bid)) return;
  if (!bid || !key.startsWith(`${bid}/`)) return;
  try {
    const auth = await resolveGatewayAuth();
    if (!auth?.configured || !auth.gatewayUrl) return;
    const root = String(auth.gatewayUrl).replace(/\/$/, "");
    await fetchWithDeadline(`${root}/v1/reliability/open-attempt`, {
      method: "POST",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        ...(auth.authorization ? { Authorization: auth.authorization } : {}),
      },
      body: JSON.stringify({ prefix: bid, manifest_key: key }),
    });
  } catch {
    /* Open still uses this row's key. */
  }
}

/**
 * Paint one receipt's recovery. Does not POST Process.
 * @param {HTMLElement} tdAct
 * @param {object} ctx
 */
export function paintVersionsReceipt(tdAct, ctx) {
  const row = ctx.row || {};
  const prefix = resolveProcessPrefix(row, ctx.fallbackPrefix || "");
  const bidWaiting = Boolean(ctx.showWaiting) && ctx.processWait?.rowIsWaiting?.(prefix);
  const occupied = bidWaiting && ctx.idx !== 0;
  const face = receiptRowFace({
    row,
    activeOperation: bidWaiting,
    waiting: bidWaiting && ctx.idx === 0,
    occupied,
    currentManifestUrl: ctx.currentManifestUrl || "",
  });
  const note = document.createElement("span");
  note.className = "versions-receipt-note";
  const extraction = String(row.extractionLine || "").trim();
  let noteText = face.filled ? face.note : tr(face.note);
  if (extraction && !noteText.includes(extraction)) noteText = `${noteText} ${extraction}`;
  note.textContent = noteText;
  tdAct.appendChild(note);
  const processBtn = document.createElement("button");
  processBtn.type = "button";
  processBtn.className = face.buttonClass || "versions-load-btn versions-load-btn--primary";
  processBtn.dataset.versionsProcess = "1";
  if (face.recovery === "pull") processBtn.dataset.versionsPullAgain = "1";
  processBtn.textContent = tr(face.buttonLabel);
  processBtn.disabled = Boolean(face.disabled);
  processBtn.setAttribute("aria-busy", face.waiting ? "true" : "false");
  // A pulled card's job can change once its check is read (pulled_row_process.js).
  let job = face.recovery;
  let pulledReading = null;
  processBtn.addEventListener("click", async () => {
    if (processBtn.dataset.versionsReplayOpen === "1") job = "open";
    const waitFace = job === "wait" || processBtn.disabled;
    if (!waitFace) {
      if (job === "refresh") {
        await ctx.loadVersions?.();
        return;
      }
      if (job === "pull") {
        if (prefix) activateDraftPrefix(prefix);
        publish("request:open_panel", { id: "bid_upload", route: "sharepoint" });
        return;
      }
      if (job === "open") {
        // U5: the finished check published this bid's version — reload the list,
        // then open the run's openable manifest (not just repaint the rows).
        await ctx.loadVersions?.();
        const openKey = ctx.resolveOpenableKey?.(
          pulledReading?.runId || processBtn.dataset.versionsReplayRunId || face.openRunId,
          prefix,
          pulledReading?.notBefore || face.openNotBefore,
        );
        if (openKey) {
          void noteOpenAttempt(prefix, openKey);
          ctx.onOpenSnapshot?.(openKey);
        } else if (ctx.versionsReadOk && !ctx.versionsReadOk()) {
          // The reload itself failed — its error + retry already painted; do
          // not paper over it with a "still publishing" guess.
          return;
        } else {
          // The check is done but its publish has not landed yet — never open
          // an older version in its place. `note` lives on the row the reload
          // just replaced, so the message goes to the live status surface.
          ctx.setStatus?.(
            tr("Check finished — the version is still publishing. Try Open this version again in a moment."),
            "versions-status-ok",
          );
        }
        return;
      }
      if (job === "open_quick") {
        // BS-1: the quick review Decide reads while the full check still runs.
        if (prefix) activateDraftPrefix(prefix);
        publish("request:open_panel", { id: "decision_space" });
        return;
      }
    }
    if (!prefix) {
      ctx.setNextStepStatus?.("not_connected");
      note.textContent = tr(
        "Not connected yet — open Chat → Settings and set Service URL + access token.",
      );
      return;
    }
    if (reprocessWaitGate({
      processWait: ctx.processWait,
      prefix,
      bid: bidOf(null, row),
      note,
      setStatus: ctx.setStatus,
      setProcessWaiting: ctx.setProcessWaiting,
      waitingPoll: ctx.waitingPoll,
      waitFace,
    }) === "blocked") {
      return;
    }
    if (ctx.isUnsafe?.(prefix, ctx.bid, row.runId)) {
      const text = tr(
        "This bid name would mix every bid. Next: add the files again with a short name such as pilot-1.",
      );
      note.textContent = text;
      ctx.setStatus?.(text, "versions-status-error", "bid_upload");
      return;
    }
    activateDraftPrefix(prefix);
    const queued = receiptProcessAffordance({ phase: "queued" });
    processBtn.disabled = queued.disabled;
    processBtn.textContent = tr(queued.buttonLabel);
    processBtn.setAttribute("aria-busy", "true");
    note.textContent = tr(queued.note);
    const epochAtClick = ctx.selectionEpoch?.();
    await withReprocessFlight(prefix, () => runVersionsProcessClick({
      prefix,
      stillViewing: () => ctx.selectionEpoch?.() === epochAtClick,
      arm: (armOpts) => ctx.processWaitApi?.arm(prefix, armOpts),
      notifyComplete,
      setRunId: setOrchestratorRunIdForPrefix,
      loadVersions: ctx.loadVersions,
      setStatus: ctx.setStatus,
      tr,
      processBtn,
      note,
      processWait: ctx.processWait,
      setProcessWaiting: ctx.setProcessWaiting,
      waitingPoll: ctx.waitingPoll,
      queuedStatus: tr("Check queued — starting."),
      runningStatus: tr(
        "Process running — timing depends on file size. The version opens on its own when the check is clean.",
      ),
    }));
  });
  const processActs = document.createElement("div");
  processActs.className = "versions-actions";
  processActs.dataset.versionsProcess = "1";
  processActs.appendChild(processBtn);
  if (face.openKey && !isCurrentVersionManifest(face.openKey, ctx.currentManifestUrl || "")) {
    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "versions-load-btn";
    openBtn.dataset.versionsOpenBid = face.openKey;
    openBtn.textContent = tr("Open this version");
    openBtn.addEventListener("click", () => {
      void noteOpenAttempt(prefix, face.openKey);
      ctx.onOpenSnapshot?.(face.openKey);
    });
    processActs.appendChild(openBtn);
  }
  if (face.forceRelevant) {
    mountAdminForce(processActs, { getPrefix: () => prefix, relevant: true });
  }
  tdAct.appendChild(processActs);
  if (row.kind === "pulled" && prefix) {
    const refreshPulled = () => readPulledProcess(prefix, { getOpenBid: liveOpenBid }).then((reading) => {
      if (!reading) return;
      pulledReading = reading;
      const next = paintPulledProcess({
        note,
        button: processBtn,
        reading,
        tr,
        label: ctx.runLabel,
        bid: bidOf(null, row),
      });
      if (next) job = next;
      if (ctx.idx === 0) syncNewestStatus(ctx, reading, processBtn);
      if (["queued", "running", "auto_queued", "quick_ready", "unread"].includes(reading.state) && note.isConnected) {
        setTimeout(() => { if (note.isConnected) void refreshPulled(); }, 5000);
      }
    });
    void refreshPulled();
  }
}
