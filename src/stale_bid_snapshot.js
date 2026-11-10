/**
 * Release a manifest that no longer belongs to the current bid.
 *
 * `S.manifestData` / `S.rawManifest` hold whichever snapshot the canvas last
 * opened; on a `bid:context_changed` they must clear *before* refreshers read
 * them and fire `?bid=_legacy` reads. Two hooks, registered at module load:
 *   - `bidContext.subscribe` — the store-set path (`_syncHostCurrentBid` and
 *     every writer that sets the atom before publishing);
 *   - `registerPreFanout("bid:context_changed")` — the publish chokepoint for
 *     thin publishers that emit the topic without touching the store: the
 *     release runs inside `publish` before the first subscriber, using the
 *     payload as the context, so no subscriber placement is needed.
 * Both are idempotent — the second invocation is an early return.
 */
import { bidScopeOf as _ctxScope, foreignBid as _foreign } from "./bid_scope.js";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { clearModelLessSummary } from "./model_less_summary.js";
import { setOpenManifest } from "./open_manifest_bridge.js";
import { evidenceAppliesToBid, readSnapshotEvidence } from "./snapshot_evidence.js";
import { bidContext, setPublishedNextActions } from "./state/stores.js";
import { clearReviewPin } from "./state/open_snapshot.js";
import { preserveOpenStamps } from "./open_stamps.js";
import { S } from "./viewer_main_state.js";

const watchers = new Set();

// Phase 40 1.1 — the live One Path moments (bid_contradiction · layout_overlap) arm with the
// open-bid release, lazily, so the entry never carries them.
if (typeof window !== "undefined" && import.meta.env?.MODE !== "test") {
  void import("./one_path_moments.js").then((m) => m.armOnePathMoments()).catch(() => {});
}

