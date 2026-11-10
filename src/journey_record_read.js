/**
 * JOURNEY_SPINE S3 — the open bid's journey record (GET /v1/runtime/journey): its stage, its one next
 * step, the role that moves it and since when. Read when the bid changes and again when the bid's
 * events say it moved (`bid:event`, gathered); no timer of its own. The "You are here" trail loads this
 * lazily and paints one segment; My work's oldest waits share its age line.
 */
import { tr } from "./i18n.js";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";
import { prefixFromBidContext } from "./open_stamps.js";
import { isProcessableBidPrefix } from "./bid_prefix.js";
import { bidContext as _bidContext } from "./state/stores.js";
import { setOpenBid } from "./state/open_bid.js";
import { rememberServerNext } from "./journey_next_step.js";
import { processFailureLine } from "./process_failure_words.js";

/** The record's door (`journey_stage.NEXT`) → the drawer panel it opens. */
export const JOURNEY_DOOR_PANEL = Object.freeze({
  versions: "versions",
  decision_space: "decision_space",
  withdraw: "withdraw",
});

/** A stage in words ("" for one the record does not name). */
export function stageSay(stage) {
  switch (stage) {
    case "not_started": return tr("Not started");
    case "processing": return tr("Processing");
    case "stalled": return tr("Stalled");
    case "deciding": return tr("Deciding");
    case "packing": return tr("Packing");
    case "approving": return tr("Approving");
    case "returning": return tr("Returning");
    case "returned": return tr("Returned");
    case "blocked": return tr("Blocked");
    case "unread": return tr("Unread");
    default: return "";
  }
}

/** Whose move it is. Phase 32 G5: an approval names the project's approvers (or says any member may,
 * in a Sandbox project) when the journey carries the project's governance; a role otherwise. */
export function roleSay(owner, governance = null) {
  if (owner === "approver" && governance && typeof governance === "object") {
    const named = (Array.isArray(governance.approvers) ? governance.approvers : []).filter(Boolean);
    if (named.length) return tr("waiting on {names} to approve").replace("{names}", named.join(", "));
    if (governance.stage === "sandbox") return tr("any project member can approve");
  }
  switch (owner) {
    case "operator": return tr("an operator's move");
    case "approver": return tr("an approver's move");
    default: return "";
  }
}

/** How long a journey has waited in its stage: "waiting 3 day(s)" — "" when its time is unknown. */
export function waitedLabel(since, now = Date.now()) {
  const at = Date.parse(String(since || ""));
  if (!Number.isFinite(at)) return "";
  const hours = Math.max(0, (now - at) / 3_600_000);
  if (hours < 1) return tr("waiting under an hour");
  if (hours < 48) return tr("waiting {n} hour(s)").replace("{n}", String(Math.floor(hours)));
  return tr("waiting {n} day(s)").replace("{n}", String(Math.floor(hours / 24)));
}

/**
 * One trail segment for a record: "Bid: Packing, waiting 3 day(s)", its next step and owner as the
 * title, its door as the click. Null when there is no record or it was unread (the trail says nothing
 * rather than guess).
 */
export function journeySegment(record, now = Date.now()) {
  const say = record?.stage === "unread" ? "" : stageSay(String(record?.stage || ""));
  if (!say) return null;
  const waited = record.stage === "returned" ? "" : waitedLabel(record.stage_since, now);
  const panel = JOURNEY_DOOR_PANEL[String(record.door || "")] || "";
  // S5: a proposed re-run leads; pressing Process in Versions is the person's yes.
  const rerun = record.rerun?.line ? tr(String(record.rerun.line)) : "";
  const failureAdvice =
    record.stage === "blocked"
      ? record.failure_words?.line ||
        (record.blocked_by ? processFailureLine(record.blocked_by) : "")
      : "";
  const title = [rerun || tr(String(record.next || "")), roleSay(String(record.owner || ""), record.governance), String(record.blocked_by || ""),
    failureAdvice, rerun ? waited : ""].filter(Boolean).join(" · ");
  const tail = rerun ? tr("re-run proposed") : waited;
  return {
    key: "journey",
    label: `${tr("Bid")}: ${say}${tail ? `, ${tail}` : ""}`,
    title,
    topic: panel ? "request:open_panel" : null,
    payload: panel ? { id: panel, source: "journey" } : null,
  };
}

