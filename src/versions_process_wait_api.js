/**
 * Wire Process-wait begin + Versions poll for Upload / banner / row Process.
 * Kept out of versions_panel.js (line budget).
 */

import { createVersionsWaitingPoll } from "./versions_waiting_poll.js";
import { parseBidPrefixForViewer } from "./versions_bid_helpers.js";
import {
  armProcessWait,
  createProcessWaitTracker,
  versionsSelectionMatches,
} from "./versions_process_ux.js";
import { lateResponseMayClaimNamedBid } from "./bid_late_response.js";
import { loadProcessWait } from "./process_wait_persist.js";
import { recoverAcceptedRun, serverPhaseForRun } from "./process_run_recover.js";
import { captureProcessWaitOwner, readProcessWaitCeiling } from "./process_wait_owner.js";
export { readProcessWaitCeiling };

/** A settings refresh keeps a selection that is still in the authorized list. */
export async function refreshVersionsSelection(deps) {
  const project = deps.projectSel.value;
  const bid = deps.bidSel.value;
  const epoch = deps.selectionEpoch();
  await deps.loadProjects(project);
  if (deps.selectionEpoch() !== epoch || deps.projectSel.value !== project) return;
  if (!bid || ![...deps.bidSel.options].some((option) => option.value === bid)) return;
  deps.bidSel.value = bid;
  await deps.loadVersions(project, bid);
}
import { announceProcessExtract } from "./process_complete_refresh.js";
import { TOPICS } from "./event_topics.js";
import { replayPendingProcessWait } from "./sharepoint_pull_process_wait.js";

/**
 * Process wait tracker + poll + event arm — owned outside versions_panel.
 * @param {{
 *   projectSel: HTMLSelectElement,
 *   bidSel: HTMLSelectElement,
 *   loadVersions: (project: string, bid: string) => Promise<unknown>,
 *   setNextStepStatus: Function,
 *   setProcessWaiting: (v: boolean) => void,
 *   eventBus: { subscribe: Function },
 *   topic: string,
 *   refresh: () => unknown,
 *   selectBidFromPrefix?: (keyPrefix: string) => unknown,
 * }} deps
 */
function _viewingWaitBid(processWait, deps) {
  const waiting = String(processWait?.prefix?.() || "").trim();
  if (!waiting || !deps?.projectSel) return true;
  const parsed = parseBidPrefixForViewer(waiting);
  if (!parsed?.project) return true;
  return versionsSelectionMatches(
    deps.projectSel.value,
    deps.bidSel?.value,
    parsed.project,
    parsed.bid,
  );
}

export function createVersionsProcessSession(deps) {
  const processWait = createProcessWaitTracker();
  /** @type {string[]} */
  let lastOpenableRunIds = [];
  const viewingWaitBid = () => _viewingWaitBid(processWait, deps);
  const waitingPoll = createVersionsWaitingPoll({
    intervalMs: 4000,
    // ~15 min fallback when expires_at is absent on the payload (NS-44).
    maxTicks: 225,
    shouldGiveUp: (ticks, maxTicks) =>
      processWait.expiresAtMs?.() > 0 ? Date.now() >= processWait.expiresAtMs() : ticks >= maxTicks,
    refresh: async (isCurrent) => {
      if (!viewingWaitBid()) return false;
      const project = deps.projectSel.value;
      const bid = deps.bidSel.value;
      if (!project || !bid) return false;
      // Quiet: fetch + wait resolve only; skip DOM wipe when list unchanged.
      await deps.loadVersions(project, bid, { quiet: true });
      if (!isCurrent() || !viewingWaitBid()) return false;
      const done = processWait.isSatisfied(lastOpenableRunIds);
      if (done) {
        announceProcessExtract(deps.eventBus, { prefix: processWait.prefix?.() });
      }
      return done;
    },
    onStillWaiting: () => readProcessWaitCeiling({
      processWait,
      prefix: processWait.prefix?.(),
      runId: processWait.expectRunId?.(),
      stillViewing: viewingWaitBid,
      setServerPhase: (phase) => processWait.setServerPhase?.(phase),
      setNextStepStatus: deps.setNextStepStatus,
    }),
    onGiveUp: () => {
      processWait.clear();
      deps.setProcessWaiting(false);
    },
    onWaitingChange: deps.setProcessWaiting,
  });
  const processWaitApi = bindVersionsProcessWait({
    processWait,
    waitingPoll,
    setProcessWaiting: deps.setProcessWaiting,
    getOpenableRunIds: () => lastOpenableRunIds,
    eventBus: deps.eventBus,
    topic: deps.topic,
    refresh: deps.refresh,
    selectBidFromPrefix: deps.selectBidFromPrefix,
    selectionMatchesPrefix: (keyPrefix) => {
      const parsed = parseBidPrefixForViewer(keyPrefix);
      if (!parsed?.project) return true;
      const project = String(deps.projectSel?.value || "").trim();
      const bid = String(deps.bidSel?.value || "").trim();
      if (!project) return true;
      return versionsSelectionMatches(project, bid, parsed.project, parsed.bid);
    },
  });
  return {
    processWait,
    waitingPoll,
    processWaitApi,
    noteOpenableIds(ids) {
      lastOpenableRunIds = Array.isArray(ids) ? ids : [...(ids || [])];
      processWait.adoptBaselineIfEmpty(lastOpenableRunIds);
    },
  };
}

