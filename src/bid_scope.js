/**
 * Which bid a context, URL prefix or Notification Center row belongs to.
 * One reading for the bid-switch release (`stale_bid_snapshot.js`) and the
 * Notification Center filter, so the two cannot disagree on "another bid".
 */

/**
 * `{ project, bid }` on a context object (`project`/`bid`, else segments 1/2 of
 * `keyPrefix`/`key_prefix`/`prefix`); `null` when there is no context to judge by.
 * @param {unknown} ctx @returns {{ project: string, bid: string } | null}
 */
export function bidScopeOf(ctx) {
  if (!ctx || typeof ctx !== "object") return null;
  const rec = /** @type {Record<string, unknown>} */ (ctx);
  const segs = String(rec.keyPrefix || rec.key_prefix || rec.prefix || "").split("/").filter(Boolean);
  return {
    project: String(rec.project || "").trim() || segs[1] || "",
    bid: String(rec.bid || "").trim() || segs[2] || "",
  };
}

/**
 * A `{ project, bid }` scope names another bid than the context: a different
 * bid slug, or the same slug under another project (two projects may share a
 * bid slug). An unreadable bid is never foreign; an unknown project on either
 * side compares by bid alone.
 */
export function foreignBid(scope, ctx) {
  if (!scope?.bid || !ctx) return false;
  return scope.bid !== ctx.bid || Boolean(scope.project && ctx.project && scope.project !== ctx.project);
}

/**
 * Notification Center rows belong to the bid that raised them. A row whose own
 * meta names a bid shows only while that bid is open — hidden, never deleted;
 * switching back shows it again. A row that names no bid (fetch failures,
 * console errors) always shows, and a door's `dfmaAction.ctx` is where the door
 * goes, not who raised the row: work on another bid ("My work") stays visible.
 * @param {{ meta?: unknown }} ev  Notification Center event.
 * @param {{ project: string, bid: string } | null} active  Open bid (null / no bid = none known).
 */
export function rowBelongsToBid(ev, active) {
  return !active?.bid || !foreignBid(bidScopeOf(ev?.meta), active);
}