/** `{ project, bid }` a manifest URL/key points at (`luxon/<project>/<bid>/…`); `null` when unreadable. */
function _manifestScope(raw) {
  const s = String(raw || "").split("?")[0].split("#")[0];
  const root = s.search(/(?:^|\/)(luxon|luxon-bids)\//);
  if (root < 0) return null;
  const key = s.slice(root).replace(/^\/+/, "");
  const at = key.indexOf("/_manifests/");
  return _ctxScope({ prefix: at > 0 ? key.slice(0, at) : key });
}

/** Params that belong to the bid named by `?prefix=` (review pin + run links). */
const BID_PIN_PARAMS = ["review", "prefix", "run", "source", "instance_id", "case_id", "entry_id", "invocation_id"];

/**
 * A deep-link pair (`?manifest=`/`?open_attempt=`) that names another bid is
 * stale the moment the context flips — strip it on every foreign context,
 * not only when a snapshot was open. `ctx === null` means "no context yet"
 * (boot): keep the params so a deep link still opens.
 */
function _stripStaleManifestParams(ctx) {
  if (!ctx) return;
  try {
    const win = typeof window !== "undefined" ? window : null;
    if (!win?.location?.search || typeof win.history?.replaceState !== "function") return;
    const url = new URL(win.location.href);
    // The review pin (`review_preview_face.reviewNavUrl`) and compass run links
    // carry the bid in `?prefix=`; a prefix naming another bid takes its run,
    // review, source and the manifest it pins with it. `panel`, `lang` and
    // other page params are not bid-scoped and stay.
    const pinStale = Boolean(ctx.bid) && _foreign(_ctxScope({ prefix: url.searchParams.get("prefix") }), ctx);
    // Only a deep link that NAMES another bid is stale. A manifest whose bid
    // cannot be read (flat-run / review-run Opens) belongs to the page — keep it,
    // unless the foreign review pin above is what describes it.
    const manifestStale = _foreign(_manifestScope(url.searchParams.get("manifest")), ctx);
    if (!manifestStale && !pinStale) return;
    if (manifestStale || url.searchParams.get("review") === "unapproved") {
      url.searchParams.delete("manifest");
      url.searchParams.delete("open_attempt");
    }
    if (pinStale) {
      for (const key of BID_PIN_PARAMS) url.searchParams.delete(key);
      // The pin is state (PHASE_40 §4 rule 3): it leaves the store with the URL.
      clearReviewPin();
    }
    win.history.replaceState(win.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  } catch {
    /* URL cleanup is best-effort */
  }
}

/**
 * The orchestrator run and run tray the gate posture is read from belong to
 * the bid that fetched them; a context naming another bid releases them.
 * Emptying the cache keys makes the fetchers' own key check (main.js) drop a
 * late response or SSE frame for the old bid. The profile map stays: it is
 * one gateway-wide routing table (`GET /v1/orchestrator/profile-map` takes no
 * bid), not a bid's state.
 */
function _releaseForeignRunState(scope) {
  if (!scope?.bid) return;
  if (_foreign(_ctxScope({ prefix: String(S.liveOrchestratorRunCacheKey).split("\n")[0] }), scope)) {
    S.liveOrchestratorRun = null;
    S.liveOrchestratorRunCacheKey = S._orchestratorSse.cacheKey = "";
  }
  const [project, bid] = String(S.orchestratorRunTrayScopeKey).split("\n");
  if (_foreign({ project, bid }, scope)) {
    S.orchestratorRunTray = [];
    S.orchestratorRunTrayScopeKey = "";
  }
}

/**
 * A context that names the open manifest's own URL is that Open: `S.manifestData`
 * is only ever what `S.rawManifest` served (main.js). Boot publishes such a
 * context read from the URL before the manifest answers (`/e2e/manifest.json`
 * reads as project "e2e"); this module loads lazily, so its first read could
 * land between the fetch and the manifest's own sync and drop the snapshot just
 * opened — the bid summary then covered the spine at boot (Phase 40 train A).
 */
function _namesOpenManifest(context) {
  const url = String(context?.manifestUrl || "").trim();
  return Boolean(url) && url === String(S.rawManifest || "").trim();
}

/**
 * @param {{ notify?: boolean, ctx?: object }} [opts]  `ctx` = the context the
 *   manifest must belong to (publish payload or `bidContext` value).
 */
export function releaseForeignSnapshot({ notify = false, ctx = null } = {}) {
  const context = ctx ?? bidContext.get?.() ?? null;
  const scope = _ctxScope(context);
  _stripStaleManifestParams(scope);
  _releaseForeignRunState(scope);
  let released = false;
  const manifest = S.manifestData;
  if (manifest && context && !_namesOpenManifest(context)) {
    let applies = true;
    try {
      applies = evidenceAppliesToBid(readSnapshotEvidence(manifest), context);
    } catch {
      applies = true;
    }
    if (!applies) {
      S.manifestData = null;
      released = true;
    }
  }
  if (_foreign(_manifestScope(S.rawManifest), scope)) {
    S.rawManifest = null;
    released = true;
  }
  if (!released) return false;
  // The last-publish proposals came from that manifest (`viewer.nextActions`).
  setPublishedNextActions([]);
  try {
    setOpenManifest(null);
  } catch {
    /* bridge is best-effort */
  }
  try {
    if (typeof document !== "undefined") clearModelLessSummary(document);
  } catch {
    /* DOM cleanup is best-effort */
  }
  if (notify) {
    for (const fn of watchers) {
      try {
        fn();
      } catch {
        /* the pane repaints on the next context change */
      }
    }
  }
  return true;
}

/** @param {() => void} fn */
export function watchForeignSnapshot(fn) {
  watchers.add(fn);
  return () => watchers.delete(fn);
}

// Phase 5: both release paths registered here so they also cover layouts that
// never mount panes (state/stores.js lazy-imports this module at boot).
bidContext.subscribe(() => {
  releaseForeignSnapshot({ notify: true });
});
eventBus.registerPreFanout?.(TOPICS.BID_CONTEXT_CHANGED, (payload) => {
  // Judge the payload as the store will hold it (the bridge's merge): a soft `_legacy` activate of the
  // open bid's project keeps that bid, so it never strips a pin that names the open bid (§4 rule 3).
  const held = payload && typeof payload === "object" ? preserveOpenStamps(bidContext.get?.() ?? null, payload) : payload;
  releaseForeignSnapshot({ notify: true, ctx: held });
});
