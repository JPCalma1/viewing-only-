/**
 * The one answer to "which prefix?" — PHASE_40_ONE_PATH.md §4 rule 6 (T4 3.1, NS-115).
 *
 * A loaded snapshot's own prefix (manifest / host getter) wins; else the open bid context. `need: "open"`
 * answers only for a context with Open stamps (never a leftover pick); `owner` maps a `_dryrun` run to its
 * owner bid. Path code asks here instead of reading `bidContext` itself (prefix_resolver_census.spec.js).
 */
import { bidIsOpened, prefixFromBidContext } from "../open_stamps.js";
import { bidContext } from "./stores.js";

const _trim = (raw) => String(raw || "").trim().replace(/\/+$/, "");

/** `…/<bid>/_dryrun/<run>` → `…/<bid>`; anything else unchanged. */
export function ownerPrefixOf(raw) {
  const p = _trim(raw);
  const cut = p.indexOf("/_dryrun/");
  return cut > 0 ? p.slice(0, cut) : p;
}

/**
 * @param {{
 *   getter?: (() => string)|string|null,
 *   ctx?: (() => object|null|undefined)|object|null,
 *   need?: "selected"|"open",
 *   owner?: boolean,
 * }} [opts]
 * @returns {string}
 */
export function selectBidPrefix({ getter, ctx, need = "selected", owner = false } = {}) {
  let prefix = "";
  try {
    prefix = _trim(typeof getter === "function" ? getter() : getter);
  } catch {
    prefix = "";
  }
  if (!prefix) {
    try {
      const c = (typeof ctx === "function" ? ctx() : ctx === undefined ? bidContext.get?.() : ctx) || null;
      prefix = need === "open" && !bidIsOpened(c) ? "" : prefixFromBidContext(c);
    } catch {
      prefix = "";
    }
  }
  return owner ? ownerPrefixOf(prefix) : prefix;
}
