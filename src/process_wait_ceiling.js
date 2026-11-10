/**
 * The browser wait ceiling is not the server result.
 * Read the named operation before painting a failure.
 */

import { recoverAcceptedRun, serverPhaseForRun } from "./process_run_recover.js";
import { processNextPointer } from "./process_next_pointer.js";

const FAILED = processNextPointer("versions", "failed").message;
const UNKNOWN = processNextPointer("versions", "unknown").message;
const RUNNING = processNextPointer("versions", "running").message;
const ABSENT = processNextPointer("versions", "absent").message;

/**
 * @param {{
 *   prefix?: string,
 *   runId?: string,
 *   stillViewing?: () => boolean,
 *   setServerPhase?: (phase: string) => void,
 *   setNextStepStatus?: (stepId: string, cls?: string, message?: string) => void,
 *   serverPhaseForRun?: typeof serverPhaseForRun,
 *   recoverAcceptedRun?: typeof recoverAcceptedRun,
 *   afterMs?: number,
 * }} opts
 */
export async function reconcileAtWaitCeiling(opts = {}) {
  const still = typeof opts.stillViewing === "function" ? opts.stillViewing : () => true;
  if (!still()) return { painted: false, phase: "", runId: "" };
  const prefix = String(opts.prefix || "").trim();
  let runId = String(opts.runId || "").trim();
  const read = typeof opts.serverPhaseForRun === "function" ? opts.serverPhaseForRun : serverPhaseForRun;
  const recover = typeof opts.recoverAcceptedRun === "function" ? opts.recoverAcceptedRun : recoverAcceptedRun;
  let phase = "absent";
  if (prefix && !runId) {
    try {
      const accepted = await recover(prefix, { afterMs: opts.afterMs });
      if (accepted?.unread) phase = "unknown";
      else runId = String(accepted?.runId || "").trim();
    } catch {
      phase = "unknown";
    }
  }
  if (prefix && runId && phase !== "unknown") {
    try {
      phase = await read(prefix, runId);
    } catch {
      phase = "unknown";
    }
  }
  if (!still()) return { painted: false, phase, runId };
  const paint = opts.setNextStepStatus;
  if (phase === "failed") {
    opts.setServerPhase?.("failed");
    paint?.("process_failed", "versions-status-error", FAILED);
    return { painted: true, phase, runId };
  }
  if (phase === "unknown") {
    opts.setServerPhase?.("unknown");
    paint?.("waited_too_long", "versions-status-error", UNKNOWN);
    return { painted: true, phase, runId };
  }
  if (phase === "running") {
    opts.setServerPhase?.("running");
    paint?.("process_running", "versions-status-ok", RUNNING);
    return { painted: true, phase, runId };
  }
  paint?.("process_absent", "versions-status-error", ABSENT);
  return { painted: true, phase: "absent", runId };
}
