/**
 * Global Versions openable / needs-Process probe.
 *
 * Visibility V2b fixed arbitration (hasOpenable beats Governance). This probe
 * keeps those signals truthful when Versions never opened: bid switch, My
 * Projects → Platform Command, cold paint of Suggested next / ops banner.
 *
 * On `bid:context_changed`: clear stale signals immediately, then GET
 * /versions and apply {@link versionsOpenableSignal} (generation-gated).
 */

import * as eventBus from "./event_bus.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";
import { isEmptyVersionsError, isFlatLegacyBidsList } from "./versions_bid_helpers.js";
import {
  clearProjectBidSlugsForTests,
  hasClassifiedProject,
  isFlatLegacyProject,
  markFlatLegacyProject,
  markNestedProject,
  readVersionsList,
  rememberProjectBidSlugs,
  rememberVersionsList,
} from "./versions_list_session.js";
import { bidSlugFromVersionRow, versionsOpenableSignal } from "./versions_openable.js";
import {
  bidContext,
  processWaiting,
  processWaitingPrefix,
  setBidHasOpenable,
  setBidNeedsProcess,
  setBidOpenableKnown,
  setProcessWaiting,
} from "./state/stores.js";
import { resolveProjectBidFromPrefix } from "./project_slug.js";

/** Flat MDCC Versions API only lists under this synthetic bid. */
const LEGACY_FLAT_BID_SLUG = "_legacy";

/**
 * Drop durable openable / needs-Process signals (stale-bid hygiene). The
 * signals go back to "not known yet" (`bidOpenableKnown` false) — not to
 * "no published version".
 * Does **not** clear processWaiting by default — bid switch must not kill an
 * in-flight Upload→Process wait.
 * @param {{ clearProcessWaiting?: boolean }} [opts]
 * @returns {{ hasOpenable: false, needsProcess: false }}
 */
export function clearOpenableSignals(opts = {}) {
  setBidHasOpenable(false);
  setBidNeedsProcess(false);
  setBidOpenableKnown(false);
  if (opts.clearProcessWaiting === true) {
    setProcessWaiting(false);
  }
  return { hasOpenable: false, needsProcess: false };
}

export function scopeVersionsToBid(versions, targetBid = "") {
  const list = Array.isArray(versions) ? versions : [];
  const bid = String(targetBid || bidContext.get()?.bid || "").trim();
  if (!bid || bid === LEGACY_FLAT_BID_SLUG || !list.length) return list;
  const scoped = list.filter((v) => bidSlugFromVersionRow(v) === bid);
  return scoped.length ? scoped : list;
}

/**
 * Apply Versions list → durable stores.
 * @param {Array<object>|null|undefined} versions
 * @param {string} [targetBid]
 */
export function applyVersionsOpenableSignal(versions, targetBid = "") {
  const signal = versionsOpenableSignal(scopeVersionsToBid(versions, targetBid));
  setBidHasOpenable(signal.hasOpenable);
  setBidNeedsProcess(signal.needsProcess);
  setBidOpenableKnown(true);
  return signal;
}

/**
 * @param {string} project
 * @param {string} bid
 * @param {typeof fetch} [fetchImpl]
 */
async function fetchVersionsList(project, bid, fetchImpl = fetch) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) {
    throw new Error("Not connected — open Chat → Settings and set Service URL + access token.");
  }
  const url = gatewayUrl(
    `/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(bid)}/versions`,
  );
  const resp = await fetchImpl(url, {
    method: "GET",
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization },
  });
  if (!resp.ok) {
    let detail = "";
    try {
      const j = await resp.json();
      detail = j?.detail || "";
    } catch {
      /* ignore */
    }
    throw new Error(`HTTP ${resp.status}${detail ? ": " + detail : ""}`);
  }
  return resp.json();
}

/**
 * Fetch + classify openable/needsProcess without writing stores.
 * @param {{
 *   project?: string,
 *   bid?: string,
 *   getBidContext?: () => object|null,
 *   fetch?: typeof fetch,
 * }} [deps]
 * @returns {Promise<{
 *   project: string,
 *   bid: string,
 *   versions?: object[],
 *   hasOpenable: boolean,
 *   needsProcess: boolean,
 *   openableCount?: number,
 *   receiptCount?: number,
 *   cleared?: boolean,
 *   empty?: boolean,
 *   error?: string,
 * }>}
 */
