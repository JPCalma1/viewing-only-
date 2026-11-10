/**
 * Production Command execution honesty.
 *
 * A released production_schedule.csv is an Issue — advisory rows whose
 * status stays pending until a shop records completion. Pattern green plus
 * CSV presence is not shop execution. This module reads authored statuses
 * only; it never invents running / completed / dates / throughput.
 */

function text(value) {
  return String(value == null ? "" : value).trim();
}

const COUNTED = Object.freeze(["pending", "accepted", "running", "failed", "completed"]);

/** @param {unknown} rows */
export function summarizeScheduleExecution(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const counts = {
    pending: 0,
    accepted: 0,
    running: 0,
    failed: 0,
    completed: 0,
    other: 0,
  };
  for (const row of list) {
    const status = text(row?.status).toLowerCase() || "pending";
    if (COUNTED.includes(status)) counts[status] += 1;
    else counts.other += 1;
  }
  return {
    rows: list.length,
    ...counts,
    shopExecuted: counts.running > 0 || counts.completed > 0,
  };
}

/**
 * Plan state from evidence. Never "executing" from a pending schedule.
 * @param {{
 *   hasActiveBid?: boolean,
 *   blocked?: boolean,
 *   execution?: ReturnType<typeof summarizeScheduleExecution>,
 * }} input
 */
export function runtimePlanState(input) {
  if (!input?.hasActiveBid) return "no_data";
  if (input.blocked) return "blocked";
  const execution = input.execution || summarizeScheduleExecution([]);
  if (!execution.rows) return "release_ready";
  if (execution.completed === execution.rows && execution.other === 0) return "completed";
  if (execution.failed > 0 && execution.running === 0 && execution.completed < execution.rows) {
    return "failed";
  }
  if (execution.running > 0) return "running";
  if (execution.accepted > 0 && execution.pending === 0 && execution.failed === 0) {
    return "accepted";
  }
  return "issued";
}

/** Visible English face — UI wraps these in tr(). */
export function issuedExecutionLine(execution) {
  const row = execution || summarizeScheduleExecution([]);
  if (!row.rows) {
    return "No production sequence on this bid — gates may pass; shop has not been issued work.";
  }
  if (row.completed === row.rows && row.other === 0) {
    return "Completed — every schedule row names shop completion evidence.";
  }
  if (row.failed > 0 && row.running === 0) {
    return "Failed rows are named. Pending is not shop complete. AEP AI does not manufacture.";
  }
  if (row.running > 0) {
    return "Running is a shop status on the schedule — not an AEP AI clock.";
  }
  if (row.accepted > 0 && row.pending === 0) {
    return "Accepted — shop accepted the issued rows. Completion still needs shop evidence.";
  }
  return "Issued — schedule released as pending. Shop has not executed.";
}

export function executionCountLine(execution) {
  const row = execution || summarizeScheduleExecution([]);
  return `${row.pending} pending · ${row.accepted} accepted · ${row.running} running · ${row.failed} failed · ${row.completed} completed`;
}

export function executionActorLine() {
  return "Completion needs shop evidence. AEP AI does not manufacture.";
}
