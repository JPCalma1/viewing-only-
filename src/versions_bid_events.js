/**
 * EVENT_FACTORY.md F2 — Open Bid refreshes its list when the shown bid's ledger moves.
 *
 * Starts the viewer-wide bid-events stream once and, on each `bid:event` for the bid this panel
 * shows, re-reads the version list quietly while the panel is open. Only ledger steps (Pull, Process,
 * Open, Return) and a resync move the list: a decision write, a counts refresh or the stream's minute
 * tick do not, and the waiting poll stays as this panel's own fallback. Extracted from versions_panel
 * for file-budget.
 */

import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { startBidEvents } from "./bid_events_stream.js";
import { stampOpenBid } from "./bid_scoped_fetch.js";
import { LEGACY_FLAT_BID_SLUG, parseBidPrefixForViewer, prefixForSelection } from "./versions_bid_helpers.js";
import { isFlatLegacyProject, rememberProjectBidSlugs } from "./versions_list_session.js";

const NOT_THE_LIST = new Set(["write", "awaits"]);

/** The spine stage pane a rehosted panel sits in, when that pane is the hidden (inactive) stage. */
function hiddenSpinePane(panelEl) {
  const pane = typeof panelEl?.closest === "function" ? panelEl.closest(".spine-pane") : null;
  return pane && pane.hidden ? pane : null;
}

/**
 * A person sees the panel: opened in the drawer, or rehosted inline in the spine
 * while its stage pane (Bring in) is the one shown. Phase 6 review: a rehosted
 * panel in a hidden stage pane is not seen — a switch or a bid event there adds
 * no read; the list is marked stale and read when the stage is shown.
 */
export function versionsPanelSeen(panelEl) {
  const cl = panelEl?.classList;
  if (cl?.contains("visible")) return true;
  return Boolean(cl?.contains("spine-rehosted") && !hiddenSpinePane(panelEl));
}

/**
 * Defer one read until the rehosted panel's stage pane is shown. The latest
 * deferral wins, except a project re-read is never replaced by a list re-read.
 * A panel outside the spine needs no deferral: open() reloads it.
 */
function deferUntilShown(panelEl, kind, run) {
  const pane = panelEl?.classList?.contains("spine-rehosted") ? hiddenSpinePane(panelEl) : null;
  if (!pane || typeof MutationObserver !== "function") return;
  const state = (panelEl.__luxonVersionsStale ||= { pending: null, observer: null });
  if (!(state.pending?.kind === "projects" && kind !== "projects")) state.pending = { kind, run };
  if (state.observer) return;
  state.observer = new MutationObserver(() => {
    if (pane.hidden) return;
    state.observer.disconnect();
    state.observer = null;
    const job = state.pending;
    state.pending = null;
    if (job) void job.run();
  });
  state.observer.observe(pane, { attributes: true, attributeFilter: ["hidden"] });
}

/**
 * Phase 6 review: one /v1/projects read at a time. A call while a read is in
 * flight for the same open bid (or an untracked one) joins it — the list is the
 * same for every bid; loadProjects reads its preselect after the await. A read
 * stamped with another bid is aborted so it frees its limiter slot, then a new
 * read starts. `read(signal)` performs the request.
 */
export function projectsReadFlight(read, getOpenPrefix) {
  let pending = null;
  return function readProjects() {
    const bid = stampOpenBid(typeof getOpenPrefix === "function" ? getOpenPrefix() : getOpenPrefix);
    if (pending && (!pending.bid || pending.bid === bid)) return pending.promise;
    pending?.controller.abort();
    const mine = { bid, controller: new AbortController(), promise: null };
    mine.promise = Promise.resolve()
      .then(() => read(mine.controller.signal))
      .finally(() => {
        if (pending === mine) pending = null;
      });
    pending = mine;
    return mine.promise;
  };
}

