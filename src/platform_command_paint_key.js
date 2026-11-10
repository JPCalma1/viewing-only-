/**
 * Stable paint fingerprint for Platform Command.
 * Same key ⇒ skip DOM rebuild (poll must not blink the board).
 * Omits onlineCount / liveArmed — those patch in place.
 */

import { tr } from "./i18n.js";

/**
 * @param {object|null|undefined} glance
 * @param {object|null|undefined} board
 * @param {object|null|undefined} model
 * @returns {string}
 */
export function platformCommandPaintKey(glance, board, model) {
  const g = glance && typeof glance === "object" ? glance : {};
  const b = board && typeof board === "object" ? board : {};
  const m = model && typeof model === "object" ? model : {};
  const summary = m.summary && typeof m.summary === "object" ? m.summary : {};
  const streams = m.streams && typeof m.streams === "object" ? m.streams : {};
  const problems = Array.isArray(b.problems) ? b.problems : [];

  return JSON.stringify({
    sos: String(g.sosLine || ""),
    sosPanel: String(g.sosPanelId || ""),
    climbPass: g.climbPass == null ? null : Number(g.climbPass),
    next: String(g.suggestedNextLine || ""),
    nextPanel: String(g.suggestedNextPanelId || ""),
    decisions: g.openDecisions == null ? null : Number(g.openDecisions),
    pos: g.draftPurchaseOrders == null ? null : Number(g.draftPurchaseOrders),
    deliverables: g.deliverablesAwaiting == null ? null : Number(g.deliverablesAwaiting),
    formed: g.formedFamilies == null ? null : Number(g.formedFamilies),
    formless: g.formlessKits == null ? null : Number(g.formlessKits),
    fixReady: g.fixingOnlyReady == null ? null : Number(g.fixingOnlyReady),
    fixPresent: Boolean(g.fixingOnlyPresent),
    stepDrawer: g.stepDrawerCount == null ? null : Number(g.stepDrawerCount),
    stepPending: g.stepReviewPending == null ? null : Number(g.stepReviewPending),
    openCount: Number(b.openCount) || 0,
    depthActive: String(b.depthStages?.active || ""),
    problems: problems.map((p) => [
      String(p?.id || ""),
      String(p?.priority || ""),
      String(p?.title || ""),
      String(p?.evidence || ""),
      String(p?.panelId || ""),
    ]),
    totalBids: Number(summary.totalBids) || 0,
    zeroHold: Number(summary.zeroHoldPointBids) || 0,
    bidsWithProd: Number(summary.bidsWithProductionData) || 0,
    patternGreen: Boolean(m.patternGreen),
    showMetrics: Boolean(m.showProductionMetrics),
    activeBid: String(m.activeBidId || ""),
    streamFormed: streams.formedFamilies == null ? null : Number(streams.formedFamilies),
    streamFormless: streams.formlessKits == null ? null : Number(streams.formlessKits),
    streamFix: streams.fixingOnlyReady == null ? null : Number(streams.fixingOnlyReady),
  });
}

/**
 * Patch Online now cell without rebuilding the hub.
 * @param {HTMLElement|null} hubHost
 * @param {number|null|undefined} onlineCount
 */
export function patchPlatformCommandOnline(hubHost, onlineCount) {
  if (!hubHost) return;
  const cell = hubHost.querySelector('[data-glance="online"]');
  if (!cell) return;
  const valueEl = cell.children[1];
  if (!valueEl) return;
  const label =
    onlineCount == null || !Number.isFinite(Number(onlineCount))
      ? tr("not available")
      : String(Number(onlineCount));
  if (valueEl.textContent !== label) {
    valueEl.textContent = label;
  }
}