/**
 * Point Versions dropdowns at the upload keyPrefix before Process wait refresh.
 * @param {{
 *   projectSel: HTMLSelectElement,
 *   bidSel: HTMLSelectElement,
 *   loadProjects: (project?: string) => Promise<unknown>,
 *   parseBidPrefixForViewer: (p: string) => { project: string, bid: string }|null,
 *   coerceBidSlugToAvailable: Function,
 *   bidOptions: (sel: HTMLSelectElement) => string[],
 * }} deps
 */
export function makeSelectBidFromPrefix(deps) {
  const {
    projectSel,
    bidSel,
    loadProjects,
    parseBidPrefixForViewer,
    coerceBidSlugToAvailable,
    bidOptions,
  } = deps;
  return async (keyPrefix) => {
    const epoch = typeof deps.selectionEpoch === "function" ? deps.selectionEpoch() : null;
    const moved = () => epoch != null && deps.selectionEpoch() !== epoch;
    const parsed = parseBidPrefixForViewer(keyPrefix);
    if (!parsed?.project) return;
    if (moved()) return;
    if (projectSel.value !== parsed.project) {
      await loadProjects(parsed.project);
    }
    if (moved()) return;
    const bid = coerceBidSlugToAvailable(parsed.bid, bidOptions(bidSel));
    if (moved()) return;
    if (bid && bidSel.value !== bid) bidSel.value = bid;
  };
}

/**
 * @param {{
 *   processWait: {
 *     begin: Function,
 *     isActive: Function,
 *     clear: Function,
 *     prefix?: Function,
 *     adoptBaselineIfEmpty?: Function,
 *   },
 *   waitingPoll: { start: Function, stop: Function },
 *   setProcessWaiting: (v: boolean) => void,
 *   getOpenableRunIds: () => Iterable<string>,
 *   eventBus: { subscribe: Function },
 *   topic: string,
 *   refresh: () => unknown,
 *   selectBidFromPrefix?: (keyPrefix: string) => unknown,
 * }} deps
 */
