/**
 * Correction speed on Bid Review (FABLE_3_0 Phase 3 · D3).
 *
 * People already correct RCD¹ proposals fast; the machine may propose more
 * only where correcting stays cheap. This leaf adds the three cheapest moves
 * to the proposal cards without growing ea_panel.js:
 *
 *   - keyboard flow      j / k move between cards · x ticks a card · a jumps
 *                        to the reason box · Enter approves the ticked cards
 *   - same as above      the reason box remembers the last reason used
 *   - bulk approve       one reason, N cards, N audited decisions — the same
 *                        POST /v1/proposals/decision per card the buttons use
 *
 * The bar says what it did as counts and elapsed seconds ("3 approved · 8 s"),
 * never a score. Never auto-approves: nothing moves without the person's
 * Enter or click. Server stays the authority (ACL, audit, idempotency).
 */

import { noteFriction } from "./friction_evidence.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { applyEaStatusLuxonPill, eaStatusPillSelector } from "./ea_luxon_pill.js";
import { tr } from "./i18n.js";

export const CORRECTION_BAR_ATTR = "data-ea-correction-bar";
export const CARD_TICK_ATTR = "data-ea-tick";
export const KEYS = Object.freeze({ next: "j", prev: "k", tick: "x", reason: "a" });

let _lastReason = "";

/** The last reason typed — "same as above" for the next batch. */
export function lastReason() {
  return _lastReason;
}

export function _resetCorrectionSpeedForTests() {
  _lastReason = "";
}

/** Proposal fields a card carries (ea_panel stamps `dataset.proposal`). */
export function proposalFromCard(card) {
  try {
    const raw = card?.dataset?.proposal;
    const p = raw ? JSON.parse(raw) : null;
    return p && typeof p === "object" ? p : null;
  } catch {
    return null;
  }
}

