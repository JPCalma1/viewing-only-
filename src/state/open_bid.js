/**
 * One writer for the open bid — PHASE_40_ONE_PATH.md §4 rules 1, 2 and 7 (PR 1.5).
 *
 * `setOpenBid(ctx)` is the only code that sets `bidContext` or publishes `bid:context_changed`
 * (`open_bid_census.spec.js` fails on any other writer in src/). The store owns the open bid; the bus
 * announces it: the payload is applied to the store first, then published with a non-enumerable
 * stamp. A pre-fan-out check reports any unstamped publish to the failure feed and the console;
 * the e2e fixture fails a walk on it.
 *
 * Switching to another bid reloads the page; changes within the same bid do not (rule 2). When a
 * snapshot is open (published · review · legacy) and a person's switch names another bid, the page
 * reloads through navigate_snapshot with the target in the URL (`?prefix=<bid>&panel=<door>`, read
 * by compass arrival at boot), keeping the review pin when it names the target. Routes that hold
 * work a reload would lose switch in place instead (`keep`: a typed Bind link and ticked files, an
 * upload's next step, a row's Process, the Chat thread); stale_bid_snapshot's release hooks run.
 *
 * Runtime fallback for one train: localStorage `luxon.openBid.legacyWriters` = "1" restores the old
 * path — a plain publish the store bridge mirrors — with no reload and no check.
 */
import * as eventBus from "../event_bus.js";
import { TOPICS } from "../event_topics.js";
import { prefixFromBidContext, sameBidIdentity } from "../open_stamps.js";
import { OPEN_KINDS, openSnapshot, pinNamesBid, reviewPin } from "./open_snapshot.js";
import { OPEN_BID_STAMP, applyBidContextPayload, bidContext } from "./stores.js";

export const LEGACY_WRITERS_KEY = "luxon.openBid.legacyWriters";
/** Console mark of an unstamped publish; the e2e fixture fails a walk that logs it. */
export const UNSTAMPED_MARK = "[luxon-open-bid] unstamped bid:context_changed";
/** The doors compass arrival may open after a switch reload (compass_arrival.COMPASS_PANELS). */
const RELOAD_DOORS = new Set(["decision_space", "versions", "manufacturing", "withdraw", "vendor_catalog"]);
/** Bid-scoped URL params a switch drops before it names the target. */
const BID_PARAMS = ["manifest", "open_attempt", "xkt", "review", "prefix", "run", "source", "panel", "instance_id", "case_id", "entry_id", "invocation_id"];
const EMPTY = Object.freeze({ prefix: "", project: "", bid: "" });

/** The one-train runtime fallback to the old writers. */
export function legacyWritersOn(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  try {
    return storage?.getItem(LEGACY_WRITERS_KEY) === "1";
  } catch {
    return false;
  }
}

/** True when `setOpenBid` published this payload. */
export function isStampedBidContext(payload) {
  return Boolean(payload && typeof payload === "object" && payload[OPEN_BID_STAMP] === true);
}

/**
 * A switch away from the open snapshot to another bid (a soft `_legacy` activate of the open
 * bid's project is the same bid — open_stamps.sameBidIdentity).
 * @param {object|null} next
 */
export function isCrossBidSwitch(next, prev = bidContext.get(), snap = openSnapshot.get()) {
  if (!next || !OPEN_KINDS.includes(snap?.kind)) return false;
  if (!prefixFromBidContext(next) && !String(next.bid || "").trim()) return false;
  const open = prev && prefixFromBidContext(prev) ? prev : { prefix: snap.prefix };
  return !sameBidIdentity(open, next);
}

/**
 * The URL a switch reloads to: the target bid and its door, nothing of the bid being left — the
 * review pin stays only when it names the target.
 */
export function switchUrl(next, { href = location.href, pin = reviewPin.get(), panel = "" } = {}) {
  const url = new URL(href);
  for (const key of BID_PARAMS) url.searchParams.delete(key);
  const prefix = prefixFromBidContext(next);
  url.searchParams.set("prefix", prefix);
  url.searchParams.set("panel", RELOAD_DOORS.has(panel) ? panel : "versions");
  if (pin && pinNamesBid(pin, prefix) && pin.manifest) {
    url.searchParams.set("manifest", pin.manifest);
    url.searchParams.set("review", "unapproved");
    url.searchParams.set("prefix", pin.prefix);
    if (pin.run) url.searchParams.set("run", pin.run);
  }
  return url.toString();
}

/**
 * Set (or clear, with null) the open bid.
 * @param {object|null|undefined} ctx  `{ project, bid, prefix, keyPrefix, … }` — Open stamps only from an Open
 * @param {{ panel?: string, keep?: boolean, reload?: (href: string) => void }} [opts]
 *   `panel`: the door the route opens next (carried through a switch reload);
 *   `keep`: the route holds work a reload would lose — switch in place.
 * @returns {{ reload: boolean, href?: string }}
 */
export function setOpenBid(ctx, opts = {}) {
  const next = ctx && typeof ctx === "object" ? ctx : null;
  if (legacyWritersOn()) {
    if (!next) bidContext.set(null);
    eventBus.publish(TOPICS.BID_CONTEXT_CHANGED, next || { ...EMPTY });
    return { reload: false };
  }
  if (!opts.keep && isCrossBidSwitch(next)) {
    const href = switchUrl(next, { panel: opts.panel });
    const go = opts.reload || ((u) => void import("../navigate_snapshot.js").then((m) => m.openSnapshotUrl(u)));
    go(href);
    return { reload: true, href };
  }
  const payload = next ? { ...next } : { ...EMPTY };
  applyBidContextPayload(next ? payload : null);
  Object.defineProperty(payload, OPEN_BID_STAMP, { value: true });
  eventBus.publish(TOPICS.BID_CONTEXT_CHANGED, payload);
  return { reload: false };
}

/** Report a publish that did not come through setOpenBid (failure feed + console). */
export function reportUnstampedBidContext(payload) {
  const where = prefixFromBidContext(payload) || "no bid";
  // eslint-disable-next-line no-console
  console.error(`${UNSTAMPED_MARK} (${where})`);
  void import("../viewer_failures.js")
    .then((m) => m.reportViewerFailure({ surface: "open_bid_writer", reason: "unstamped bid:context_changed: a writer outside setOpenBid" }))
    .catch(() => {});
}

eventBus.registerPreFanout?.(TOPICS.BID_CONTEXT_CHANGED, (payload) => {
  if (!isStampedBidContext(payload) && !legacyWritersOn()) reportUnstampedBidContext(payload);
});
