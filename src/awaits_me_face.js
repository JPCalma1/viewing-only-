/**
 * What awaits me — one line on Platform Command under the passport
 * (FABLE_3_0 Phase 3 · D4). Reads GET /v1/runtime/awaits-me?prefix= — the
 * human actions this bid waits on, split by what YOUR roles can act on — and
 * paints counts with a door each. Never a scorecard; nothing is ranked; the
 * last reading is kept so Chat's "what awaits me" recites it, zero tokens.
 */

import { onLocaleChange, tr } from "./i18n.js";
import { commandFacePrefix } from "./command_face_prefix.js";
import { ownerPrefix } from "./bid_prefix.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { pathwayButton } from "./pathway_button.js";
import { bidContext } from "./state/stores.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { dropIfGuardMoved, gatewayJson, guardFetchOpts } from "./gateway/client.js";
import { normalizeAwaitsItem, normalizeAwaitsPayload } from "./gateway_viewer_payload.js";

export const AWAITS_ATTR = "data-awaits-me";
export const AWAITS_ASKS = Object.freeze([
  "what awaits me",
  "what's waiting on me",
  "what do i owe",
  "anong hinihintay sa akin",
  "ano ang inaantay ko",
]);

/**
 * The last reading each host painted, with the bid it was read for. Platform Command and the
 * three-pane right pane each paint one; Chat recites the newest one for the bid open now, so
 * clearing one host never blanks the other and another bid's line is never recited (P3).
 */
const _byHost = new Map();

function _openPrefix() {
  try {
    return selectBidPrefix() || "";
  } catch {
    return "";
  }
}

function _current() {
  const pfx = _openPrefix();
  let hit = null;
  for (const reading of _byHost.values()) if (reading.prefix === pfx) hit = reading;
  return hit;
}

export function lastAwaits() {
  const c = _current();
  return c ? { line: c.line, mine: c.mine, others: c.others } : null;
}
export function clearAwaits() {
  _byHost.clear();
}
/** Chat recital — "" when nothing was read yet. */
export function awaitsRecital(tr_ = (s) => s) {
  const c = _current();
  return c && c.line ? `${tr_("Awaits:")} ${c.line}` : "";
}
export const AWAITS_NOT_READ_YET = "Nothing read yet — open Platform Command; it says what this bid waits on you for.";

