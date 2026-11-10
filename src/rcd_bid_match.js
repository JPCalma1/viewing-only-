/** Compare an RCD¹ body to the opened bid. Canonical prefix matches Process and ONM. */

import { normalizeBidPrefix as canonicalBidPrefix } from "./bid_prefix.js";

export function normalizeBidPrefix(prefix) {
  return canonicalBidPrefix(prefix);
}

function claimedPrefix(source) {
  if (!source || typeof source !== "object") return "";
  return normalizeBidPrefix(source.keyPrefix || source.key_prefix);
}

function scopeOf(source) {
  if (!source || typeof source !== "object") return "";
  return String(source.scope || source.paramRowsScope || "").trim();
}

export function rcdAcceptedForBid(source, openedPrefix) {
  if (source == null || typeof source !== "object") return null;
  const opened = normalizeBidPrefix(openedPrefix);
  const claimed = claimedPrefix(source);
  const scope = scopeOf(source);
  if (!opened) {
    if (scope === "open_bid" && claimed) return source;
    if (scope === "open_bid" || claimed) return null;
    return source;
  }
  if (scope === "project_package" || scope === "unscoped_publish" || scope === "needs_selection") {
    return null;
  }
  if (claimed && claimed !== opened) return null;
  if (scope === "open_bid") return claimed === opened ? source : null;
  if (!claimed) return null;
  return source;
}

export function rcdKeptForOpenedPrefix(rcd, openedPrefix) {
  const opened = normalizeBidPrefix(openedPrefix);
  if (!opened) return rcd || null;
  if (!rcd || typeof rcd !== "object") return null;
  const claimed = claimedPrefix(rcd);
  const scope = scopeOf(rcd);
  if (scope === "project_package" || scope === "unscoped_publish" || scope === "needs_selection") {
    return null;
  }
  if (scope === "open_bid" && claimed === opened) return rcd;
  if (!scope && !claimed) return null;
  if (claimed === opened) return rcd;
  return null;
}

export function openedPrefixFromContext(ctx) {
  if (!ctx || typeof ctx !== "object") return "";
  const raw = String(ctx.prefix || ctx.keyPrefix || ctx.key_prefix || ctx.spacesKeyPrefix || "");
  // A manifest-derived flat run (`luxon/<run>`) IS the backend prefix;
  // normalizeBidPrefix would rewrite it as `luxon/mdcc/<run>` — a different
  // bid on the server. Keep the literal form.
  if (/^\s*luxon\/[^/]+\s*$/.test(raw)) return raw.trim();
  return normalizeBidPrefix(raw);
}
