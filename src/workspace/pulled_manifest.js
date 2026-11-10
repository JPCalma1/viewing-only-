import { owningBidApiPrefix } from "../bid_api_prefix.js";
import { isBidBoundPrefix } from "../bid_prefix.js";
/**
 * Pulled-manifest store — lineage helpers + a same-tab memory for practice
 * pulls. Spaces is SoR (`GET …/pulled-manifest`). The retired browser-global
 * key is never read or written (TARGET_STATE P2 hop 9).
 *
 * Injectable `Storage` is for unit tests of upsert only — not the product path.
 */

export const PULLED_MANIFEST_KEY = "luxon.workspace.pulledManifest.v1";
export const PULLED_MANIFEST_VERSION = 1;

/** Same-tab practice memory — never localStorage, never a reload SoR. */
let _memory = { version: PULLED_MANIFEST_VERSION, entries: {} };

/** Document-control status values a pulled revision can carry. */
export const DOC_STATUS = Object.freeze({
  CURRENT: "current",
  SUPERSEDED: "superseded",
});

function forgetRetiredKey() {
  try {
    if (typeof localStorage !== "undefined") localStorage.removeItem(PULLED_MANIFEST_KEY);
  } catch {
    /* leftover wipe is best-effort */
  }
}

/**
 * Normalize a pulled item (a full provider descriptor OR a stamped provenance
 * record) into a stable lineage entry. Never throws.
 *
 * @param {object} item
 * @returns {{itemId:string,name:string,path:string,libraryId:string,
 *   revisionTag:string,status:string,supersededById:string,webUrl:string,
 *   modified:string}}
 */
export function lineageEntry(item) {
  const it = item && typeof item === "object" ? item : {};
  return {
    itemId: String(it.id || it.itemId || ""),
    name: String(it.name || ""),
    path: String(it.path || ""),
    libraryId: String(it.libraryId || ""),
    revisionTag: String(it.revisionTag || ""),
    cTag: String(it.cTag || ""),
    status: String(it.status || "").toLowerCase(),
    supersededById: String(it.supersededById || ""),
    webUrl: String(it.webUrl || ""),
    modified: String(it.modified || ""),
  };
}

/**
 * Has the live item's content changed since the recorded pull? Graph's cTag
 * is exact and moves only on content; when both sides carry one it decides
 * alone. Otherwise fall back to the human revision label / modified time
 * (TARGET_STATE P2: revision is a stamp, never a calendar date, wherever the
 * provider gives us one).
 */
export function contentRevised(recorded, live) {
  const a = String((recorded && recorded.cTag) || "");
  const b = String((live && live.cTag) || "");
  if (a && b) return a !== b;
  return (
    live.revisionTag !== recorded.revisionTag ||
    Boolean(live.modified && live.modified !== recorded.modified)
  );
}

/**
 * A pulled revision is STALE when document control knows a newer one exists:
 * either it is itself marked superseded, or it names a replacement.
 *
 * @param {{status?:string,supersededById?:string}} entry
 */
export function isStale(entry) {
  if (!entry) return false;
  return (
    String(entry.status || "").toLowerCase() === DOC_STATUS.SUPERSEDED ||
    !!String(entry.supersededById || "")
  );
}

function readRaw(storage) {
  forgetRetiredKey();
  if (storage) {
    try {
      const parsed = JSON.parse(storage.getItem(PULLED_MANIFEST_KEY) || "");
      if (parsed && typeof parsed === "object" && parsed.entries) {
        return { version: PULLED_MANIFEST_VERSION, entries: { ...parsed.entries } };
      }
    } catch {
      /* missing / malformed → fresh */
    }
    return { version: PULLED_MANIFEST_VERSION, entries: {} };
  }
  return { version: PULLED_MANIFEST_VERSION, entries: { ..._memory.entries } };
}

function writeRaw(storage, data) {
  forgetRetiredKey();
  if (storage) {
    try {
      storage.setItem(PULLED_MANIFEST_KEY, JSON.stringify(data));
    } catch {
      /* injectable store full — tests still see the in-memory return */
    }
    return;
  }
  _memory = { version: PULLED_MANIFEST_VERSION, entries: { ...data.entries } };
}

/**
 * Record a batch of pulled items, keyed by itemId (a later pull of the same
 * file updates its revision + pulledAt). Items without an itemId are skipped.
 *
 * @param {object[]} items
 * @param {{storage?:Storage, now?:()=>number}} [opts]
 * @returns {Array<object>} the full manifest after recording (newest first)
 */
export function recordPull(items, { storage, now } = {}) {
  const clock = typeof now === "function" ? now : () => Date.now();
  const at = clock();
  const data = readRaw(storage);
  for (const item of Array.isArray(items) ? items : []) {
    const entry = lineageEntry(item);
    if (!entry.itemId) continue;
    data.entries[entry.itemId] = { ...entry, pulledAt: at };
  }
  writeRaw(storage, data);
  return readManifest({ storage });
}

