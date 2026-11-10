/**
 * Find a Process the server already accepted when the browser lost the
 * response. Reads the dry-run list. Does not POST.
 */

import { listDryRuns } from "./runtime_dryrun_client.js";

const SKEW_MS = 60_000;

/**
 * @param {object|null|undefined} row
 * @returns {"rejected"|"timed-out"|"failed"|"partial"|"dry-run"|"completed"}
 */
export function receiptKind(row) {
  const man = row && typeof row.manifest === "object" && row.manifest ? row.manifest : {};
  const status = String(man.status || row?.status || "").trim().toLowerCase();
  const exit = man.exit_status;
  const exitText = String(exit ?? "").trim().toLowerCase();
  if (status === "rejected" || exitText === "rejected") return "rejected";
  if (status === "timeout" || status === "timed-out" || exitText === "timeout" || exitText === "timed-out") {
    return "timed-out";
  }
  if (status === "partial") return "partial";
  if (status === "failed" || (exitText && exitText !== "0" && status !== "running" && status !== "dry-run" && status !== "partial")) {
    return "failed";
  }
  if (status === "running" || status === "dry-run") return "dry-run";
  if (man.finished || status === "done" || status === "completed" || status === "accepted") return "completed";
  return "dry-run";
}

/** A dry-run receipt is never a live Open row. */
export function receiptOpensLive() {
  return false;
}

/**
 * @param {unknown} runs
 * @param {{ afterMs?: number, ignoreIds?: Iterable<string> }} [opts]
 * @returns {{ runId: string, kind: string, liveOpen: false }|null}
 */
export function pickAcceptedRun(runs, opts = {}) {
  const after = Number(opts.afterMs) || 0;
  const ignore = new Set([...(opts.ignoreIds || [])].map((id) => String(id || "").trim()).filter(Boolean));
  /** @type {{ runId: string, kind: string, started: number }[]} */
  const hits = [];
  for (const row of Array.isArray(runs) ? runs : []) {
    const man = row && typeof row.manifest === "object" && row.manifest ? row.manifest : {};
    const runId = String(row?.run_id || man.run_id || "").trim();
    if (!runId || ignore.has(runId)) continue;
    const started = Date.parse(String(man.started || row?.started || ""));
    if (after && Number.isFinite(started) && started + SKEW_MS < after) continue;
    if (after && !Number.isFinite(started)) continue;
    hits.push({ runId, kind: receiptKind(row), started: Number.isFinite(started) ? started : 0 });
  }
  if (!hits.length) return null;
  hits.sort((a, b) => b.started - a.started);
  return { runId: hits[0].runId, kind: hits[0].kind, liveOpen: false };
}

/**
 * The named dry-run receipt. Absent and unreadable stay distinct from failed.
 * A finished dry is not a live Open, so it stays `running` for the openable wait.
 * @param {unknown} runs
 * @param {string} runId
 * @returns {"failed"|"running"|"absent"}
 */
export function phaseForRunId(runs, runId) {
  const id = String(runId || "").trim();
  if (!id) return "absent";
  for (const row of Array.isArray(runs) ? runs : []) {
    const man = row && typeof row.manifest === "object" && row.manifest ? row.manifest : {};
    const found = String(row?.run_id || man.run_id || "").trim();
    if (found !== id) continue;
    const kind = receiptKind(row);
    if (kind === "failed" || kind === "rejected" || kind === "timed-out") return "failed";
    return "running";
  }
  return "absent";
}

export function expiresAtForRunId(runs, runId) {
  const id = String(runId || "").trim();
  if (!id) return "";
  for (const row of Array.isArray(runs) ? runs : []) {
    const man = row && typeof row.manifest === "object" && row.manifest ? row.manifest : {};
    const found = String(row?.run_id || man.run_id || "").trim();
    if (found !== id) continue;
    return String(row?.expires_at || row?.expiresAt || man.expires_at || man.expiresAt || "").trim();
  }
  return "";
}

/**
 * @param {string} keyPrefix
 * @param {string} runId
 * @param {{ list?: typeof listDryRuns, onExpiresAt?: (iso: string) => void }} [opts]
 * @returns {Promise<"failed"|"running"|"absent"|"unknown">}
 */
export async function serverPhaseForRun(keyPrefix, runId, opts = {}) {
  const id = String(runId || "").trim();
  if (!id) return "absent";
  const list = typeof opts.list === "function" ? opts.list : listDryRuns;
  let body;
  try {
    body = await list(keyPrefix);
  } catch {
    return "unknown";
  }
  const exp = expiresAtForRunId(body?.runs, id) || String(body?.expires_at || body?.expiresAt || "").trim();
  if (exp && typeof opts.onExpiresAt === "function") {
    try {
      opts.onExpiresAt(exp);
    } catch {
      /* best-effort */
    }
  }
  return phaseForRunId(body?.runs, id);
}

/**
 * @param {string} keyPrefix
 * @param {{ afterMs?: number, ignoreIds?: Iterable<string>, list?: typeof listDryRuns }} [opts]
 */
export async function recoverAcceptedRun(keyPrefix, opts = {}) {
  const prefix = String(keyPrefix || "").trim().replace(/\/+$/, "");
  if (!prefix) return null;
  const list = typeof opts.list === "function" ? opts.list : listDryRuns;
  let body;
  try {
    body = await list(prefix);
  } catch {
    return { unread: true, runId: "", kind: "unknown", liveOpen: false };
  }
  return pickAcceptedRun(body?.runs, { afterMs: opts.afterMs, ignoreIds: opts.ignoreIds });
}
