/**
 * One gateway read for the bid open at call time.
 *
 * The call stamps that bid. A response whose bid is no longer open is
 * dropped and counted as `bid_mismatch` friction (NS-115 3.1: a late answer
 * for the previous bid). noteOpenBid aborts reads still in flight. Writes are not
 * aborted — their response is still dropped when the bid moved.
 * main.js stays frozen; the bus subscription lives here.
 */

import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithSendDeadline } from "./fetch_deadline.js";
import { noteFriction } from "./friction_evidence.js";
import { prefixFromBidContext } from "./open_stamps.js";

export function stampOpenBid(raw) {
  let s = String(raw || "").trim().replace(/^\/+|\/+$/g, "").toLowerCase();
  const dryIdx = s.indexOf("/_dryrun/");
  if (dryIdx > 0) s = s.slice(0, dryIdx);
  else if (s.endsWith("/_dryrun")) s = s.slice(0, -"/_dryrun".length);
  // Viewer slug for the flat project root. project+bid pulses normalize
  // to luxon/<project>; the prefix string keeps the /_legacy tail.
  if (s.endsWith("/_legacy")) s = s.slice(0, -"/_legacy".length);
  return s;
}

export function isBidMoved(err) {
  return Boolean(err && (err.code === "bid_moved" || err.name === "BidMoved"));
}

function bidMoved() {
  const err = new Error("bid changed");
  err.name = "BidMoved";
  err.code = "bid_moved";
  return err;
}

/** @type {Set<{ bid: string, moved: boolean, controller: AbortController }>} */
const inflight = new Set();

function readBid(getOpenBid) {
  if (typeof getOpenBid === "function") return stampOpenBid(getOpenBid());
  return stampOpenBid(getOpenBid);
}

/**
 * Abort in-flight reads whose stamped bid is not the bid now open.
 * @param {(() => string)|string} getOpenBid
 */
export function noteOpenBid(getOpenBid) {
  const now = readBid(getOpenBid);
  for (const job of [...inflight]) {
    if (job.bid !== now) {
      job.moved = true;
      try {
        job.controller.abort();
      } catch {
        /* already aborted */
      }
      inflight.delete(job);
    }
  }
  return now;
}

let boundBus = null;

function watchBidMoves(bus) {
  if (!bus || bus === boundBus || typeof bus.subscribe !== "function") return;
  boundBus = bus;
  bus.subscribe("bid:context_changed", (payload) => {
    noteOpenBid(prefixFromBidContext(payload));
  });
}

function linkAbort(controller, signal) {
  if (!signal) return;
  const stop = () => {
    try {
      const reason = signal.reason;
      if (reason !== undefined) controller.abort(reason);
      else controller.abort();
    } catch {
      try {
        controller.abort();
      } catch {
        /* already aborted */
      }
    }
  };
  if (signal.aborted) {
    stop();
    return;
  }
  signal.addEventListener("abort", stop, { once: true });
}

function deadlineTimeout() {
  const err = new Error("The list request timed out.");
  err.name = "TimeoutError";
  err.code = "deadline_timeout";
  return err;
}

/**
 * @param {string} path
 * @param {RequestInit & { headers?: Record<string, string> }} [init]
 * @param {(() => string)|string} [getOpenBid]
 * @param {{ unconfigured?: string, panel?: string, deadlineMs?: number }} [opts]
 */
export async function bidScopedFetch(path, init = {}, getOpenBid, opts = {}) {
  if (typeof window !== "undefined") watchBidMoves(window.eventBus);
  const bid = readBid(getOpenBid);
  const controller = new AbortController();
  const job = { bid, moved: false, controller };
  const method = String(init.method || "GET").toUpperCase();
  const track = Boolean(bid) && (method === "GET" || method === "HEAD");
  if (track) inflight.add(job);
  // Phase 6: the deadline is armed by fetchWithSendDeadline when the read is
  // sent, not here — a read queued behind a bid-switch burst never times out
  // unsent ("The project list timed out" with no request fired).
  linkAbort(controller, init.signal);
  try {
    const auth = await resolveGatewayAuth();
    if (job.moved || (bid && readBid(getOpenBid) !== bid)) throw bidMoved();
    if (!auth?.configured) {
      const err = new Error(opts.unconfigured || "Gateway not configured.");
      err.code = "no_gateway";
      throw err;
    }
    const base = String(auth.gatewayUrl || "").replace(/\/+$/, "");
    const raw = String(path || "");
    const url = raw.startsWith("http") ? raw : base + (raw.startsWith("/") ? raw : `/${raw}`);
    const headers = {
      Authorization: auth.authorization,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers || {}),
    };
    let response;
    try {
      response = await fetchWithSendDeadline(url, {
        mode: "cors",
        cache: "no-store",
        ...init,
        headers,
        signal: controller.signal,
      }, opts.deadlineMs);
    } catch (err) {
      if (job.moved) throw bidMoved();
      // Only the send deadline aborts this read besides a bid move or the caller.
      if (!init.signal?.aborted && (err?.name === "TimeoutError" || err?.name === "AbortError")) throw deadlineTimeout();
      throw err;
    }
    if (job.moved || (bid && readBid(getOpenBid) !== bid)) {
      noteFriction("bid_mismatch", opts.panel || "");
      throw bidMoved();
    }
    return response;
  } finally {
    inflight.delete(job);
  }
}

/** Test isolation. Aborts anything still tracked. */
export function resetBidScopedReads() {
  for (const job of [...inflight]) {
    job.moved = true;
    try {
      job.controller.abort();
    } catch {
      /* already aborted */
    }
  }
  inflight.clear();
  boundBus = null;
}
