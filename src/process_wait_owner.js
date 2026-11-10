/** A server read belongs to the wait generation, bid and run that started it. */
import { reconcileAtWaitCeiling } from "./process_wait_ceiling.js";

export function captureProcessWaitOwner(wait) {
  if (!wait) return () => true;
  const generation = wait.generation?.();
  const prefix = wait.prefix?.();
  const runId = wait.expectRunId?.();
  return () => wait.isActive?.() !== false &&
    wait.generation?.() === generation && wait.prefix?.() === prefix &&
    wait.expectRunId?.() === runId;
}

/** Suppress obsolete status and cleanup; leaving a view still expires its own wait. */
export function readProcessWaitCeiling(opts = {}) {
  const ownsWait = captureProcessWaitOwner(opts.processWait);
  const viewing = typeof opts.stillViewing === "function" ? opts.stillViewing : () => true;
  const finish = (result) => {
    if (ownsWait()) {
      try {
        opts.afterRead?.();
      } catch {
        /* stopping the owning wait is best-effort */
      }
    }
    return result;
  };
  return Promise.resolve(reconcileAtWaitCeiling({
    ...opts, stillViewing: () => ownsWait() && viewing(),
  })).then(finish, finish);
}
