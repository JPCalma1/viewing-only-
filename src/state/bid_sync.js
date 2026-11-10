/**
 * S12 c4 — bid-context propagation for prefix-scoped panels.
 *
 * `bid:context_changed` fires whenever the active bid is (re)wired
 * (manifest load, scene/bid switch — see `_syncHostCurrentBid` in main.js).
 * The Bring-in surfaces already subscribed, but the prefix-scoped Decide /
 * Issue panels (STEP, procurement, vendors, deliverables, decision space,
 * Governance) only refetched on open or on gateway-settings change — so a
 * panel left open across a bid switch kept showing the PREVIOUS bid's rows.
 *
 * One shared subscription closes that seam: refresh when the panel is
 * currently showing data, do nothing otherwise (every one of these panels
 * already refetches on each open, so an invalidate step is unnecessary).
 *
 * @param {object} opts
 * @param {() => boolean} [opts.isVisible] Gate — refresh only when it returns
 *   true. Omit for always-on chrome (e.g. the identity header).
 * @param {() => unknown} opts.refresh Refetch callback (may return a promise).
 * @param {string[]} [opts.also] Extra bus topics (e.g. `decision:row_added`,
 *   `ingest:row_added`) that use the same visibility gate. Bid switch stays
 *   the default.
 * @returns {() => void} Unsubscribe.
 */
export function subscribeBidContext({ isVisible, refresh, also = [] } = {}) {
  const bus = typeof window !== "undefined" ? window.eventBus : null;
  if (!bus || typeof bus.subscribe !== "function") return () => {};
  const extras = Array.isArray(also)
    ? also.filter((t) => typeof t === "string" && t && t !== "bid:context_changed")
    : [];
  const topics = ["bid:context_changed", ...extras];
  const onPulse = () => {
    try {
      if (typeof isVisible === "function" && !isVisible()) return;
      void refresh?.();
    } catch {
      /* bid sync is best-effort; the open-path refetch still covers it */
    }
  };
  const offs = topics.map((topic) => bus.subscribe(topic, onPulse));
  return () => {
    for (const off of offs) {
      try {
        off?.();
      } catch {
        /* unsubscribe is best-effort */
      }
    }
  };
}
