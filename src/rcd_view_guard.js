/** Fetch RCD¹ for the prefix captured at click. A late other-bid body does not paint. */

import { normalizeBidPrefix, rcdKeptForOpenedPrefix } from "./rcd_bid_match.js";

function claimedPrefix(source) {
  if (!source || typeof source !== "object") return "";
  return normalizeBidPrefix(source.keyPrefix || source.key_prefix);
}

function scopeOf(source) {
  if (!source || typeof source !== "object") return "";
  return String(source.scope || source.paramRowsScope || "").trim();
}

export async function pullOpenedBidRcd({
  prefix,
  slug,
  fetchImpl,
  resolveAuth,
  stillCurrent,
  current,
}) {
  const opened = normalizeBidPrefix(prefix);
  const raw = String(prefix || "").trim().replace(/^\/+|\/+$/g, "");
  const dryAt = raw.indexOf("/_dryrun/");
  const dryTail = dryAt > 0 ? raw.slice(dryAt) : "";
  const requested = opened && dryTail ? `${opened}${dryTail}` : opened;
  if (!opened || !String(slug || "").trim()) {
    return {
      action: "select",
      descriptor: {
        scope: "needs_selection",
        evidence: {
          state: "needs_selection",
          line: "Open a bid to see this bid's RCD¹.",
          sources: [],
          next_action: "open_bid",
          origin: "none",
        },
      },
    };
  }
  const auth = await resolveAuth();
  if (!auth?.configured) return null;
  if (stillCurrent && !stillCurrent()) return null;
  const base = String(auth.gatewayUrl || "").replace(/\/+$/, "");
  const q = new URLSearchParams({
    project: String(slug).trim(),
    key_prefix: requested || opened,
  });
  const response = await fetchImpl(`${base}/v1/rcd?${q.toString()}`, {
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization },
  });
  if (stillCurrent && !stillCurrent()) return null;
  if (!response?.ok) return null;
  const data = await response.json();
  const desc = data?.descriptor && typeof data.descriptor === "object" ? data.descriptor : {};
  const claimed = claimedPrefix(desc);
  if (claimed && claimed !== opened) return null;
  const scope = scopeOf(desc);
  if (scope === "project_package" || scope === "unscoped_publish") return null;
  const stamped = {
    ...desc,
    scope: "open_bid",
    keyPrefix: claimed || opened,
    evidence: data?.evidence || desc.evidence || null,
  };
  const currentKept = rcdKeptForOpenedPrefix(current, opened);
  if (!data?.present && currentKept?.present && (currentKept.paramRows || []).length) {
    return { action: "keep", descriptor: null };
  }
  return { action: "set", descriptor: stamped };
}
