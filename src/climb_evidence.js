/**
 * Climb evidence — a local witness log for loops-to-outcome (Milestone 3).
 *
 * First-seen timestamps per checkpoint + taught-Chat turn counts, per bid,
 * in localStorage. A witness, not analytics: zero network, no dashboard,
 * no invented numbers — absent checkpoints stay absent, never 0-as-green.
 */

import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { dayOneBidKey } from "./day_one_parts_evidence.js";
import { bidIsOpened } from "./runtime_waiting_on.js";
import { isSosPatternGreen } from "./sos_doctrine.js";
import {
  bidContext as _bidContext,
  partsBankPartTypes as _partsBankPartTypes,
  processWaiting as _processWaiting,
  dfmaState as _dfmaState,
} from "./state/stores.js";

export { dayOneBidKey } from "./day_one_parts_evidence.js";

export const CLIMB_EVIDENCE_KEY = "luxon.climbEvidence.v1";

export const CLIMB_CHECKPOINTS = Object.freeze([
  "upload",
  "process",
  "open",
  "types",
  "pattern",
  "onm",
  "withdraw",
]);

const CHAT_KINDS = Object.freeze(["oe", "sos", "unmatched"]);

function _storage(storage) {
  try {
    return storage || globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function _key(bidKeyOrContext) {
  return typeof bidKeyOrContext === "string"
    ? bidKeyOrContext.trim()
    : dayOneBidKey(bidKeyOrContext);
}

function _readAll(store) {
  try {
    const raw = store?.getItem?.(CLIMB_EVIDENCE_KEY);
    const data = raw ? JSON.parse(raw) : null;
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

function _writeAll(store, data) {
  try {
    store?.setItem?.(CLIMB_EVIDENCE_KEY, JSON.stringify(data));
  } catch {
    /* private mode / quota — witness stays best-effort */
  }
}

/**
 * Witness a checkpoint for a bid. First write wins — a witness never moves.
 * @param {string} checkpointId one of CLIMB_CHECKPOINTS
 * @param {string|object|null|undefined} bidKeyOrContext
 * @param {{ at?: number, storage?: Storage|null }} [opts]
 */
export function record(checkpointId, bidKeyOrContext, opts = {}) {
  const id = String(checkpointId || "").trim();
  if (!CLIMB_CHECKPOINTS.includes(id)) return;
  const key = _key(bidKeyOrContext);
  if (!key) return;
  const store = _storage(opts.storage);
  if (!store) return;
  const all = _readAll(store);
  const row = all[key] && typeof all[key] === "object" ? all[key] : {};
  const seen =
    row.firstSeenAt && typeof row.firstSeenAt === "object" ? row.firstSeenAt : {};
  if (Number.isFinite(Number(seen[id]))) return;
  seen[id] = Number(opts.at) > 0 ? Number(opts.at) : Date.now();
  row.firstSeenAt = seen;
  all[key] = row;
  _writeAll(store, all);
}

/**
 * Count a classified local Chat turn (taught-sentence hit rate witness).
 * @param {"oe"|"sos"|"unmatched"} kind
 * @param {string|object|null|undefined} [bidKeyOrContext] defaults to live bid
 * @param {{ storage?: Storage|null }} [opts]
 */
export function recordChatTurn(kind, bidKeyOrContext, opts = {}) {
  const k = String(kind || "").trim();
  if (!CHAT_KINDS.includes(k)) return;
  const key = _key(
    bidKeyOrContext !== undefined ? bidKeyOrContext : _bidContext.get?.(),
  );
  if (!key) return;
  const store = _storage(opts.storage);
  if (!store) return;
  const all = _readAll(store);
  const row = all[key] && typeof all[key] === "object" ? all[key] : {};
  const turns =
    row.chatTurns && typeof row.chatTurns === "object"
      ? row.chatTurns
      : { oe: 0, sos: 0, unmatched: 0 };
  turns[k] = (Number(turns[k]) || 0) + 1;
  row.chatTurns = turns;
  all[key] = row;
  _writeAll(store, all);
}

/**
 * @param {string|object|null|undefined} bidKeyOrContext
 * @param {Storage|null} [storage]
 * @returns {{ firstSeenAt: Record<string, number>, chatTurns: { oe: number, sos: number, unmatched: number } }}
 */
export function readClimbEvidence(bidKeyOrContext, storage = null) {
  const empty = { firstSeenAt: {}, chatTurns: { oe: 0, sos: 0, unmatched: 0 } };
  const key = _key(bidKeyOrContext);
  if (!key) return empty;
  const store = _storage(storage);
  if (!store) return empty;
  const row = _readAll(store)[key];
  if (!row || typeof row !== "object") return empty;
  return {
    firstSeenAt:
      row.firstSeenAt && typeof row.firstSeenAt === "object"
        ? { ...row.firstSeenAt }
        : {},
    chatTurns: {
      oe: Number(row.chatTurns?.oe) || 0,
      sos: Number(row.chatTurns?.sos) || 0,
      unmatched: Number(row.chatTurns?.unmatched) || 0,
    },
  };
}

/**
 * One honest quiet line. Deltas only from witnessed pairs — never invented.
 * @param {{ firstSeenAt?: Record<string, number>, chatTurns?: { oe?: number, sos?: number, unmatched?: number } }} [evidence]
 * @returns {string}
 */
export function formatClimbWitnessLine(evidence = {}) {
  const seen = evidence.firstSeenAt || {};
  const parts = [];
  const gap = (a, b, label) => {
    const from = Number(seen[a]);
    const to = Number(seen[b]);
    if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return;
    const min = Math.round((to - from) / 60000);
    parts.push(`${label} ${min} min`);
  };
  gap("open", "types", "Open→types");
  gap("types", "pattern", "types→Pattern");
  gap("pattern", "withdraw", "Pattern→Withdraw");
  const oe = Number(evidence.chatTurns?.oe) || 0;
  if (oe > 0) parts.push(`${oe} OE turn${oe === 1 ? "" : "s"}`);
  if (!parts.length) return "Not checked yet";
  return `Climb witness: ${parts.join(" · ")}`;
}

/**
 * Subscribe existing signals — no new topics, no fetch, no DOM.
 * Witnesses: upload (ingest row), process (waiting flips true), open
 * (bid:context_changed with an Opened context), types (live count > 0),
 * pattern (SOS Pattern green), withdraw (deliverable_withdrawn pulse).
 * ONM bind is recorded at its own success site, not here.
 * @param {object} [opts]
 * @returns {() => void}
 */
export function bindClimbEvidence(opts = {}) {
  const bus = opts.bus || eventBus;
  const storage = opts.storage || null;
  const bidStore = opts.bidContextStore || _bidContext;
  const partTypesStore = opts.partTypesStore || _partsBankPartTypes;
  const processStore = opts.processWaitingStore || _processWaiting;
  const dfmaStore = opts.dfmaStateStore || _dfmaState;
  const liveBid = () => bidStore.get?.() || null;
  const unsubs = [];

  const sub = (topic, fn) => {
    try {
      const off = bus.subscribe?.(topic, fn);
      if (typeof off === "function") unsubs.push(off);
    } catch {
      /* bus optional */
    }
  };

  sub(TOPICS.INGEST_ROW_ADDED, () => record("upload", liveBid(), { storage }));
  sub(TOPICS.BID_CONTEXT_CHANGED, (payload) => {
    const ctx = payload && typeof payload === "object" ? payload : liveBid();
    if (bidIsOpened(ctx)) record("open", ctx, { storage });
  });
  sub(TOPICS.DECISION_ROW_ADDED, (payload) => {
    if (String(payload?.kind || "") === "deliverable_withdrawn") {
      record("withdraw", liveBid(), { storage });
    }
  });
  sub(TOPICS.DFMA_STATE_UPDATED, () => {
    const dfma = dfmaStore.get?.() || null;
    if (isSosPatternGreen(dfma?.sosLadder)) {
      record("pattern", liveBid(), { storage });
    }
  });

  const storeSub = (store, fn) => {
    if (store && typeof store.subscribe === "function") {
      unsubs.push(store.subscribe(fn));
    }
  };
  storeSub(partTypesStore, (n) => {
    if (Number(n) > 0) record("types", liveBid(), { storage });
  });
  storeSub(processStore, (waiting) => {
    if (waiting) record("process", liveBid(), { storage });
  });

  return () => {
    for (const off of unsubs) {
      try {
        off?.();
      } catch {
        /* idempotent */
      }
    }
  };
}
