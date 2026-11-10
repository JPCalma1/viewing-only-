/**
 * Best-effort loop_context fetch + parts-bank live note for climb chrome.
 * Kept out of manufacturing_dashboard_panel.js (file budget).
 * Hydrate on Open so yellow does not wait for Platform Command.
 */

import { partsBankTypeCount } from "./empty_inputs_clearance.js";
import { noteFffWipStreams } from "./platform_fff_wip.js";
import { prefixFromBidContext, bidIsOpened } from "./active_bid_prefix.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import * as eventBus from "./event_bus.js";
import { PROCESS_EXTRACT_SOURCE } from "./process_complete_refresh.js";
import {
  bidContext,
  partsBankPartTypes,
  setPartsBankPartTypes,
} from "./state/stores.js";

/**
 * @param {string} prefix
 * @param {(path: string, init?: object) => Promise<Response>} gatewayFetch
 * @returns {Promise<object|null>}
 */
export async function fetchLoopContext(prefix, gatewayFetch = defaultLoopGatewayFetch, opts = {}) {
  const kp = String(prefix || "").trim();
  if (!kp || typeof gatewayFetch !== "function") return null;
  const args = { key_prefix: kp };
  if (opts && opts.force) args.force = true;
  try {
    const r = await gatewayFetch("/v1/runtime/tools/call", {
      method: "POST",
      body: JSON.stringify({ tool: "loop_context", args }),
    });
    if (!r || r.status === 404 || !r.ok) return null;
    const body = await r.json();
    if (!body || body.status !== "ok") return null;
    const output = body.output && typeof body.output === "object" ? body.output : null;
    if (output) notePdfReconstructionFromLoopContext(output);
    return output;
  } catch {
    return null;
  }
}

/**
 * FFF streams when the pack already carries them — never invent, never a Chat S3 walk.
 * Gateway ``loop_context_fff`` may attach a compact glance (TTL); omit → Formations.
 * @param {unknown} ctx
 * @returns {object|null}
 */
export function streamsFromLoopContext(ctx) {
  if (ctx == null || typeof ctx !== "object") return null;
  const bank =
    ctx.parts_bank && typeof ctx.parts_bank === "object" ? ctx.parts_bank : null;
  const raw = [ctx.formed_formless, ctx.streams, ctx.fff_streams, bank && bank.formed_formless].find(
    (row) => row != null && typeof row === "object" && !Array.isArray(row),
  );
  return raw || null;
}

/**
 * Ingest-ETL ledger glance when the pack carries one — droplet evidence only,
 * never invented client-side. Gateway ``loop_context_ingest`` attaches it.
 * @param {unknown} ctx
 * @returns {object|null}
 */
export function ingestEtlFromLoopContext(ctx) {
  if (ctx == null || typeof ctx !== "object") return null;
  const raw = ctx.ingest_etl;
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) return null;
  return raw.present ? raw : null;
}

let _lastIngestEtl = null;

/**
 * Last ledger glance seen for the live bid (Chat ingest doctor reads this).
 * @returns {object|null}
 */
export function lastIngestEtl() {
  return _lastIngestEtl;
}

/**
 * Note the pack's ledger. A failed fetch — null ctx keeps the known glance;
 * a real pack without a ledger clears it (the droplet has not written one).
 * @param {unknown} ctx
 * @returns {object|null}
 */
export function noteIngestEtlFromLoopContext(ctx) {
  if (ctx == null || typeof ctx !== "object") return _lastIngestEtl;
  _lastIngestEtl = ingestEtlFromLoopContext(ctx);
  return _lastIngestEtl;
}

/**
 * Evidence-chain glance when the pack carries one — gateway verify sweep
 * (``loop_context_evidence``), never computed client-side.
 * @param {unknown} ctx
 * @returns {object|null}
 */
export function evidenceFromLoopContext(ctx) {
  if (ctx == null || typeof ctx !== "object") return null;
  const raw = ctx.evidence;
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) return null;
  return raw.present ? raw : null;
}

let _lastEvidence = null;

/**
 * Last evidence glance seen for the live bid (board + Chat read this).
 * @returns {object|null}
 */
export function lastEvidence() {
  return _lastEvidence;
}

let _lastPdfReconstruction = null;

/**
 * Last PDF reconstruction glance (rooms, F counts, top wants). Chat reads this.
 * @returns {object|null}
 */
export function lastPdfReconstruction() {
  return _lastPdfReconstruction;
}