/** Does this ask want the awaits line? EN + Tagalog, conservative. */
export function matchAwaitsAsk(text) {
  const t = String(text || "").trim().toLowerCase().replace(/['’]/g, "").replace(/\s+/g, " ");
  if (!t) return false;
  if (/\bwhat(?:s| is)? (?:awaits?|waiting (?:on|for)) me\b/.test(t)) return true;
  if (/\bwhat do i owe\b/.test(t) || /\bawaits me\b/.test(t)) return true;
  if (/\bano(?:ng)? (?:ang )?(?:hinihintay|inaantay)\b/.test(t)) return true;
  return false;
}

async function _gatewayJson(path, getOpenBid = "") {
  const asked = typeof getOpenBid === "function" ? getOpenBid() : getOpenBid;
  const body = await gatewayJson(path, {}, guardFetchOpts(getOpenBid, "awaits_me"));
  return dropIfGuardMoved(asked, getOpenBid, body);
}

/**
 * @param {string} prefix
 * @param {{ gatewayJson?: Function }} [opts]
 * @returns {Promise<{ line: string, mine: any[], others: any[] }|null>}
 */
async function _readAwaits(pfx, opts) {
  const gw = typeof opts.gatewayJson === "function"
    ? opts.gatewayJson
    : (path) => _gatewayJson(path, opts.getOpenBid || "");
  try {
    const body = normalizeAwaitsPayload(await gw(`/v1/runtime/awaits-me?prefix=${encodeURIComponent(ownerPrefix(pfx))}`));
    if (!body || !String(body.line || "").trim()) return null;
    return { line: body.line, key_prefix: body.key_prefix, mine: body.mine, others: body.others };
  } catch {
    return null;
  }
}

export async function fetchAwaits(prefix, opts = {}) {
  const pfx = String(prefix || "").trim();
  if (!pfx) return null;
  // A test double stays uncached. The right pane's own read is one per bid.
  // Dynamic import keeps this share out of the startup script.
  if (typeof opts.gatewayJson === "function") return _readAwaits(pfx, opts);
  const { shareRightPaneRead } = await import("./right_pane_read_share.js");
  return shareRightPaneRead(`awaits:${pfx}`, () => _readAwaits(pfx, opts));
}

/**
 * Paint the line + one door per item you can act on. Cleared when nothing was read.
 * `opts.prefix` is the bid the reading was asked for (default: the bid open now).
 */
export function paintAwaits(host, awaits, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  let el = host.querySelector(`[${AWAITS_ATTR}]`);
  _byHost.delete(host);
  if (!awaits) {
    el?.remove();
    return null;
  }
  // Delete then set: the newest paint is last, so it is the one recited.
  _byHost.set(host, { ...awaits, prefix: opts.prefix == null ? _openPrefix() : String(opts.prefix) });
  if (!el) {
    el = doc.createElement("div");
    el.setAttribute(AWAITS_ATTR, "1");
    el.style.cssText = "margin-top:var(--lux-sp-2, 8px);font-size:var(--lux-fs-sm, 0.875rem);color:var(--lux-text-2, #b9c1cc);display:flex;flex-wrap:wrap;gap:var(--lux-sp-2, 8px);align-items:center";
    host.appendChild(el);
  }
  el.replaceChildren();
  const text = doc.createElement("span");
  text.dataset.awaitsLine = "1";
  text.textContent = awaits.line;
  text.title = tr("Counted from the bid's own ledgers — proposals without a decision · open decisions · packs awaiting approval · approved packs not yet returned. Not a score.");
  el.appendChild(text);
  const seen = new Set();
  for (const raw of awaits.mine) {
    const it = normalizeAwaitsItem(raw);
    if (!it.door || seen.has(it.door)) continue;
    seen.add(it.door);
    const label = it.door === "ea" ? tr("Open Bid Review →") : it.door === "decision_space" ? tr("Open Decision Space →") : it.door === "withdraw" ? tr("Open Withdraw →") : it.door === "platform_command" ? tr("Open Platform Command →") : "";
    if (label) el.appendChild(pathwayButton(label, { id: it.door }, { document: doc }));
  }
  return el;
}

/**
 * Mount under the presence host; re-reads on the human pulse while visible.
 * @param {HTMLElement} host
 * @param {{ isVisible?: () => boolean, gatewayJson?: Function }} [opts]
 */
export function attachAwaitsMe(host, opts = {}) {
  if (!host) return { note: () => {}, clear: () => {}, dispose: () => {} };
  let active = false;
  // Only the newest read paints: an older answer (or its timeout) never overwrites a newer one.
  let gen = 0;
  const resolvePfx = () => commandFacePrefix(
    _openPrefix(),
    typeof opts.getPrefix === "function" ? opts.getPrefix() : "",
  );
  const refresh = async () => {
    if (!active) return;
    const mine = ++gen;
    const asked = resolvePfx();
    const a = await fetchAwaits(asked, { gatewayJson: opts.gatewayJson, getOpenBid: () => resolvePfx() });
    if (mine !== gen || !active || host.isConnected === false) return;
    // A late answer for the bid the person left must not paint onto the bid they switched to.
    if (resolvePfx() !== asked) return;
    paintAwaits(host, a, { prefix: asked });
  };
  const off = subscribeBidContext({
    isVisible: typeof opts.isVisible === "function" ? opts.isVisible : () => active,
    refresh: () => void refresh(),
    also: ["decision:row_added", "ingest:row_added"],
  });
  // FIL/EN repaint: re-render the last fetched reading (door labels are
  // translated) instead of letting the pane sit on an un-fetched empty state.
  const offLocale = onLocaleChange(() => {
    if (!active || host.isConnected === false) return;
    const reading = _byHost.get(host);
    if (reading) paintAwaits(host, reading, { prefix: reading.prefix });
  });
  return {
    note() {
      active = true;
      void refresh();
    },
    clear() {
      active = false;
      gen += 1;
      paintAwaits(host, null);
    },
    dispose() {
      active = false;
      try {
        off?.();
      } catch {
        /* best-effort */
      }
      try {
        offLocale();
      } catch {
        /* best-effort */
      }
    },
  };
}

export default { AWAITS_ASKS, AWAITS_ATTR, AWAITS_NOT_READ_YET, attachAwaitsMe, awaitsRecital, clearAwaits, fetchAwaits, lastAwaits, matchAwaitsAsk, paintAwaits };
