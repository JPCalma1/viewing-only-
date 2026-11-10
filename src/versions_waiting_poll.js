/**
 * Auto-refresh Versions while Process is still publishing openable snapshots.
 * Kept out of versions_panel.js so the panel stays under the line budget.
 */

/**
 * Polls until an openable snapshot appears. Continues even if Versions is
 * closed — operators often leave the panel while Process runs.
 *
 * After ``maxTicks`` with no new openable, hard-stops and calls ``onGiveUp``
 * so the UI cannot stay on Processing… forever (employee report: stuck from
 * 4:40pm with Process already finished on the runner).
 *
 * @param {{
 *   refresh: (isCurrent: () => boolean) => Promise<boolean>,
 *   intervalMs?: number,
 *   maxTicks?: number,
 *   onStillWaiting?: () => void,
 *   onGiveUp?: () => void,
 *   onWaitingChange?: (waiting: boolean) => void,
 *   setIntervalFn?: typeof setInterval,
 *   clearIntervalFn?: typeof clearInterval,
 * }} opts
 * @returns {{ start: () => void, stop: () => void }}
 */
export function createVersionsWaitingPoll({
  refresh,
  intervalMs = 4000,
  maxTicks = 150,
  shouldGiveUp,
  onStillWaiting,
  onGiveUp,
  onWaitingChange,
  setIntervalFn = setInterval,
  clearIntervalFn = clearInterval,
} = {}) {
  let timer = null;
  let ticks = 0;
  let generation = 0;
  let inFlight = false;
  const reachedCeiling = () =>
    typeof shouldGiveUp === "function" ? Boolean(shouldGiveUp(ticks, maxTicks)) : ticks >= maxTicks;

  function stop() {
    generation += 1;
    inFlight = false;
    if (timer != null) {
      clearIntervalFn(timer);
      timer = null;
    }
    ticks = 0;
    try {
      onWaitingChange?.(false);
    } catch {
      /* best-effort */
    }
  }

  function giveUp(isCurrent) {
    if (!isCurrent()) return;
    let pending;
    try {
      pending = onStillWaiting?.();
    } catch {
      pending = null;
    }
    const finish = () => {
      if (!isCurrent()) return;
      try { onGiveUp?.(); } catch { /* give-up is best-effort */ }
      if (isCurrent()) stop();
    };
    if (pending && typeof pending.then === "function") {
      pending.then(finish, finish);
      return;
    }
    finish();
  }

  function start() {
    const cycle = ++generation;
    const isCurrent = () => cycle === generation;
    inFlight = false;
    // Restart without clearing processWaiting (stop()→false→true flicker made
    // Suggested next / rows look like Process died during double-arm).
    if (timer != null) {
      clearIntervalFn(timer);
      timer = null;
    }
    ticks = 0;
    try {
      onWaitingChange?.(true);
    } catch {
      /* best-effort */
    }
    timer = setIntervalFn(async () => {
      if (!isCurrent()) return;
      ticks += 1;
      // Count elapsed polling slots even if a request hangs; never stack reads.
      if (inFlight) {
        if (reachedCeiling()) giveUp(isCurrent);
        return;
      }
      inFlight = true;
      try {
        const hasOpenable = await refresh(isCurrent);
        if (!isCurrent()) return;
        if (hasOpenable) {
          stop();
          return;
        }
      } catch {
        /* transient read failure keeps this cycle waiting */
      } finally {
        // An obsolete response must not unlock a newer cycle's active request.
        if (isCurrent()) inFlight = false;
      }
      if (isCurrent() && reachedCeiling()) giveUp(isCurrent);
    }, intervalMs);
  }

  return { start, stop };
}