/**
 * A null pack keeps the known glance. A pack that omits the key clears it.
 * @param {unknown} ctx
 * @returns {object|null}
 */
export function notePdfReconstructionFromLoopContext(ctx) {
  if (ctx == null || typeof ctx !== "object") return _lastPdfReconstruction;
  const raw = ctx.pdf_reconstruction;
  _lastPdfReconstruction =
    raw && typeof raw === "object" && !Array.isArray(raw) ? raw : null;
  return _lastPdfReconstruction;
}

/**
 * Note the pack's evidence glance. A failed fetch — null ctx keeps the known
 * glance; a real pack without one clears it (the gateway omitted the key).
 * @param {unknown} ctx
 * @returns {object|null}
 */
export function noteEvidenceFromLoopContext(ctx) {
  if (ctx == null || typeof ctx !== "object") return _lastEvidence;
  _lastEvidence = evidenceFromLoopContext(ctx);
  return _lastEvidence;
}

/**
 * Generation glance when the pack carries one — droplet mint echo
 * (``loop_context_generation``), never computed client-side.
 * @param {unknown} ctx
 * @returns {object|null}
 */
export function generationFromLoopContext(ctx) {
  if (ctx == null || typeof ctx !== "object") return null;
  const raw = ctx.generation;
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) return null;
  return raw.present ? raw : null;
}

let _lastGeneration = null;

/** @returns {object|null} */
export function lastGeneration() {
  return _lastGeneration;
}

/**
 * Note the pack's generation glance. Failed fetch keeps the known glance;
 * a real pack without one clears it (the publish predates the summary).
 * @param {unknown} ctx
 * @returns {object|null}
 */
export function noteGenerationFromLoopContext(ctx) {
  if (ctx == null || typeof ctx !== "object") return _lastGeneration;
  _lastGeneration = generationFromLoopContext(ctx);
  return _lastGeneration;
}

/**
 * Precedent glance when the pack carries one — cross-bid corpus stats
 * (``loop_context_precedent``), never computed client-side.
 * @param {unknown} ctx
 * @returns {object|null}
 */
export function precedentFromLoopContext(ctx) {
  if (ctx == null || typeof ctx !== "object") return null;
  const raw = ctx.precedent;
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) return null;
  return raw.present ? raw : null;
}

let _lastPrecedent = null;

/** @returns {object|null} */
export function lastPrecedent() {
  return _lastPrecedent;
}

/**
 * Note the pack's precedent glance. Failed fetch keeps the known glance;
 * a real pack without one clears it (the gateway omitted the key).
 * @param {unknown} ctx
 * @returns {object|null}
 */
export function notePrecedentFromLoopContext(ctx) {
  if (ctx == null || typeof ctx !== "object") return _lastPrecedent;
  _lastPrecedent = precedentFromLoopContext(ctx);
  return _lastPrecedent;
}

/**
 * Pattern glance when the pack carries one — readiness already in memory
 * (``loop_context_pattern``), never a stale dfma store.
 * @param {unknown} ctx
 * @returns {object|null}
 */
export function patternFromLoopContext(ctx) {
  if (ctx == null || typeof ctx !== "object") return null;
  const raw = ctx.pattern;
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) return null;
  return raw.present ? raw : null;
}

let _lastPattern = null;

/** @returns {object|null} */
export function lastPattern() {
  return _lastPattern;
}

/**
 * Note the pack's Pattern glance. Failed fetch keeps the known glance;
 * a real pack without one clears it (readiness omitted the key).
 * @param {unknown} ctx
 * @returns {object|null}
 */
export function notePatternFromLoopContext(ctx) {
  if (ctx == null || typeof ctx !== "object") return _lastPattern;
  _lastPattern = patternFromLoopContext(ctx);
  return _lastPattern;
}

/**
 * Mirror loop_context parts_bank.part_types into the live store for waiting chips.
 * Missing ctx keeps a known count (failed fetch must not wipe 0 back to unknown).
 * bid:context_changed is the only reset-to-null.
 * @param {unknown} ctx
 * @returns {number|null}
 */
export function notePartsBankFromLoopContext(ctx) {
  if (ctx == null || typeof ctx !== "object") {
    return partsBankPartTypes.get();
  }
  return setPartsBankPartTypes(partsBankTypeCount(ctx));
}

