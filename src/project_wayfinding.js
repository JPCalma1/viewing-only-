/**
 * Recent bids on this device, and deterministic project/bid commands.
 *
 * The list lives in localStorage (`luxon.recentBids.v1`) and is labelled
 * "Recent on this device" by the left pane so it is never read as server data.
 * Sign-out wipes it. Chat commands such as "open bid mdcc/sample-bid" resolve here
 * with no model call.
 */
import { subscribeAuthSession } from "./credential_session.js";
import * as eventBus from "./event_bus.js";
import { prefixFromBidContext } from "./open_stamps.js";
import { bidContext } from "./state/stores.js";
import { setOpenBid } from "./state/open_bid.js";

export const RECENT_BIDS_KEY = "luxon.recentBids.v1";
export const MAX_RECENT_BIDS = 4;

const PROJECT_CMD = /(?:switch to|open|go to|find)\s+project\s+([a-z0-9][a-z0-9_-]*)/;
const BID_CMD = /(?:switch to|open|go to|find)\s+bid\s+([a-z0-9][a-z0-9_-]*)\/([a-z0-9][a-z0-9_-]*)/;

function browserStorage() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

function _entry(project, bid, prefix) {
  return {
    project,
    bid,
    prefix,
    label: `${project}/${bid}`,
  };
}

/**
 * @param {Storage|null} [storage]
 * @returns {{ project: string, bid: string, prefix: string, label: string }[]}
 */
export function readRecentBids(storage = browserStorage()) {
  if (!storage) return [];
  let raw = "";
  try {
    raw = storage.getItem(RECENT_BIDS_KEY) || "";
  } catch {
    return [];
  }
  if (!raw) return [];
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out = [];
  const seenPrefix = new Set();
  const seenLabel = new Set();
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const project = String(item.project || "").trim();
    const bid = String(item.bid || "").trim();
    const prefix = String(item.prefix || "").trim();
    if (!project || !bid || bid === "_legacy" || !prefix) continue;
    const row = _entry(project, bid, prefix);
    if (seenPrefix.has(row.prefix) || seenLabel.has(row.label)) continue;
    seenPrefix.add(row.prefix);
    seenLabel.add(row.label);
    out.push(row);
    if (out.length >= MAX_RECENT_BIDS) break;
  }
  return out;
}

/**
 * @param {object|null|undefined} ctx
 * @param {Storage|null} [storage]
 */
export function recordRecentBid(ctx, storage = browserStorage()) {
  if (!storage || !ctx || typeof ctx !== "object") return [];
  const project = String(ctx.project || "").trim();
  const bid = String(ctx.bid || "").trim();
  if (!project || !bid || bid === "_legacy") return readRecentBids(storage);
  let prefix = "";
  try {
    prefix = String(prefixFromBidContext(ctx) || "").trim();
  } catch {
    prefix = "";
  }
  if (!prefix) prefix = `luxon/${project}/${bid}`;
  const row = _entry(project, bid, prefix);
  const next = [
    row,
    ...readRecentBids(storage).filter((item) => item.prefix !== row.prefix && item.label !== row.label),
  ].slice(0, MAX_RECENT_BIDS);
  try {
    storage.setItem(RECENT_BIDS_KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: the open bid still stands */
  }
  return next;
}

/**
 * @param {Storage|null} [storage]
 */
export function clearRecentBids(storage = browserStorage()) {
  if (!storage) return;
  try {
    storage.removeItem(RECENT_BIDS_KEY);
  } catch {
    /* storage blocked */
  }
}

/**
 * @param {{ project?: string, bid?: string, prefix?: string }} entry
 * @param {{ publish?: (topic: string, payload: object) => void }} [opts]
 */
export function activateWayfindingBid(entry, opts = {}) {
  const project = String(entry?.project || "").trim();
  const bid = String(entry?.bid || "").trim() || "_legacy";
  const prefix = String(entry?.prefix || "").trim();
  const publish = typeof opts.publish === "function"
    ? opts.publish
    : (topic, payload) => {
        eventBus.publish(topic, payload);
      };
  if (setOpenBid({ project, bid, prefix, keyPrefix: prefix, source: "wayfinding" }, { panel: "versions" }).reload) return;
  publish("request:open_panel", {
    id: "versions",
    project,
    source: "wayfinding",
  });
}

/**
 * Deterministic project/bid command. Questions and how-to asks return null.
 * @param {string} text
 * @returns {{ kind: "project"|"bid", project: string, bid: string, prefix: string, label: string }|null}
 */
export function parseProjectWayfindingIntent(text) {
  const raw = String(text || "").trim();
  if (!raw || raw.includes("?") || /\bhow\b/i.test(raw)) return null;
  const lower = raw.toLowerCase();
  const bid = lower.match(BID_CMD);
  if (bid) {
    const project = bid[1];
    const name = bid[2];
    return {
      kind: "bid",
      project,
      bid: name,
      prefix: `luxon/${project}/${name}`,
      label: `${project}/${name}`,
    };
  }
  const project = lower.match(PROJECT_CMD);
  if (project) {
    const name = project[1];
    return {
      kind: "project",
      project: name,
      bid: "_legacy",
      prefix: `luxon/${name}/_legacy`,
      label: name,
    };
  }
  return null;
}

bidContext.subscribe((ctx) => {
  if (ctx) recordRecentBid(ctx);
});

subscribeAuthSession((ev) => {
  if (ev?.type === "logout") clearRecentBids();
});
