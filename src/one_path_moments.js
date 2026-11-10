/**
 * Phase 40 1.1 — the two live moments of One Path, counted before any treatment.
 *
 *   bid_contradiction — a path panel says "No bid is Open" while an independent read
 *     says a bid is: the URL review pin (`review=unapproved` · `prefix` · `run`), or the
 *     manifest the canvas holds (`?manifest=`) as the server answered it (`S.manifestData`).
 *     The read never asks `openSnapshot` / `bidIsOpened` — those are what it checks.
 *   layout_overlap — a path panel opens over the left pane, the co-pilot or the header.
 *
 * One event per episode: a moment is counted when it appears and again only after it
 * cleared. Counts ride the aggregate friction ledger with panel, layout and width; the
 * gateway adds the actor class (tester · agent · person) from the account or session.
 */
import { fetchWithDeadline } from "./fetch_deadline.js";
import { screenLayout } from "./friction_evidence.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { ONE_PATH_STATE_MOMENTS } from "./one_path_doctrine.js";
import { S } from "./viewer_main_state.js";

const [CONTRADICTION, OVERLAP] = ONE_PATH_STATE_MOMENTS;
/** Path surfaces that can say "No bid is Open", by the attribute their no-open paint carries. */
const NO_OPEN = [
  ["[data-bid-passport-no-open]", "bid_passport"],
  ["[data-catch-desk-cold]", "catch_desk"],
];
const PANELS = '#luxon_legacy_panels > [id$="_panel"].visible:not(.spine-rehosted)';
const SIDES = [
  [".spine-nav-host", "left_pane"],
  [".spine-copilot", "copilot"],
  ["[data-shell-region=header]", "header"],
];
const SCAN_MS = 250;
const FLUSH_MS = 1000;

let _armed = false;
let _live = new Set();
let _pending = [];
let _scanTimer = 0;
let _flushTimer = 0;

/** The viewport band a moment is counted at — the widths the walks hold. */
export function widthBand(width) {
  const w = Number(width) || 0;
  if (w >= 1440) return "1440";
  if (w >= 1280) return "1280";
  if (w >= 1024) return "1024";
  if (w >= 768) return "768";
  return "390";
}

/**
 * Is a bid open, read without the state under test? `"review_pin"` · `"canvas_manifest"` · `""`.
 * @param {string} href
 * @param {{ rawManifest?: string, manifestData?: unknown }} [state]
 */
export function independentOpenRead(href, state = S) {
  try {
    const url = new URL(href);
    const segs = String(url.searchParams.get("prefix") || "").split("/").filter(Boolean);
    if (url.searchParams.get("review") === "unapproved" && segs.length >= 3 && url.searchParams.get("run")) {
      return "review_pin";
    }
    const manifest = String(url.searchParams.get("manifest") || state?.rawManifest || "").trim();
    if (manifest && state?.manifestData) return "canvas_manifest";
  } catch {
    /* an unreadable URL is not a second opinion */
  }
  return "";
}

function _visible(el) {
  if (!el?.isConnected) return false;
  const r = el.getBoundingClientRect();
  if (r.width * r.height === 0) return false;
  const cs = getComputedStyle(el);
  return cs.display !== "none" && cs.visibility !== "hidden";
}

function _overlaps(a, b) {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return w > 1 && h > 1;
}

/**
 * The moments on screen now, as `signal|panel` keys.
 * @param {Document} doc
 * @param {{ href?: string, state?: object, visible?: (el: Element) => boolean }} [opts]
 */
export function readMoments(doc, opts = {}) {
  const visible = opts.visible || _visible;
  const keys = new Set();
  const open = independentOpenRead(opts.href || doc.defaultView?.location?.href || "", opts.state || S);
  if (open) {
    for (const [sel, panel] of NO_OPEN) {
      if (Array.from(doc.querySelectorAll(sel)).some(visible)) keys.add(`${CONTRADICTION}|${panel}`);
    }
  }
  const sides = SIDES.map(([sel]) => doc.querySelector(sel)).filter((el) => el && visible(el));
  for (const p of Array.from(doc.querySelectorAll(PANELS))) {
    if (!visible(p)) continue;
    const r = p.getBoundingClientRect();
    if (sides.some((s) => !s.contains(p) && !p.contains(s) && _overlaps(r, s.getBoundingClientRect()))) {
      keys.add(`${OVERLAP}|${p.id}`);
    }
  }
  return keys;
}

/** Diff the moments on screen against the live episode set; new ones are counted once. */
export function noteMoments(keys, width) {
  const added = [];
  for (const key of keys) {
    if (_live.has(key)) continue;
    const [signal, panel] = key.split("|");
    const entry = { signal, panel, count: 1, width: widthBand(width) };
    const layout = screenLayout();
    if (layout) entry.layout = layout;
    added.push(entry);
  }
  _live = new Set(keys);
  _pending.push(...added);
  return added;
}

export async function flushOnePathMoments(opts = {}) {
  if (!_pending.length) return false;
  const counts = _pending.splice(0, 40);
  try {
    const auth = await (opts.resolveAuth || resolveGatewayAuth)();
    if (!auth?.configured || !auth.gatewayUrl) return false;
    const doFetch = opts.fetchImpl || fetchWithDeadline;
    const session = typeof navigator !== "undefined" && navigator.webdriver ? "automated" : "";
    await doFetch(`${String(auth.gatewayUrl).replace(/\/+$/, "")}/v1/friction/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(auth.authorization ? { Authorization: auth.authorization } : {}),
      },
      body: JSON.stringify({ counts, session }),
      keepalive: Boolean(opts.keepalive),
    });
    return true;
  } catch {
    return false;
  }
}

function _scan() {
  _scanTimer = 0;
  try {
    if (!noteMoments(readMoments(document), window.innerWidth).length) return;
    clearTimeout(_flushTimer);
    _flushTimer = window.setTimeout(() => void flushOnePathMoments(), FLUSH_MS);
  } catch {
    /* a reading never disturbs the screen it reads */
  }
}

function _schedule() {
  if (!_scanTimer) _scanTimer = window.setTimeout(_scan, SCAN_MS);
}

export function armOnePathMoments() {
  if (_armed || typeof window === "undefined" || typeof MutationObserver === "undefined") return false;
  _armed = true;
  new MutationObserver(_schedule).observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "style", "hidden", "data-open"],
  });
  window.addEventListener("resize", _schedule);
  window.addEventListener("popstate", _schedule);
  window.addEventListener("pagehide", () => void flushOnePathMoments({ keepalive: true }));
  _schedule();
  return true;
}

export function _resetOnePathMomentsForTests() {
  _live = new Set();
  _pending = [];
}