/** True when an event can change the version list (a ledger step, or a resync after a gap). */
export function movesVersionList(event) {
  if (event?.resync) return true;
  const journeys = Array.isArray(event?.journeys) ? event.journeys : [];
  return journeys.some((j) => !NOT_THE_LIST.has(j));
}

/** Subscribe; returns the unsubscribe. */
export function followVersionsBidEvents({ panelEl, projectSel, bidSel, getCurrentPrefix, loadVersions, loadProjects, bus = eventBus, start = startBidEvents }) {
  start();
  const unsubEvent = bus.subscribe(TOPICS.BID_EVENT, (event) => {
    if (!movesVersionList(event) || !projectSel.value || !bidSel.value) return;
    const shown = prefixForSelection(getCurrentPrefix, projectSel.value, bidSel.value).replace(/^\/+|\/+$/g, "");
    if (String(event?.prefix || "").replace(/^\/+|\/+$/g, "") !== shown) return;
    const reread = () => (projectSel.value && bidSel.value ? loadVersions(projectSel.value, bidSel.value, { quiet: true }) : undefined);
    if (versionsPanelSeen(panelEl)) void reread();
    else deferUntilShown(panelEl, "versions", reread);
  });
  const unsubContext = bus.subscribe(TOPICS.BID_CONTEXT_CHANGED, (payload) => {
    if (!payload || typeof payload !== "object" || !projectSel || !bidSel) return;
    const fromPrefix = parseBidPrefixForViewer(payload.prefix || payload.keyPrefix || "");
    const project = String(payload.project || fromPrefix?.project || "").trim();
    const bid = String(payload.bid || fromPrefix?.bid || "").trim();
    if (!project || !bid) return;
    rememberProjectBidSlugs(project, [bid]);
    // Phase 6: an empty project picker (a project read still loading, or one that
    // failed or timed out) is not "this project" — a seen panel reads the new bid's
    // project list again instead of hanging on the old read or its error.
    if (projectSel.value !== project) {
      const lp = loadProjects || projectSel.__luxonLoadProjects;
      if (typeof lp === "function" && versionsPanelSeen(panelEl)) {
        void lp(project, bid);
      } else if (typeof lp === "function") {
        deferUntilShown(panelEl, "projects", () => lp(project, bid));
      }
      return;
    }
    if (projectSel.value === project) {
      const opts = Array.from(bidSel.options || []);
      if (bid !== LEGACY_FLAT_BID_SLUG && !opts.some((o) => o.value === bid) && isFlatLegacyProject(project)) {
        const doc = bidSel.ownerDocument || (typeof document !== "undefined" ? document : null);
        if (doc && typeof bidSel.insertBefore === "function") {
          const opt = doc.createElement("option");
          opt.value = bid;
          opt.textContent = bid;
          const legacyOpt = opts.find((o) => o.value === LEGACY_FLAT_BID_SLUG) || null;
          bidSel.insertBefore(opt, legacyOpt);
        } else if (Array.isArray(bidSel.options)) {
          bidSel.options.unshift({ value: bid, textContent: bid });
        }
      }
      if (bidSel.value !== bid && Array.from(bidSel.options || []).some((o) => o.value === bid)) {
        bidSel.value = bid;
        // Phase 5: a bid switch must never keep the previous bid's rows or
        // Package check — they read as this bid's truth. Read again only when a
        // person sees the panel (open or rehosted in the spine); a hidden panel
        // stays empty and open() reloads it, so the switch adds no read (FE-014).
        panelEl?.querySelector?.("[data-versions-table] tbody")?.replaceChildren?.();
        panelEl?.querySelector?.("[data-versions-package-confirm]")?.replaceChildren?.();
        if (versionsPanelSeen(panelEl)) void loadVersions(project, bid);
        else deferUntilShown(panelEl, "versions", () => loadVersions(project, bid));
      }
    }
  });
  return () => {
    unsubEvent();
    unsubContext();
    panelEl?.__luxonVersionsStale?.observer?.disconnect();
  };
}

export default { followVersionsBidEvents, movesVersionList, projectsReadFlight, versionsPanelSeen };
