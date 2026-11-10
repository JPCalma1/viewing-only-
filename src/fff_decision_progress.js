import { tr } from "./i18n.js";
import { isBidBoundPrefix } from "./bid_prefix.js";
import { fffEntryCounts, openEntryIds } from "./decision_space_fff_header.js";
import { dropIfGuardMoved, gatewayFetch, guardFetchOpts } from "./gateway/client.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { liveOpenBid } from "./live_open_bid.js";
import { subscribe } from "./event_bus.js";
import { TOPICS } from "./event_topics.js";

const _cache = new Map();
const _inFlight = new Map();
const _inFlightWithFetcher = new Set();
const _listeners = new Set();
let _decisionPulseSubscribed = false;
let _generation = 0;

function _prefixKey(prefix) {
  return String(prefix || "").trim().replace(/\/+$/, "");
}

function _sameProgress(a, b) {
  return Boolean(
    a &&
      b &&
      a.rows === b.rows &&
      a.open === b.open &&
      a.validated === b.validated &&
      a.total === b.total,
  );
}

export function fffDecisionProgress(entries) {
  const counts = fffEntryCounts(entries);
  return {
    rows: counts.form + counts.formless + counts.fix,
    open: openEntryIds(entries).length,
    validated: counts.validated,
    total: counts.total,
  };
}

export function fffProgressLine(progress) {
  if (!progress || !(progress.rows > 0)) return "";
  if (progress.open > 0) {
    return `${progress.open} Form · Formless · Fix ${tr("rows need validation in Decision Space")} (${progress.validated}/${progress.total} ${tr("validated")}) — ${tr("click Validate on each row or Validate All Open →")}`;
  }
  return `Form · Formless · Fix: ${tr("every row in Decision Space is decided")} (${progress.validated}/${progress.total} ${tr("validated")}).`;
}

export function readFffProgress(prefix) {
  return _cache.get(_prefixKey(prefix)) ?? null;
}

export function noteFffProgress(prefix, entries) {
  const key = _prefixKey(prefix);
  const progress = fffDecisionProgress(entries);
  const previous = _cache.get(key);
  _cache.set(key, progress);
  if (!_sameProgress(previous, progress)) {
    for (const listener of _listeners) listener(progress, key);
  }
  return progress;
}

export function onFffProgress(callback) {
  if (typeof callback !== "function") return () => {};
  _listeners.add(callback);
  return () => _listeners.delete(callback);
}

async function _defaultFetcher(path, getOpenBid) {
  const auth = await resolveGatewayAuth();
  if (!auth?.configured || !auth.authorization) return null;
  return gatewayFetch(path, { mode: "cors", cache: "no-store" }, guardFetchOpts(getOpenBid, "fff_progress"));
}

function _subscribeDecisionPulse() {
  if (_decisionPulseSubscribed) return;
  _decisionPulseSubscribed = true;
  subscribe(TOPICS.DECISION_ROW_ADDED, (payload) => {
    const prefix = _prefixKey(payload?.key_prefix || payload?.prefix);
    if (prefix && _cache.has(prefix)) void loadFffProgress(prefix, { getOpenBid: liveOpenBid });
  });
}

export function loadFffProgress(prefix, { fetcher, getOpenBid } = {}) {
  _subscribeDecisionPulse();
  const key = _prefixKey(prefix);
  if (!key || !isBidBoundPrefix(key)) return Promise.resolve(null);
  const pending = _inFlight.get(key);
  if (pending) {
    if (typeof fetcher === "function" && !_inFlightWithFetcher.has(key)) {
      return pending.then((progress) =>
        progress === null ? loadFffProgress(key, { fetcher, getOpenBid }) : progress,
      );
    }
    return pending;
  }
  const generation = _generation;
  const path = `/v1/decision-space/entries?prefix=${encodeURIComponent(key)}`;
  const live = typeof getOpenBid === "function" ? getOpenBid : () => key;
  const request = (async () => {
    try {
      const asked = live();
      const response =
        typeof fetcher === "function"
          ? await fetcher(path)
          : await _defaultFetcher(path, live);
      if (!response) return null;
      if (response.status === 404) {
        if (generation === _generation) _cache.set(key, null);
        return null;
      }
      if (!response.ok) return null;
      const body = await response.json();
      if (typeof fetcher !== "function") dropIfGuardMoved(asked, live, body);
      const entries = body?.entries || [];
      if (generation !== _generation) return null;
      return noteFffProgress(key, entries);
    } catch {
      return null;
    }
  })();
  const tracked = request.finally(() => {
    if (_inFlight.get(key) === tracked) {
      _inFlight.delete(key);
      _inFlightWithFetcher.delete(key);
    }
  });
  _inFlight.set(key, tracked);
  if (typeof fetcher === "function") _inFlightWithFetcher.add(key);
  return tracked;
}

export function _resetFffProgress() {
  _generation += 1;
  _cache.clear();
  _inFlight.clear();
  _inFlightWithFetcher.clear();
  _listeners.clear();
}