export async function probeOpenableSignals(deps = {}) {
  const getBid = deps.getBidContext || (() => bidContext.get());
  const ctx = getBid() || {};
  const project = String(deps.project ?? ctx.project ?? "").trim();
  const bid = String(deps.bid ?? ctx.bid ?? "").trim();
  if (!project || !bid) {
    return {
      project,
      bid,
      cleared: true,
      hasOpenable: false,
      needsProcess: false,
    };
  }
  rememberProjectBidSlugs(project, [bid]);
  if (!deps.fetch && bid !== LEGACY_FLAT_BID_SLUG && !hasClassifiedProject(project)) {
    if (readVersionsList(project, LEGACY_FLAT_BID_SLUG)) {
      markFlatLegacyProject(project);
    } else {
      try {
        const auth = await resolveGatewayAuth();
        if (auth.configured) {
          const r = await fetchWithDeadline(gatewayUrl(`/v1/projects/${encodeURIComponent(project)}/bids`), {
            method: "GET",
            mode: "cors",
            cache: "no-store",
            headers: { Authorization: auth.authorization },
          });
          if (r.ok) {
            const jb = await r.json();
            if (isFlatLegacyBidsList(jb?.bids)) markFlatLegacyProject(project);
            else markNestedProject(project);
          }
        }
      } catch {
        /* fall through */
      }
    }
  }
  const flatLegacy = !deps.fetch && isFlatLegacyProject(project);
  // Flat MDCC: nested bid slugs (pilot-1, st1) 404 — probe _legacy directly when flat.
  const tryBids = flatLegacy ? [LEGACY_FLAT_BID_SLUG] : [bid];
  if (!flatLegacy && bid !== LEGACY_FLAT_BID_SLUG) tryBids.push(LEGACY_FLAT_BID_SLUG);
  const fetchImpl = deps.fetch || fetch;
  /** @type {Error|null} */
  let lastErr = null;
  for (const tryBid of tryBids) {
    try {
      const cached =
        !deps.fetch && tryBid === LEGACY_FLAT_BID_SLUG
          ? readVersionsList(project, LEGACY_FLAT_BID_SLUG)
          : null;
      const body = cached ? { versions: cached } : await fetchVersionsList(project, tryBid, fetchImpl);
      const rawVersions = Array.isArray(body?.versions) ? body.versions : [];
      if (!deps.fetch && !cached && tryBid === LEGACY_FLAT_BID_SLUG) {
        rememberVersionsList(project, LEGACY_FLAT_BID_SLUG, rawVersions);
      }
      const versions =
        tryBid === LEGACY_FLAT_BID_SLUG &&
        bid !== LEGACY_FLAT_BID_SLUG &&
        (flatLegacy || rawVersions.some((v) => bidSlugFromVersionRow(v)))
          ? rawVersions.filter((v) => bidSlugFromVersionRow(v) === bid)
          : rawVersions;
      return {
        project,
        bid: tryBid,
        versions,
        ...versionsOpenableSignal(versions),
      };
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e || "openable probe failed"));
      const msg = String(lastErr.message || "");
      if (/lists manifests only under bidSlug/i.test(msg)) markFlatLegacyProject(project);
      if (!/HTTP 404/i.test(msg)) break;
    }
  }
  return {
    project,
    bid,
    versions: [],
    hasOpenable: false,
    needsProcess: false,
    empty: isEmptyVersionsError(lastErr),
    error: String(lastErr?.message || lastErr || "openable probe failed"),
  };
}

/**
 * Probe current (or override) project/bid and update stores.
 * @param {Parameters<typeof probeOpenableSignals>[0]} [deps]
 */
export async function refreshOpenableSignals(deps = {}) {
  const result = await probeOpenableSignals(deps);
  if (result.empty) {
    applyVersionsOpenableSignal([]);
    return result;
  }
  if (result.cleared || result.error != null || !result.versions) {
    clearOpenableSignals();
    return result;
  }
  applyVersionsOpenableSignal(result.versions);
  return result;
}

let _mounted = false;
let _generation = 0;

/**
 * Idempotent mount — clear-then-probe on every bid context change.
 * @param {{
 *   subscribe?: typeof eventBus.subscribe,
 *   probe?: typeof probeOpenableSignals,
 * }} [opts]
 * @returns {() => void}
 */
export function mountVersionsOpenableProbe(opts = {}) {
  if (_mounted) return () => {};
  _mounted = true;
  const subscribe = opts.subscribe || eventBus.subscribe;
  const probe = opts.probe || probeOpenableSignals;

  const kick = (payload) => {
    clearOpenableSignals();
    const my = ++_generation;
    const project =
      payload && typeof payload === "object" ? payload.project : undefined;
    const bid = payload && typeof payload === "object" ? payload.bid : undefined;
    // Drop Process wait when switching to a different bid — global Waiting
    // was glitching sibling rows / Suggested next after fce6228 keep-across-probes.
    if (processWaiting.get() && processWaitingPrefix.get() && bid) {
      const armed = resolveProjectBidFromPrefix(processWaitingPrefix.get());
      if (armed.bid && armed.bid !== bid && armed.bid !== "_legacy") {
        setProcessWaiting(false);
      }
    }
    void Promise.resolve(probe({ project, bid })).then((result) => {
      if (my !== _generation) return;
      // "No published versions" 404 is an answer; a timeout stays unknown.
      if (result.empty) {
        applyVersionsOpenableSignal([]);
        return;
      }
      if (result.cleared || result.error != null) {
        clearOpenableSignals();
        return;
      }
      applyVersionsOpenableSignal(result.versions || []);
    });
  };

  kick(bidContext.get());
  const unsub = subscribe("bid:context_changed", kick);
  return () => {
    _mounted = false;
    _generation += 1;
    try {
      unsub();
    } catch {
      /* idempotent */
    }
  };
}

/** Test seam — reset module mount flag between specs. */
export function _resetVersionsOpenableProbeForTests() {
  _mounted = false;
  _generation = 0;
  clearProjectBidSlugsForTests();
}
