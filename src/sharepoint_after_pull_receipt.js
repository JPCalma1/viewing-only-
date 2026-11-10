import { tr } from "./i18n.js";

/**
 * Server Pull `after_pull` receipt — the dry ticket the gateway already started.
 *
 * `trigger=files_arrived` is the only Process start this module will name.
 * A live publish accept uses the same trigger with a non-dry run id.
 * A missing / skipped after_pull stays silent. Never invent a dry. Never
 * publish live. The destination prefix is the Pull request, not a body echo.
 */

/**
 * @param {unknown} raw pull-to-bid `after_pull`
 * @param {string} prefix bid key_prefix used for this Pull
 * @returns {{ trigger: string, prefix: string, run_id: string, ticket_id: string } | null}
 */
export const PROCESS_ALREADY =
  "Process is already running — watch Versions, then Open.";
export const PROCESS_GATE =
  "Process did not start — a human release gate is holding this bid. The files are in the bid.";
export const PROCESS_REFUSED =
  "Process did not start — the publish runner did not accept this bid. The files are in the bid.";

export function readAfterPull(raw, prefix) {
  const dest = String(prefix || "").trim();
  if (!dest) return null;
  if (!raw || typeof raw !== "object") return null;
  const trigger = String(raw.trigger || "").trim();
  const process = String(raw.process || "").trim();
  if (trigger !== "files_arrived") {
    return process ? { trigger: "", prefix: dest, process, run_id: "", ticket_id: "" } : null;
  }
  return {
    trigger,
    prefix: dest,
    process,
    run_id: String(raw.run_id || "").trim(),
    ticket_id: String(raw.ticket_id || "").trim(),
  };
}

/**
 * Hang the receipt on the transferred array so announce can read it after
 * `filter`/`map` of rows. A new filtered array without this attach loses it.
 * @param {object[]} rows
 * @param {{ trigger?: string } | null} afterPull
 * @returns {object[]}
 */
export function attachAfterPull(rows, afterPull) {
  if (!Array.isArray(rows) || !afterPull || afterPull.trigger !== "files_arrived") {
    return rows;
  }
  rows.afterPull = afterPull;
  return rows;
}

/**
 * @param {{ trigger?: string, prefix?: string, run_id?: string } | null} afterPull
 * @returns {{ source: string, keyPrefix: string, runId: string, expectRunId: string } | null}
 */
export function afterPullWaitPayload(afterPull) {
  const dest = String(afterPull?.prefix || "").trim();
  if (!afterPull || afterPull.trigger !== "files_arrived" || !dest) return null;
  const runId = String(afterPull.run_id || "").trim();
  return {
    source: "sharepoint_pull",
    keyPrefix: dest,
    runId,
    expectRunId: runId,
  };
}

/**
 * Dry Process never writes an Open row. A named ticket / dry- run is Approve
 * next — do not arm the Versions openable poll. Live publish still waits.
 * @param {{ trigger?: string, prefix?: string, run_id?: string, ticket_id?: string } | null} afterPull
 * @returns {{
 *   kind: "approve" | "ticket",
 *   armWait: boolean,
 *   ticket: string,
 *   runId: string,
 *   keyPrefix: string,
 * } | null}
 */
export function pullProcessNext(afterPull) {
  const wait = afterPullWaitPayload(afterPull);
  const process = String(afterPull?.process || "").trim();
  if (!wait && (process === "publish_in_flight" || process === "debounced")) {
    const dest = String(afterPull?.prefix || "").trim();
    if (!dest) return null;
    return { kind: "ticket", armWait: false, ticket: "", runId: "", keyPrefix: dest };
  }
  if (!wait) return null;
  const ticket = String(afterPull.ticket_id || "").trim();
  const runId = String(afterPull.run_id || wait.runId || "").trim();
  const dry = runId.startsWith("dry-") || Boolean(ticket);
  // A finished dry ticket is Approve. A document child still writing the
  // openable review is the same wait Versions already polls.
  if (dry && process !== "publish_in_flight") {
    return { kind: "approve", armWait: false, ticket, runId, keyPrefix: wait.keyPrefix };
  }
  return { kind: "ticket", armWait: runId !== "", ticket, runId, keyPrefix: wait.keyPrefix };
}

/**
 * Status clause after files_arrived. Empty when after_pull is not a Process start.
 * @param {{ trigger?: string, prefix?: string, run_id?: string, ticket_id?: string } | null} afterPull
 * @returns {string}
 */
export function processMissLine(afterPull) {
  const reason = String(afterPull?.process || "").trim();
  if (!reason || reason === "publish_in_flight" || reason === "debounced") return "";
  if (reason === "release_gate_blocked") return tr(PROCESS_GATE);
  return tr(PROCESS_REFUSED);
}

export function afterPullNextLine(afterPull) {
  const next = pullProcessNext(afterPull);
  if (!next) return "";
  const tail = next.kind === "approve"
    ? "Approve on Platform Command writes live; then Open."
    : "watch Versions, then Open.";
  return next.ticket
    ? `Process ticket ${next.ticket} is running — ${tail}`
    : `Process started — ${tail}`;
}

/**
 * Persistent status after a server transfer. Ticket only when files_arrived.
 * @param {{ n: number, afterPull?: object | null, warning?: string }} opts
 */
export function serverTransferredLine({ n, afterPull = null, warning = "" }) {
  const count = `${n} file${n === 1 ? "" : "s"} transferred server-side — already in the bid package (no local upload needed).`;
  const next = afterPullNextLine(afterPull);
  const miss = processMissLine(afterPull);
  const already = String(afterPull?.process || "").trim();
  const running =
    already === "publish_in_flight" || already === "debounced" ? tr(PROCESS_ALREADY) : "";
  const clause = next ? ` ${next}` : running ? ` ${running}` : miss ? ` ${miss}` : " Process when ready, then Open in Versions.";
  return `${count}${clause}${warning}`;
}

/**
 * Advisory toast on the transfer itself (picker). Same ticket rule.
 * @param {number} okCount
 * @param {number} failCount
 * @param {string} failNames
 * @param {object | null} afterPull
 */
export function transferToastLine(okCount, failCount, failNames, afterPull) {
  const files = `${okCount} file${okCount === 1 ? "" : "s"} transferred server-side into the bid package`;
  if (failCount) {
    return `${files} — ${failCount} failed (${failNames}). Pull the failed ones normally.`;
  }
  const wait = afterPullWaitPayload(afterPull);
  const ticket = String(afterPull?.ticket_id || afterPull?.run_id || "").trim();
  if (wait && ticket) {
    return `${files} — no double download. Process ticket ${ticket} is running.`;
  }
  if (wait) {
    return `${files} — no double download. Process started.`;
  }
  const running = String(afterPull?.process || "").trim();
  if (running === "publish_in_flight" || running === "debounced") {
    return `${files} — no double download. ${tr(PROCESS_ALREADY)}`;
  }
  const miss = processMissLine(afterPull);
  if (miss) return `${files} — no double download. ${miss}`;
  return `${files} — no double download. Process when ready.`;
}
