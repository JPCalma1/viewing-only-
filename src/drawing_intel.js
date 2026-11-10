/**
 * Phase 23 W3 — read the drawing-intel surface (legend decode + sheet callouts).
 *
 * One GET per bid prefix (memoised); a 404 or any failure stays silent —
 * panels decorate only when real rows come back. Never invents legend
 * symbols or callout edges.
 */

import { dropIfGuardMoved, gatewayJson, guardFetchOpts } from "./gateway/client.js";
import { ownerPrefix } from "./bid_prefix.js";

const _cache = new Map(); // prefix -> Promise<payload|null>

async function _gatewayJson(path, getOpenBid = "") {
  const asked = typeof getOpenBid === "function" ? getOpenBid() : getOpenBid;
  const body = await gatewayJson(path, {}, guardFetchOpts(getOpenBid, "drawing_intel"));
  return dropIfGuardMoved(asked, getOpenBid, body);
}

/**
 * Fetch the drawing-intel payload for a bid prefix.
 * @param {string} prefix
 * @param {{ gatewayJson?: (path: string) => Promise<any> }} [opts]
 * @returns {Promise<{legend?: any[], xrefs?: any[], counts?: object}|null>}
 */
export function fetchDrawingIntel(prefix, opts = {}) {
  const pfx = ownerPrefix(String(prefix || "").trim());
  if (!pfx) return Promise.resolve(null);
  const getOpenBid = opts.getOpenBid || "";
  const supplied = typeof opts.gatewayJson === "function" ? opts.gatewayJson : null;
  const gw = supplied
    ? async (path) => {
        const asked = typeof getOpenBid === "function" ? getOpenBid() : getOpenBid;
        const body = await supplied(path);
        return dropIfGuardMoved(asked, getOpenBid, body);
      }
    : (path) => _gatewayJson(path, getOpenBid);
  if (!_cache.has(pfx)) {
    const promise = Promise.resolve()
      .then(() => gw(`/v1/drawing-intel?prefix=${encodeURIComponent(pfx)}`))
      .catch(() => null)
      .then((payload) => {
        if (
          (!payload || (!payload.legend?.length && !payload.xrefs?.length))
          && _cache.get(pfx) === promise
        ) _cache.delete(pfx);
        return payload;
      });
    _cache.set(pfx, promise);
  }
  return _cache.get(pfx);
}

/** Test hook — drop memoised payloads. */
export function _resetDrawingIntelCache() {
  _cache.clear();
}

/**
 * symbol (upper) -> meaning, first occurrence wins.
 * @param {object|null} intel
 * @returns {Map<string, string>}
 */
export function legendMapOf(intel) {
  const map = new Map();
  for (const row of intel?.legend || []) {
    const symbol = String(row?.symbol || "").trim().toUpperCase();
    const meaning = String(row?.meaning || "").trim();
    if (symbol && meaning && !map.has(symbol)) map.set(symbol, meaning);
  }
  return map;
}

/**
 * Legend codes present as whole tokens in `text`.
 * @param {string} text
 * @param {Map<string, string>} legendMap
 * @returns {Array<{symbol: string, meaning: string}>}
 */
export function legendCodesIn(text, legendMap) {
  const hay = ` ${String(text || "").toUpperCase()} `;
  const hits = [];
  for (const [symbol, meaning] of legendMap || []) {
    if (symbol.length < 2) continue;
    if (hits.some((h) => h.symbol === symbol)) continue;
    const needle = symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(^|[^A-Z0-9])${needle}([^A-Z0-9]|$)`).test(hay)) {
      hits.push({ symbol, meaning });
    }
  }
  return hits;
}

/**
 * Callout edges that leave `sheetNo` (a Sheet column value like "A-101").
 * @param {object|null} intel
 * @param {string} sheetNo
 * @returns {any[]}
 */
export function xrefsFromSheet(intel, sheetNo) {
  const want = String(sheetNo || "").trim().toUpperCase().replace(/\s+/g, " ");
  if (!want) return [];
  return (intel?.xrefs || []).filter(
    (e) => String(e?.fromSheetNo || "").trim().toUpperCase() === want,
  );
}