async function _postDecision(payload) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) throw new Error("Gateway not configured.");
  const r = await fetchWithDeadline(auth.gatewayUrl.replace(/\/+$/, "") + "/v1/proposals/decision", {
    method: "POST",
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r;
}

/**
 * Approve every ticked card with one reason. Sequential (the gateway audits each).
 * @returns {Promise<{ ok: number, failed: number, elapsed_s: number }>}
 */
export async function bulkApprove(cards, { keyPrefix, reason, postDecision = _postDecision, now = () => Date.now() } = {}) {
  const t0 = now();
  let ok = 0;
  let failed = 0;
  for (const card of cards) {
    const p = proposalFromCard(card);
    if (!p) {
      failed += 1;
      continue;
    }
    try {
      await postDecision({
        key_prefix: String(keyPrefix || ""),
        rule_id: String(p.rule_id || ""),
        target_csv: String(p.target_csv || ""),
        target_column: String(p.target_column || ""),
        target_row_key: String(p.target_row_key || ""),
        decision: "accept",
        notes: String(reason || ""),
      });
      ok += 1;
      card.className = "ea-proposal ea-proposal-accept";
      const badge = card.querySelector(eaStatusPillSelector());
      if (badge) applyEaStatusLuxonPill(badge, "accept", "accept");
      const tick = card.querySelector(`[${CARD_TICK_ATTR}]`);
      if (tick) tick.checked = false;
    } catch {
      failed += 1;
    }
  }
  const elapsed_s = Math.max(0, Math.round((now() - t0) / 1000));
  if (ok) {
    _lastReason = String(reason || "");
    noteFriction(`correction:bulk_accept:${ok}`, "ea");
  }
  return { ok, failed, elapsed_s };
}

/** The bar's result line — counts and seconds, never a score. */
export function resultLine({ ok, failed, elapsed_s }) {
  const parts = [tr("{n} approved").replace("{n}", String(ok))];
  if (failed) parts.push(tr("{n} failed — retry").replace("{n}", String(failed)));
  parts.push(tr("{s} s").replace("{s}", String(elapsed_s)));
  return parts.join(" · ");
}

function _cards(host) {
  return Array.from(host.querySelectorAll(".ea-proposal"));
}

function _ensureTick(card, doc, onChange) {
  if (card.querySelector(`[${CARD_TICK_ATTR}]`)) return;
  const header = card.querySelector(".ea-proposal-header") || card;
  const tick = doc.createElement("input");
  tick.type = "checkbox";
  tick.setAttribute(CARD_TICK_ATTR, "1");
  tick.title = tr("Tick to approve with the others (x on the keyboard)");
  tick.setAttribute("aria-label", tr("Tick to approve with the others"));
  tick.style.cssText = "margin-right:6px;flex:0 0 auto";
  tick.addEventListener("click", (ev) => ev.stopPropagation());
  tick.addEventListener("change", onChange);
  header.insertBefore(tick, header.firstChild);
}

/**
 * Mount the bar into the console action bar and the ticks onto every card
 * (present now or rendered later). Idempotent per host.
 * @param {HTMLElement} actionBar the `.ea-console-action-bar`
 * @param {{ host: HTMLElement, getKeyPrefix?: () => string, document?: Document, postDecision?: Function }} opts
 */
export function mountCorrectionSpeed(actionBar, opts = {}) {
  const host = opts.host;
  if (!actionBar || !host || actionBar.querySelector(`[${CORRECTION_BAR_ATTR}]`)) return null;
  const doc = opts.document || actionBar.ownerDocument || document;
  const bar = doc.createElement("div");
  bar.setAttribute(CORRECTION_BAR_ATTR, "1");
  bar.style.cssText = "display:flex;align-items:center;gap:6px;margin-left:auto;font-size:var(--lux-fs-xs, 0.8rem)";
  const count = doc.createElement("span");
  count.dataset.eaTickCount = "1";
  const reason = doc.createElement("input");
  reason.type = "text";
  reason.dataset.eaReason = "1";
  reason.placeholder = tr("Reason (kept for the next batch)");
  reason.style.cssText = "width:180px;font-size:var(--lux-fs-xs, 0.8rem);padding:2px 6px;background:#0f1116;color:#e8eaed;border:1px solid #333b48;border-radius:4px";
  reason.value = _lastReason;
  const same = doc.createElement("button");
  same.type = "button";
  same.className = "luxon-pathway-btn";
  same.dataset.eaSameAsAbove = "1";
  same.textContent = tr("Same as above");
  same.title = tr("Reuse the last reason");
  const go = doc.createElement("button");
  go.type = "button";
  go.className = "luxon-pathway-btn";
  go.dataset.eaBulkApprove = "1";
  go.textContent = tr("Approve {n} →").replace("{n}", "0");
  go.setAttribute("aria-label", tr("Approve the ticked proposals with this reason"));
  const result = doc.createElement("span");
  result.dataset.eaBulkResult = "1";
  result.style.color = "#9aa1ad";
  bar.append(count, reason, same, go, result);
  actionBar.appendChild(bar);

  const ticked = () => _cards(host).filter((c) => c.querySelector(`[${CARD_TICK_ATTR}]`)?.checked);
  const setText = (node, text) => {
    if (node.textContent !== text) node.textContent = text; // write only on change — the observer below must never loop
  };
  const refresh = () => {
    const n = ticked().length;
    setText(count, tr("{n} ticked").replace("{n}", String(n)));
    setText(go, tr("Approve {n} →").replace("{n}", String(n)));
    go.disabled = n === 0;
    same.disabled = !_lastReason || reason.value === _lastReason;
    same.title = _lastReason ? `${tr("Reuse the last reason")}: ${_lastReason}` : tr("No reason used yet");
  };
  const decorate = () => {
    for (const card of _cards(host)) _ensureTick(card, doc, refresh);
    refresh();
  };
  decorate();
  try {
    // React only to cards arriving (a re-render), never to the bar's own writes.
    const isCard = (n) => n && n.nodeType === 1 && (n.matches?.(".ea-proposal") || n.querySelector?.(".ea-proposal"));
    const mo = new MutationObserver((records) => {
      if (records.some((r) => Array.from(r.addedNodes).some(isCard))) decorate();
    });
    mo.observe(host, { childList: true, subtree: true });
  } catch {
    /* no observer — ticks still added on mount */
  }

  same.addEventListener("click", () => {
    reason.value = _lastReason;
    refresh();
    reason.focus();
  });
  reason.addEventListener("input", refresh);

  async function approve() {
    const cards = ticked();
    if (!cards.length) return;
    go.disabled = true;
    result.textContent = tr("Approving {n}…").replace("{n}", String(cards.length));
    const keyPrefix = typeof opts.getKeyPrefix === "function" ? opts.getKeyPrefix() : "";
    const r = await bulkApprove(cards, { keyPrefix, reason: reason.value, postDecision: opts.postDecision });
    result.textContent = resultLine(r);
    refresh();
  }
  go.addEventListener("click", () => void approve());
  reason.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      void approve();
    }
  });

  // Keyboard flow on the cards: j/k move · x ticks · a reason.
  host.addEventListener("keydown", (ev) => {
    const target = ev.target;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    const headers = _cards(host).map((c) => c.querySelector(".ea-proposal-header")).filter(Boolean);
    const idx = headers.findIndex((h) => h === doc.activeElement || h.contains(doc.activeElement));
    if (ev.key === KEYS.next || ev.key === KEYS.prev) {
      if (!headers.length) return;
      const next = ev.key === KEYS.next ? Math.min(headers.length - 1, idx + 1) : Math.max(0, idx - 1);
      headers[next].focus();
      ev.preventDefault();
    } else if (ev.key === KEYS.tick && idx >= 0) {
      const tick = headers[idx].querySelector(`[${CARD_TICK_ATTR}]`);
      if (tick) {
        tick.checked = !tick.checked;
        refresh();
      }
      ev.preventDefault();
    } else if (ev.key === KEYS.reason) {
      reason.focus();
      ev.preventDefault();
    }
  });
  return bar;
}

export default { CARD_TICK_ATTR, CORRECTION_BAR_ATTR, KEYS, bulkApprove, lastReason, mountCorrectionSpeed, proposalFromCard, resultLine };
