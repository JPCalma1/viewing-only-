/**
 * NS-229. A past as-of reads decisions as they stood at a log seq — a log
 * read, never a stored picture (20 §3.3). The page opt-in is off unless
 * ?as_of_past=1, localStorage luxon.as_of_past, or
 * window.__LUXON_AS_OF_PAST. Off leaves the As of now button as it is.
 *
 * Audit 11-09 (B9): the module compares the event log's monotonic seq
 * (publish_sse_event, 07 §2.4 ordering), not wall-clock `at`, and reads
 * the real event shape { seq, kind, payload } the gateway emits
 * (decision_recorded / decision_space_changed / proposal_landed). The
 * past paint has no canvas verb.
 */

import { tr } from "../i18n.js";
import { optInOn } from "../lib/opt_in.js";

export function asOfPastEnabled(search) {
  return optInOn("as_of_past", search);
}

function seqOf(row) {
  const raw = row?.seq;
  // null / undefined / "" are unread, never seq 0 (Number(null) === 0).
  if (raw == null || raw === "") return null;
  const seq = Number(raw);
  return Number.isFinite(seq) ? seq : null;
}

/**
 * The newest published run at or before the seq. Runs carry the seq of
 * their publish event; comparison is log order, never a timestamp.
 */
export function resolveAsOfSeq(runs, seq) {
  const target = seqOf({ seq });
  if (target == null) return null;
  let best = null;
  let bestSeq = null;
  for (const row of Array.isArray(runs) ? runs : []) {
    const runSeq = seqOf(row);
    if (runSeq == null || runSeq > target) continue;
    const runId = String(row?.run_id || row?.id || "").trim();
    if (!runId) continue;
    if (bestSeq == null || runSeq > bestSeq || (runSeq === bestSeq && runId > best.run_id)) {
      best = { run_id: runId, seq: runSeq };
      bestSeq = runSeq;
    }
  }
  return best;
}

function decisionIdOf(row) {
  const payload = row?.payload && typeof row.payload === "object" ? row.payload : {};
  return String(
    payload.decision_id || payload.entry_id || payload.decision || payload.id || row?.decision_id || "",
  ).trim();
}

/**
 * The decision's state as it stood at the seq: the last decision event at
 * or before it that names the decision. No such event means undecided.
 */
export function decisionStoodAtSeq(events, decisionId, seq) {
  const target = seqOf({ seq });
  const id = String(decisionId || "").trim();
  if (target == null || !id) return "undecided";
  let stood = "undecided";
  for (const row of Array.isArray(events) ? events : []) {
    const eventSeq = seqOf(row);
    if (eventSeq == null || eventSeq > target) continue;
    const kind = String(row?.kind || "").trim();
    if (kind !== "decision_recorded" && kind !== "decision_space_changed") continue;
    if (decisionIdOf(row) !== id) continue;
    const payload = row?.payload && typeof row.payload === "object" ? row.payload : {};
    const state = String(payload.state || payload.to_state || payload.status || "").trim().toLowerCase();
    if (state === "rejected" || state === "refused" || state === "cancelled") {
      stood = "rejected";
    } else if (state) {
      stood = "decided";
    }
  }
  return stood;
}

function paintAsOfPast(host, runs, events, decisions, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  const seq = opts.seq;
  // H6 NS-229: a null seq means the log has not been read — that is unread,
  // not seq 0. With no log position to stand on, paint nothing rather than
  // guess "undecided" for every decision.
  if (seqOf({ seq }) == null) return null;
  const el = doc.createElement("div");
  el.setAttribute("data-as-of-past", "1");
  const run = resolveAsOfSeq(runs, seq);
  el.dataset.asOfRun = run?.run_id || "";
  const ids = [];
  for (const decision of Array.isArray(decisions) ? decisions : []) {
    const id = String(decision?.id || decision?.entry_id || decision?.decision_id || "").trim();
    if (id && !ids.includes(id)) ids.push(id);
  }
  // A vacuous paint (no run, no decisions) claims nothing — paint nothing.
  if (!run && !ids.length) return null;
  for (const id of ids) {
    const stood = decisionStoodAtSeq(events, id, seq);
    const line = doc.createElement("div");
    line.dataset.asOfDecision = id;
    line.dataset.asOfStood = stood;
    line.textContent = tr(stood);
    el.appendChild(line);
  }
  for (const stale of [...host.querySelectorAll("[data-as-of-past]")]) stale.remove();
  host.appendChild(el);
  return el;
}

export function paintAsOfPastIfEnabled(host, runs, events, decisions, opts = {}) {
  if (!asOfPastEnabled(opts.search)) return null;
  if (!Array.isArray(runs) || !Array.isArray(events)) return null;
  return paintAsOfPast(host, runs, events, decisions, opts);
}

// The production feed: seq'd decision events as the gateway's SSE stream
// delivers them. Only rows carrying a numeric seq are kept — a row without
// one cannot be ordered on the log and is never guessed.
const _log = [];
const LOG_CAP = 500;

export function noteAsOfSeqEvent(event) {
  if (!event || typeof event !== "object") return false;
  const seq = seqOf(event);
  if (seq == null) return false;
  _log.push({ seq, kind: String(event.kind || ""), payload: event.payload && typeof event.payload === "object" ? event.payload : {} });
  if (_log.length > LOG_CAP) _log.splice(0, _log.length - LOG_CAP);
  return true;
}

export function asOfSeqLog() {
  return _log.slice();
}