/** Switch to a journey's bid and open its door (My work and Platform Command lines). */
export function openJourney(journey, bus = eventBus) {
  const prefix = String(journey?.prefix || "").trim();
  const [, project, ...rest] = prefix.split("/");
  const id = JOURNEY_DOOR_PANEL[String(journey?.door || "")];
  if (project && rest.length && setOpenBid({ prefix, project, bid: rest.join("/") }, { panel: id }).reload) return;
  if (id) bus.publish("request:open_panel", { id, source: "journey" });
}

/** GET /v1/runtime/journey for one bid. Null when it cannot be read (signed out, 4xx/5xx, offline). */
export async function readJourney(prefix, opts = {}) {
  const want = String(prefix || "").trim().replace(/^\/+|\/+$/g, "");
  if (!want || !isProcessableBidPrefix(want)) return null;
  try {
    const auth = await (opts.resolveGatewayAuth || resolveGatewayAuth)();
    if (!auth?.authorization) return null;
    const url = (opts.gatewayUrl || gatewayUrl)(`/v1/runtime/journey?prefix=${encodeURIComponent(want)}`);
    if (!url) return null;
    const response = await (opts.fetchWithDeadline || fetchWithDeadline)(url, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!response?.ok) return null;
    const body = await response.json();
    return body && typeof body === "object" && body.stage && body.stage !== "unread" ? body : null;
  } catch {
    return null;
  }
}

/**
 * Follow the open bid's journey: read it now, again when the bid changes, and once per burst of that
 * bid's `bid:event`. `onRecord(record|null)` hears each read. Returns the dispose.
 */
export function watchOpenBidJourney({ onRecord, bidContext = _bidContext, bus = eventBus, gatherMs = 1500, ...opts } = {}) {
  let prefix = "";
  let seq = 0;
  let pending = null;
  const clean = (p) => String(p || "").trim().replace(/^\/+|\/+$/g, "");
  const read = async () => {
    const mine = ++seq;
    const want = prefix;
    const record = want ? await readJourney(want, opts) : null;
    if (mine === seq) {
      rememberServerNext(want, record);
      onRecord?.(record);
    }
  };
  const unsubBid = bidContext.subscribe((ctx) => {
    const next = clean(prefixFromBidContext(ctx));
    if (next === prefix) return;
    prefix = next;
    void read();
  });
  const unsubEvent = bus.subscribe(TOPICS.BID_EVENT, (event) => {
    if (!prefix || clean(event?.prefix) !== prefix || pending) return;
    pending = setTimeout(() => { pending = null; void read(); }, gatherMs);
  });
  return () => {
    seq += 1;
    clearTimeout(pending);
    unsubBid?.();
    unsubEvent?.();
  };
}

let _record;
let _follow = null;
const _listeners = new Set();

/**
 * The viewer's one follower of the open bid's journey. The header repaints its trail every 15 s, so a
 * trail mount listens here and never reads on its own; each hears the segment at once, its age
 * recomputed. Returns the unlisten.
 */
export function followOpenBidJourney(listener) {
  _listeners.add(listener);
  if (_record !== undefined) listener(journeySegment(_record));
  _follow ||= watchOpenBidJourney({
    onRecord: (record) => {
      _record = record;
      for (const each of _listeners) each(journeySegment(record));
    },
  });
  return () => _listeners.delete(listener);
}

export default {
  JOURNEY_DOOR_PANEL, followOpenBidJourney, journeySegment, openJourney, readJourney, stageSay, waitedLabel, watchOpenBidJourney,
};