async function defaultLoopGatewayFetch(path, init = {}) {
  const auth = await resolveGatewayAuth();
  if (!auth?.configured) return { ok: false, status: 0 };
  const url = String(auth.gatewayUrl || "").replace(/\/+$/, "") + path;
  return fetchWithDeadline(url, {
    mode: "cors",
    cache: "no-store",
    ...init,
    headers: {
      Authorization: auth.authorization,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers || {}),
    },
  });
}

/**
 * Fetch loop_context for this prefix and note part_types.
 * Skips the write if the live bid switched while the request was in flight.
 * @param {string} prefix
 * @param {(path: string, init?: object) => Promise<Response>} [gatewayFetch]
 * @param {() => object|null} [readContext]
 * @returns {Promise<number|null>}
 */
export async function hydratePartsBankFromPrefix(
  prefix,
  gatewayFetch = defaultLoopGatewayFetch,
  readContext = () => bidContext.get?.() || null,
  opts = {},
) {
  const want = String(prefix || "").trim();
  if (!want) return partsBankPartTypes.get();
  const ctx = await fetchLoopContext(want, gatewayFetch, {
    force: Boolean(opts && opts.force),
  });
  const still = prefixFromBidContext(readContext?.() || null);
  if (still && still !== want) return partsBankPartTypes.get();
  if (ctx == null) return notePartsBankFromLoopContext(null);
  const fromPack = streamsFromLoopContext(ctx);
  if (fromPack) noteFffWipStreams(fromPack);
  noteIngestEtlFromLoopContext(ctx);
  noteEvidenceFromLoopContext(ctx);
  notePdfReconstructionFromLoopContext(ctx);
  noteGenerationFromLoopContext(ctx);
  notePrecedentFromLoopContext(ctx);
  notePatternFromLoopContext(ctx);
  return notePartsBankFromLoopContext(ctx);
}

/**
 * After Open, hydrate part_types without waiting for Platform Command refresh.
 * After Process extract (`ingest:row_added` / process_extract), hydrate again
 * so a mint that wrote part_index is not stuck at Open's 0. Never invents types.
 * Production bind is once; tests pass `{ force: true, bus }`.
 * @param {{
 *   bus?: { subscribe?: Function },
 *   gatewayFetch?: Function,
 *   readContext?: () => object|null,
 *   force?: boolean,
 * }} [opts]
 * @returns {() => void}
 */
export function bindPartsBankHydrateOnOpen(opts = {}) {
  const bus = opts.bus || eventBus;
  if (!opts.force && bus === eventBus && bindPartsBankHydrateOnOpen._bound) {
    return () => {};
  }
  const fetchFn = opts.gatewayFetch || defaultLoopGatewayFetch;
  const readContext = opts.readContext || (() => bidContext.get?.() || null);
  let seq = 0;
  const kick = (payload, hydrateOpts = {}) => {
    const ctx =
      payload && typeof payload === "object" ? payload : readContext();
    if (!bidIsOpened(ctx)) return;
    const prefix = prefixFromBidContext(ctx);
    if (!prefix) return;
    const my = ++seq;
    return hydratePartsBankFromPrefix(prefix, fetchFn, readContext, {
      force: Boolean(hydrateOpts && hydrateOpts.force),
    })
      .then((n) => {
        if (my !== seq) return partsBankPartTypes.get();
        return n;
      })
      .catch(() => partsBankPartTypes.get());
  };
  const kickExtract = (payload) => {
    const ev = payload && typeof payload === "object" ? payload : {};
    if (String(ev.source || "") !== PROCESS_EXTRACT_SOURCE) return;
    const ctx = readContext();
    if (!bidIsOpened(ctx)) return;
    const openedPrefix = prefixFromBidContext(ctx);
    if (!openedPrefix) return;
    const evPrefix = String(ev.prefix || "").trim();
    if (evPrefix && evPrefix !== openedPrefix) return;
    return kick(ctx, { force: true });
  };
  const unsub = bus.subscribe?.("bid:context_changed", kick) || (() => {});
  const unsubExtract = bus.subscribe?.("ingest:row_added", kickExtract) || (() => {});
  if (!opts.force && bus === eventBus) bindPartsBankHydrateOnOpen._bound = true;
  try {
    kick(readContext());
  } catch {
    /* best-effort */
  }
  return () => {
    try {
      unsub();
    } catch {
      /* idempotent */
    }
    try {
      unsubExtract();
    } catch {
      /* idempotent */
    }
    if (!opts.force && bus === eventBus) bindPartsBankHydrateOnOpen._bound = false;
  };
}
bindPartsBankHydrateOnOpen._bound = false;