export function bindVersionsProcessWait(deps) {
  const {
    processWait,
    waitingPoll,
    setProcessWaiting,
    getOpenableRunIds,
    eventBus,
    topic,
    refresh,
    selectBidFromPrefix,
  } = deps;

  /**
   * @param {string} prefix
   * @param {{ runId?: string, expectRunId?: string }} [opts]
   */
  const arm = async (prefix, opts = {}) => {
    const keyPrefix = String(prefix || "").trim();
    if (!keyPrefix) return;
    const visibleName =
      typeof document !== "undefined"
        ? document.querySelector("#bid_panel .bid-prefix-input")?.value
        : "";
    const namedOk = lateResponseMayClaimNamedBid(keyPrefix, visibleName);
    const selectionOk =
      typeof deps.selectionMatchesPrefix !== "function" ||
      deps.selectionMatchesPrefix(keyPrefix) !== false;
    let expectRunId = String(opts.expectRunId || opts.runId || "").trim();
    // Seed this bid's operation before any await. A Versions paint that
    // lands during selection must not skip the busy row as unchanged.
    const needsSelect =
      opts.adoptSelection !== false &&
      namedOk &&
      selectionOk &&
      typeof selectBidFromPrefix === "function";
    armProcessWait(processWait, {
      openableRunIds: selectionOk ? getOpenableRunIds() || [] : [],
      keyPrefix,
      expectRunId,
      expiresAt: opts.expiresAt ?? opts.expires_at,
      setProcessWaiting,
      waitingPoll,
      poll: opts.poll,
    });
    let ownsWait = captureProcessWaitOwner(processWait);
    // A click passes paint:false so its own button stays the one that
    // receives the 503 or the dry-run accept. Event-bus arms still paint.
    const paint = opts.paint !== false;
    if (paint && !needsSelect && selectionOk) {
      try {
        void refresh();
      } catch {
        /* list seed is best-effort */
      }
    }
    if (!expectRunId) {
      try {
        const pending = loadProcessWait();
        if (pending && pending.keyPrefix === keyPrefix && !String(pending.runId || "").trim()) {
          const found = await recoverAcceptedRun(keyPrefix, { afterMs: pending.at });
          if (!ownsWait()) return;
          if (found?.unread) {
            processWait.setServerPhase?.("unknown");
          } else if (found?.runId) {
            expectRunId = found.runId;
            processWait.setExpectRunId?.(expectRunId);
            ownsWait = captureProcessWaitOwner(processWait);
            setProcessWaiting(true, { prefix: keyPrefix, runId: expectRunId });
          }
        }
      } catch {
        /* a missing receipt stays an unnamed wait — never a second POST */
      }
    }
    if (expectRunId) {
      let seenExpiresAt = "";
      const phase = await serverPhaseForRun(keyPrefix, expectRunId, {
        onExpiresAt: (iso) => {
          seenExpiresAt = iso;
        },
      });
      if (!ownsWait()) return;
      if (seenExpiresAt && !(processWait.expiresAtMs?.() > 0)) {
        processWait.setExpiresAt?.(seenExpiresAt);
      }
      // Absent keeps the seeded running wait. Unknown must not stay "running".
      if (phase === "failed" || phase === "unknown") {
        processWait.setServerPhase?.(phase);
      }
      if (phase === "failed") {
        try {
          waitingPoll.stop();
        } catch {
          /* poll stop is best-effort */
        }
        setProcessWaiting(false);
      }
    }
    if (needsSelect) {
      try {
        await selectBidFromPrefix(keyPrefix);
      } catch {
        /* selection is best-effort — the tracker is already armed */
      }
    }
    // Refresh after the bid is selected so the receipt row can paint busy.
    // Failed and unknown are already on the tracker; this paint reads them.
    if (!paint) return;
    if (needsSelect && selectionOk && processWait.serverPhase?.() !== "failed") {
      try {
        await refresh();
      } catch {
        /* list seed is best-effort */
      }
    } else if (selectionOk && processWait.serverPhase?.() === "failed") {
      try {
        await refresh();
      } catch {
        /* a failed operation must clear the busy row */
      }
    }
  };

  const unsubWait = eventBus.subscribe(topic, (payload) => {
    return arm(payload?.keyPrefix, {
      runId: payload?.runId,
      expectRunId: payload?.expectRunId,
      expiresAt: payload?.expiresAt ?? payload?.expires_at,
    });
  });
  replayPendingProcessWait(arm);

  // A new server Pull lifts leftover Process — re-paint Versions so
  // Request reprocess is visible without a second Versions open.
  const unsubPull =
    typeof eventBus.subscribe === "function"
      ? eventBus.subscribe(TOPICS.WORKSPACE_FILES_PULLED, (payload) => {
          if (Number(payload?.count) <= 0) return;
          try {
            void refresh?.();
          } catch {
            /* leftover re-paint is best-effort */
          }
        })
      : () => {};

  return {
    arm: (prefix, opts = {}) => arm(prefix, opts),
    startWaitingPoll: (opts = {}) => {
      void arm(opts?.keyPrefix || opts?.prefix, {
        runId: opts?.runId,
        expectRunId: opts?.expectRunId,
        expiresAt: opts?.expiresAt ?? opts?.expires_at,
      });
    },
    disposeWait: () => {
      try {
        unsubWait?.();
      } catch {
        /* best-effort */
      }
      try {
        unsubPull?.();
      } catch {
        /* best-effort */
      }
    },
  };
}
