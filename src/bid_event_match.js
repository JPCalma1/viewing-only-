/**
 * EVENT_FACTORY.md F2 — the small half of the bid-events stream, for panels in the entry chunk.
 *
 * `eventForBid` says whether a `bid:event` names this project's bid; `startBidEventsLater` starts the
 * viewer-wide stream (`bid_events_stream.js`) with a dynamic import, so the stream stays out of the
 * importer's chunk (the entry never rises).
 */

/** True when a `bid:event` names this project's bid (`…/project/bid`). */
export function eventForBid(event, project, bid) {
  const parts = String(event?.prefix || "").split("/").filter(Boolean);
  return Boolean(project && bid) && parts.length >= 2 && parts.at(-1) === bid && parts.at(-2) === project;
}

/** Start the one viewer-wide stream without pulling it into this chunk. */
export function startBidEventsLater() {
  return import("./bid_events_stream.js").then((m) => m.startBidEvents()).catch(() => {});
}

export default { eventForBid, startBidEventsLater };
