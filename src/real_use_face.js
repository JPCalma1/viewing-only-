/**
 * Real use (WAY_FORWARD push 1, 2026-10-21) — one line on Platform Command: how far real people took
 * the organization's bids, step by step, and how many started journeys reached Return.
 *
 * GET /v1/runtime/real-use reads the capability reading the gateway already files every 15 minutes
 * (people only: the seal project and trial bids are left out). Read when the panel is shown; the
 * line names its time. Unread is said, never shown as zero.
 */
import { fetchWithDeadline } from "./fetch_deadline.js";
import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";
import { tr } from "./i18n.js";

export async function fetchRealUse(opts = {}) {
  const auth = await (opts.resolveGatewayAuth || resolveGatewayAuth)();
  if (!auth?.authorization) return null;
  try {
    const r = await (opts.fetch || fetchWithDeadline)((opts.gatewayUrl || gatewayUrl)("/v1/runtime/real-use"), {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!r?.ok) return null;
    const body = await r.json();
    return body && typeof body.line === "string" ? body : null;
  } catch {
    return null;
  }
}

/** Paint ``body`` (null = could not be read) into ``node``. */
export function realUseText(body) {
  if (!body) return tr("Real use: could not be read just now.");
  const at = body.as_of ? ` (${tr("as of")} ${String(body.as_of).replace("T", " ").replace("Z", " UTC")})` : "";
  return `${body.line}${at}`;
}

export async function paintRealUse(node, opts = {}) {
  if (!node) return;
  node.textContent = realUseText(await fetchRealUse(opts));
}
