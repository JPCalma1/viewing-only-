/**
 * Low-latency image resolver/cache for the Image Bank.
 *
 * The Image Bank renders thumbnails of reference imagery pulled from the same
 * workspace as the parts bank. Re-opening the panel, scrolling a grid, or
 * referencing the same image twice must NOT re-fetch or re-decode — so this
 * module memoises a *renderable URL* per workspace item id and serves it
 * synchronously on every subsequent read.
 *
 * It is provider-agnostic: a workspace item may carry its pixels as a data URL
 * (the mock provider), a Blob / bytes (a real Graph download), or a direct
 * content URL. `imageUrlFromItem` (pure) normalises all of those to one URL;
 * `resolveImageUrl` adds the async getItem + memoisation around it.
 *
 * Bounded: an LRU cap keeps at most `MAX_ENTRIES` URLs live and revokes any
 * object URLs it minted on eviction, so a long session never leaks blob URLs.
 */

const MAX_ENTRIES = 96;

/** @type {Map<string, { url: string, revoke: boolean }>} */
const _cache = new Map();

function _hasObjectUrl() {
  return (
    typeof URL !== "undefined" &&
    typeof URL.createObjectURL === "function" &&
    typeof Blob !== "undefined"
  );
}

/**
 * Derive a renderable URL from a normalized workspace item, WITHOUT any I/O.
 * Pure given its input (the only side effect is minting an object URL when the
 * item ships raw bytes/Blob and the runtime supports it). Returns "" when the
 * item carries nothing paintable.
 *
 * Priority: explicit data/content URL → Blob → ArrayBuffer/bytes → "".
 *
 * @param {object} item a WorkspaceFileProvider item from getItem()
 * @returns {{ url: string, revoke: boolean }}
 */
export function imageUrlFromItem(item) {
  const it = item && typeof item === "object" ? item : {};
  const direct =
    (typeof it.contentDataUrl === "string" && it.contentDataUrl) ||
    (typeof it.contentUrl === "string" && it.contentUrl) ||
    (typeof it.downloadUrl === "string" && it.downloadUrl) ||
    "";
  if (direct) return { url: direct, revoke: false };

  const mime = String(it.mimeType || "image/png");
  if (_hasObjectUrl()) {
    try {
      if (it.contentBlob instanceof Blob) {
        return { url: URL.createObjectURL(it.contentBlob), revoke: true };
      }
      if (it.contentBytes || it.contentBuffer) {
        const blob = new Blob([it.contentBytes || it.contentBuffer], { type: mime });
        return { url: URL.createObjectURL(blob), revoke: true };
      }
    } catch {
      /* fall through to "" — a missing thumbnail must never throw */
    }
  }
  return { url: "", revoke: false };
}

/** Synchronously peek the resolved URL for an item id (no fetch). "" if cold. */
export function getCachedImageUrl(itemId) {
  const hit = _cache.get(String(itemId || ""));
  return hit ? hit.url : "";
}

function _evictIfNeeded() {
  while (_cache.size > MAX_ENTRIES) {
    const oldestKey = _cache.keys().next().value;
    const entry = _cache.get(oldestKey);
    _cache.delete(oldestKey);
    if (entry && entry.revoke && _hasObjectUrl()) {
      try {
        URL.revokeObjectURL(entry.url);
      } catch {
        /* best-effort */
      }
    }
  }
}

function _store(key, resolved) {
  // Re-insert to mark as most-recently-used (Map preserves insertion order).
  if (_cache.has(key)) _cache.delete(key);
  _cache.set(key, resolved);
  _evictIfNeeded();
  return resolved.url;
}

/**
 * Resolve (and memoise) a renderable URL for a workspace image item.
 * First read fetches via `provider.getItem`; every later read is synchronous
 * from cache. Never throws — a failed resolve caches "" so we don't hammer a
 * dead item, and callers can show a placeholder.
 *
 * @param {{ getItem: (id: string) => Promise<object|null> }} provider
 * @param {string} itemId
 * @returns {Promise<string>} the renderable URL, or "" when unavailable.
 */
export async function resolveImageUrl(provider, itemId) {
  const key = String(itemId || "");
  if (!key) return "";
  if (_cache.has(key)) {
    // Touch for LRU recency, then return.
    const hit = _cache.get(key);
    _cache.delete(key);
    _cache.set(key, hit);
    return hit.url;
  }
  if (!provider || typeof provider.getItem !== "function") return "";
  let item = null;
  try {
    item = await provider.getItem(key);
  } catch {
    item = null;
  }
  return _store(key, item ? imageUrlFromItem(item) : { url: "", revoke: false });
}

/**
 * Prime the cache directly when the caller already holds the item descriptor
 * (e.g. straight off a pull), so the first thumbnail paints with no getItem.
 *
 * @param {string} itemId
 * @param {object} item a WorkspaceFileProvider item
 * @returns {string} the resolved URL
 */
export function primeImageFromItem(itemId, item) {
  const key = String(itemId || "");
  if (!key) return "";
  if (_cache.has(key)) return _cache.get(key).url;
  return _store(key, imageUrlFromItem(item));
}

/** Drop one entry (by id) or the whole cache, revoking any object URLs. */
export function clearImageCache(itemId) {
  if (itemId == null) {
    if (_hasObjectUrl()) {
      for (const entry of _cache.values()) {
        if (entry.revoke) {
          try {
            URL.revokeObjectURL(entry.url);
          } catch {
            /* best-effort */
          }
        }
      }
    }
    _cache.clear();
    return;
  }
  const key = String(itemId);
  const entry = _cache.get(key);
  if (entry && entry.revoke && _hasObjectUrl()) {
    try {
      URL.revokeObjectURL(entry.url);
    } catch {
      /* best-effort */
    }
  }
  _cache.delete(key);
}

/** Live entry count — for tests / diagnostics. */
export function imageCacheSize() {
  return _cache.size;
}