/**
 * Read all recorded lineage entries, newest pull first.
 *
 * @param {{storage?:Storage}} [opts]
 * @returns {Array<object>}
 */
export function readManifest({ storage } = {}) {
  const data = readRaw(storage);
  return Object.values(data.entries).sort(
    (a, b) => (b.pulledAt || 0) - (a.pulledAt || 0),
  );
}

/** How many revisions in the manifest are stale (a newer one exists). */
export function staleCount({ storage } = {}) {
  return readManifest({ storage }).filter(isStale).length;
}

/**
 * Turn a failed live lookup into a marker `diffEntries` understands. Only a
 * Graph 404 means the file is gone; a throttle, a network drop, or a consent
 * hiccup means we do not know — and "do not know" must never paint as
 * "removed from SharePoint" (TARGET_STATE P2: a failed lookup is unknown).
 *
 * @param {string} itemId
 * @param {unknown} err  the rejection from provider.getItem
 * @returns {null | {itemId: string, lookupFailed: true}} null ⇒ truly gone
 */
export function lookupFailureMarker(itemId, err) {
  const msg = String((err && err.message) || err || "");
  const status = Number(err && err.status);
  if (status === 404 || /\bHTTP 404\b/.test(msg)) return null;
  return { itemId: String(itemId || ""), lookupFailed: true };
}

/**
 * Diff what you last pulled against the workspace's current state — the
 * "what changed since last pull" answer. Pure: the caller fetches the live
 * items (by itemId) and hands them in. Each previously-pulled file lands in
 * exactly one bucket:
 *   - removed:    no longer in the workspace (the lookup said 404).
 *   - unknown:    the lookup failed for another reason — not counted as changed.
 *   - superseded: now replaced by a newer revision (wasn't when you pulled).
 *   - revised:    a different revision tag / modified time than you pulled.
 *   - unchanged:  same as when you pulled it.
 *
 * @param {Array<object>} manifestEntries  what was pulled (lineage entries)
 * @param {Array<object>} liveItems        current provider items (any with an id),
 *   or `lookupFailureMarker` results for lookups that failed
 * @returns {{removed:object[],unknown:object[],superseded:object[],revised:object[],
 *   unchanged:object[],changedCount:number,unknownCount:number}}
 */
export function diffEntries(manifestEntries, liveItems) {
  const live = new Map();
  const failed = new Set();
  for (const it of Array.isArray(liveItems) ? liveItems : []) {
    const id = String((it && (it.id || it.itemId)) || "");
    if (!id) continue;
    if (it.lookupFailed) failed.add(id);
    else live.set(id, lineageEntry(it));
  }
  const removed = [];
  const unknown = [];
  const superseded = [];
  const revised = [];
  const unchanged = [];
  for (const m of Array.isArray(manifestEntries) ? manifestEntries : []) {
    const entry = lineageEntry(m);
    if (!entry.itemId) continue;
    const cur = live.get(entry.itemId);
    if (!cur) {
      (failed.has(entry.itemId) ? unknown : removed).push({ entry, live: null });
      continue;
    }
    if (isStale(cur) && !isStale(entry)) {
      superseded.push({ entry, live: cur });
    } else if (contentRevised(entry, cur)) {
      revised.push({ entry, live: cur });
    } else {
      unchanged.push({ entry, live: cur });
    }
  }
  return {
    removed,
    unknown,
    superseded,
    revised,
    unchanged,
    changedCount: removed.length + superseded.length + revised.length,
    unknownCount: unknown.length,
  };
}

/** Forget the same-tab memory (and wipe the retired browser key). */
export function clearManifest({ storage } = {}) {
  forgetRetiredKey();
  _memory = { version: PULLED_MANIFEST_VERSION, entries: {} };
  if (!storage) return;
  try {
    storage.removeItem(PULLED_MANIFEST_KEY);
  } catch {
    /* best-effort */
  }
}

export function entriesFromPulledManifest(body) {
  return ((body && body.items) || []).map(lineageEntry).filter((e) => e.itemId);
}

/** Bid Spaces list. Empty prefix / failed GET → []. Wipes the retired key. */
export async function readBidPulledManifest({ prefix, fetchImpl } = {}) {
  forgetRetiredKey();
  if (typeof fetchImpl !== "function") return [];
  const raw = owningBidApiPrefix(String(prefix || "").replace(/^\/+|\/+$/g, ""));
  // Bare roots / _legacy umbrellas are not bids — keep the harmless `_` read.
  const pfx = isBidBoundPrefix(raw) ? raw : "_";
  try {
    const r = await fetchImpl(`/v1/bids/${pfx}/sharepoint/pulled-manifest`);
    return r && r.ok ? entriesFromPulledManifest(await r.json()) : [];
  } catch {
    return [];
  }
}
