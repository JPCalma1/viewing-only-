/**
 * Feed gate echo at pull (FEED_GATE.md §5 ship 3).
 *
 * Process is where the gate bites; the pull is where the person is. So the
 * pull runs the same contract on the bytes it just fetched and says, on the
 * row and on one notification, what Process will refuse and why — before the
 * person clicks Upload & Process and waits.
 *
 *   pool → gatePulledItems(items)      attaches item.feedGate, publishes feed_gate:pulled
 *   bid upload → ingest:row_added      the echo paints the chip on that row
 *
 * Aggregate friction only (`gate:{verdict}`); no name leaves the browser.
 */

import { tr } from "./i18n.js";
import { gateChipLabel, gateFile } from "./ingest_contract.js";
import { noteFriction } from "./friction_evidence.js";

export const FEED_GATE_EVENT = "feed_gate:pulled";
export const FEED_GATE_CHIP_ATTR = "data-feed-gate";

/** name → verdict for rows that have not been painted yet. */
const _pending = new Map();
let _mounted = false;

/**
 * Gate every pulled item on its bytes. Attaches `item.feedGate`, publishes the
 * verdicts for the row painter, and notifies once when something will be refused.
 * @param {object[]} items pulled items ({ id, name, contentBytes|contentText })
 * @param {{ notify?: Function, eventBus?: { publish: Function } }} [hooks]
 * @returns {object[]} the same items (mutated with feedGate)
 */
export function gatePulledItems(items, hooks = {}) {
  const list = Array.isArray(items) ? items : [];
  const verdicts = [];
  for (const it of list) {
    if (!it || typeof it !== "object" || it.serverTransferred) continue;
    const head = it.contentBytes || it.contentText || null;
    const v = gateFile(String(it.name || ""), { head, size: head == null ? undefined : head.length ?? head.byteLength });
    it.feedGate = v;
    verdicts.push({ name: String(it.name || ""), verdict: v.verdict, reason: v.reason, units: v.facets?.units || "" });
    _pending.set(String(it.name || ""), v);
  }
  const refused = verdicts.filter((v) => v.verdict === "quarantine");
  if (refused.length) {
    const first = refused[0];
    const line = `${tr("Process will refuse {n} of {t} pulled files at the feed gate")
      .replace("{n}", String(refused.length))
      .replace("{t}", String(verdicts.length))}: ${first.name} — ${first.reason}${refused.length > 1 ? " …" : ""}`;
    try {
      hooks.notify?.("warning", line, { source: "feed_gate" });
    } catch {
      /* toast is advisory */
    }
    try {
      noteFriction("gate:quarantine", "bid_upload");
    } catch {
      /* best-effort */
    }
  }
  const bus = hooks.eventBus || (typeof window !== "undefined" ? window.eventBus : null);
  try {
    bus?.publish?.(FEED_GATE_EVENT, { verdicts });
  } catch {
    /* bus is best-effort */
  }
  return list;
}

/**
 * Paint the chip on the row whose name matches (idempotent per row).
 * @param {HTMLElement|null} row `.bid-file-row`
 * @param {{ verdict: string, reason: string }} v
 */
export function paintFeedGateChip(row, v) {
  if (!row || !v) return null;
  const label = gateChipLabel(v);
  if (!label) return null;
  let chip = row.querySelector(`[${FEED_GATE_CHIP_ATTR}]`);
  const doc = row.ownerDocument || document;
  if (!chip) {
    chip = doc.createElement("span");
    chip.setAttribute(FEED_GATE_CHIP_ATTR, v.verdict);
    chip.className = "feed-gate-mark";
    (row.querySelector(".bid-row-meta") || row).appendChild(chip);
  }
  chip.setAttribute(FEED_GATE_CHIP_ATTR, v.verdict);
  chip.textContent = tr(label);
  chip.title = v.reason || "";
  row.dataset.feedGate = v.verdict;
  return chip;
}

function _rowFor(panel, name) {
  const rows = (panel || document).querySelectorAll(".bid-file-row");
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const n = rows[i].querySelector(".bid-row-name")?.textContent || "";
    if (n === name || n.endsWith(`/${name}`) || name.endsWith(`/${n}`)) return rows[i];
  }
  return null;
}

/**
 * Subscribe once: rows added after a pull get their chip.
 * @param {{ panel?: HTMLElement|null, eventBus?: { subscribe: Function } }} [opts]
 */
export function mountFeedGateEcho(opts = {}) {
  if (_mounted) return () => {};
  const bus = opts.eventBus || (typeof window !== "undefined" ? window.eventBus : null);
  if (!bus?.subscribe) return () => {};
  _mounted = true;
  const off = bus.subscribe("ingest:row_added", (payload) => {
    const name = String(payload?.filename || "");
    const v = _pending.get(name);
    if (!v) return;
    const row = _rowFor(opts.panel || document.getElementById("bid_panel"), name);
    if (row) {
      paintFeedGateChip(row, v);
      _pending.delete(name);
    }
  });
  return () => {
    _mounted = false;
    try {
      off?.();
    } catch {
      /* ignore */
    }
  };
}

export function _resetFeedGateEchoForTests() {
  _pending.clear();
  _mounted = false;
}

export default { FEED_GATE_EVENT, gatePulledItems, mountFeedGateEcho, paintFeedGateChip };
