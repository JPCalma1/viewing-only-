/**
 * Viewer failure feed (WAY_FORWARD §28 R1) — the viewer reports its own
 * error cards. A 3D model that did not open, an Open that looped back, a
 * save refused, a panel unread: each posts `{bid, surface, reason, file?,
 * http?}` to `POST /v1/viewer-failures/events` and lands on Platform
 * Command's *Failures today* line within a minute — instead of reaching
 * nobody until a person writes in.
 *
 * Fire-and-forget: a feed that cannot post never disturbs the card it
 * reports. The same report inside a minute is one report, not a storm.
 * Never personal data: the reason is the card's own text and the bid is
 * the storage prefix it was about.
 */

import { tr } from "./i18n.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { bidContext } from "./state/stores.js";

const _DEDUPE_MS = 60_000;
const _MAX_FIELD = 160;

const _recent = new Map();

function _clean(value, limit = _MAX_FIELD) {
  return String(value || "")
    .replace(/\S+@\S+/g, "<address>")
    .trim()
    .slice(0, limit);
}

/** The bid a failure was about: explicit, else the open bid, else the
 * manifest the page is on. "" when none can be read — never a guess. */
function _activeBid(explicit) {
  const direct = _clean(explicit);
  if (direct) return direct;
  try {
    const fromStore = selectBidPrefix();
    if (fromStore) return _clean(fromStore);
  } catch {
    /* the store is a nicety, never the blocker */
  }
  try {
    const path = decodeURIComponent(
      new URL(String(location.href)).searchParams.get("manifest") || "",
    ).split("?")[0];
    const root = path.search(/(?:^|\/)(?:luxon|luxon-bids)\//);
    if (root < 0) return "";
    const key = path.slice(root).replace(/^\/+/, "");
    const at = ["/_dryrun/", "/_manifests/"].map((m) => key.indexOf(m)).find((i) => i > 0);
    return at > 0 ? _clean(key.slice(0, at)) : "";
  } catch {
    return "";
  }
}

/**
 * Report one error card. Pass `now`/`fetchImpl`/`resolveAuth` in tests.
 * @param {{surface: string, reason: string, bid?: string, file?: string,
 *          http?: number, now?: number, fetchImpl?: Function,
 *          resolveAuth?: Function, gatewayUrl?: string}} report
 */
export async function reportViewerFailure(report = {}) {
  const surface = _clean(report.surface);
  const reason = _clean(report.reason, 300);
  if (!surface || !reason) return false;
  const now = Number(report.now ?? Date.now());
  const key = `${surface}|${reason}`;
  const last = _recent.get(key);
  if (last != null && now - last < _DEDUPE_MS) return false;
  _recent.set(key, now);
  try {
    const auth = await (report.resolveAuth || resolveGatewayAuth)();
    const base = String(report.gatewayUrl || auth?.gatewayUrl || "").replace(/\/+$/, "");
    const doFetch = report.fetchImpl || (typeof fetch !== "undefined" ? fetch : null);
    // Unsigned-in posts only 401 back: the feed reports configured viewers.
    if (!base || !doFetch || auth?.configured === false) return false;
    const body = { bid: _activeBid(report.bid), surface, reason };
    const file = _clean(report.file);
    if (file) body.file = file;
    const http = Number(report.http);
    if (Number.isFinite(http) && http > 0) body.http = http;
    const r = await doFetch(`${base}/v1/viewer-failures/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(auth?.authorization ? { Authorization: auth.authorization } : {}),
      },
      body: JSON.stringify(body),
      keepalive: true,
    });
    return Boolean(r && r.ok);
  } catch {
    return false;
  }
}

/**
 * The Platform Command line: *Failures today: N* with the last three
 * reasons. `vf` is the gateway `viewer_failures` block — absent or
 * unread says so, never a zero.
 * @param {object|null|undefined} vf
 * @returns {{today: number|null, line: string, title: string}}
 */
export function viewerFailuresGlance(vf) {
  const today = vf && typeof vf.today === "number" ? vf.today : null;
  const last = Array.isArray(vf?.last) ? vf.last : [];
  const reasons = last
    .map((row) => _clean(row?.reason, 120))
    .filter(Boolean)
    .slice(0, 3);
  const todayText = today == null ? "not read" : String(today);
  // Phase 40 1.1 — next-step cards are said beside the failures, never counted in them.
  const cards = vf && typeof vf.next_step_cards === "number" ? vf.next_step_cards : null;
  return {
    today,
    nextStepCards: cards,
    line: `Failures today: ${todayText}` + (cards == null ? "" : ` · next-step cards ${cards}`),
    title: reasons.join(" · "),
  };
}

/**
 * Paint *Failures today: N — reason · reason · reason* under the glance
 * strip on Platform Command. Kept here so the hub's entry chunk stays lean:
 * the hub lazy-imports this after the strip is up. `vf` is the gateway
 * `viewer_failures` block — absent or unread says so, never a zero.
 */
export function appendViewerFailuresLine(host, vf) {
  if (!host || typeof document === "undefined") return null;
  const today = vf && typeof vf.today === "number" ? vf.today : null;
  const lastReasons = Array.isArray(vf?.last)
    ? vf.last.map((row) => String(row?.reason || "").trim()).filter(Boolean).slice(0, 3)
    : [];
  const div = document.createElement("div");
  div.className = "vlink-why";
  div.dataset.glance = "viewer_failures";
  div.style.cssText =
    "margin:2px 0 4px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;" +
    (today ? "color:#e8a08c" : "color:var(--lux-text-muted,#9aa1ad)");
  if (lastReasons.length) div.title = lastReasons.join(" · ");
  const cards = vf && typeof vf.next_step_cards === "number" ? vf.next_step_cards : null;
  div.textContent =
    today == null
      ? tr("Failures today: not read")
      : tr("Failures today: {n}").replace("{n}", String(today)) +
        (cards == null ? "" : ` · ${tr("next-step cards {n}").replace("{n}", String(cards))}`) +
        (lastReasons.length ? ` — ${lastReasons.join(" · ")}` : "");
  host.appendChild(div);
  return div;
}

export function _resetViewerFailuresForTests() {
  _recent.clear();
}

if (typeof globalThis !== "undefined") {
  globalThis.__luxonBusErrorReporter = (item) => void reportViewerFailure(item);
}
