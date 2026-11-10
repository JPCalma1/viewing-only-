/**
 * Fleet read face — as of · fed by · pulses (MVP_LIFT ship 5).
 *
 * Shared by the Planning and Costing projectors so both stakeholder reads say
 * the same three honest things: WHEN the payload was generated, WHICH door fed
 * each bid (from the `referenced` block ship 4 put on every fleet row), and
 * that the face re-reads on the human pulse (bid switch · ingest · decision)
 * — never a walker.
 */

import { tr } from "./i18n.js";
import { subscribeBidContext } from "./state/bid_sync.js";

export const FLEET_PULSE_TOPICS = Object.freeze(["ingest:row_added", "decision:row_added"]);

/**
 * @param {string|null|undefined} generatedAt ISO timestamp from the payload
 * @returns {string} "" when absent — never an invented time
 */
export function asOfLabel(generatedAt) {
  const raw = String(generatedAt || "").trim();
  if (!raw) return "";
  const d = new Date(raw);
  const shown = Number.isNaN(d.getTime()) ? raw : d.toLocaleString();
  return tr("As of {t}").replace("{t}", shown);
}

/**
 * Short library name for a SharePoint library root URL.
 * `https://t.sharepoint.com/sites/Alpha/Shared Documents` → `Alpha / Shared Documents`.
 * @param {string} url
 */
export function libraryShortName(url) {
  const raw = String(url || "").trim();
  if (!raw) return "";
  try {
    const u = new URL(raw);
    const segs = u.pathname.split("/").filter(Boolean).map((s) => decodeURIComponent(s));
    if (segs.length >= 2 && ["sites", "teams", "personal"].includes(segs[0].toLowerCase())) {
      return segs.slice(1).join(" / ");
    }
    return segs.join(" / ") || u.host;
  } catch {
    return raw;
  }
}

/**
 * @param {object|null|undefined} referenced the fleet row's `referenced` block
 * @returns {string} always a sentence — unknown is said, never blank
 */
export function fedByLabel(referenced) {
  const r = referenced && typeof referenced === "object" ? referenced : null;
  const door = String(r?.door || "").trim().toLowerCase();
  const libs = Array.isArray(r?.libraries) ? r.libraries.map(libraryShortName).filter(Boolean) : [];
  const libText = libs.length ? libs.join(" · ") : "";
  if (door === "sharepoint") {
    return libText ? tr("SharePoint · {lib}").replace("{lib}", libText) : tr("SharePoint");
  }
  if (door === "local") return tr("local upload");
  if (door === "mixed") {
    return libText
      ? tr("SharePoint · {lib} + local").replace("{lib}", libText)
      : tr("SharePoint + local");
  }
  return tr("door unknown — no receipts");
}

/**
 * Basis tooltip for the fed-by cell — counts, never a percent.
 * @param {object|null|undefined} referenced
 */
export function fedByBasis(referenced) {
  const r = referenced && typeof referenced === "object" ? referenced : null;
  if (!r) return tr("No receipt manifest read for this bid.");
  const door = String(r.door || "").toLowerCase();
  if (door === "unknown") return String(r.note || tr("No receipt manifest read for this bid."));
  const parts = [];
  const sp = Number(r.sharepoint_files) || 0;
  const lo = Number(r.local_files) || 0;
  if (sp) parts.push(tr("{n} file(s) from SharePoint").replace("{n}", String(sp)));
  if (lo) parts.push(tr("{n} file(s) uploaded locally").replace("{n}", String(lo)));
  if (r.as_of) parts.push(tr("latest receipt {t}").replace("{t}", String(r.as_of)));
  return parts.join(" · ");
}

const TURN_WORDS = Object.freeze({
  returned: "Returned",
  processed: "Processed — not returned",
  pulled: "Pulled — not processed",
  no_pull: "No pull",
});

function _day(iso) {
  const raw = String(iso || "").trim();
  if (!raw) return "";
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? raw.slice(0, 10) : d.toLocaleDateString();
}

/**
 * Where the bid sits on the loop (C4) — one field word + the day. "" when the row carries no turn.
 * @param {object|null|undefined} turn the fleet row's `turn` block
 */
export function turnLabel(turn) {
  const t = turn && typeof turn === "object" ? turn : null;
  if (!t) return "";
  const word = tr(TURN_WORDS[String(t.verdict || "no_pull")] || TURN_WORDS.no_pull);
  const day = _day(t.last_turn_at);
  return day ? `${word} · ${day}` : word;
}

/** Tooltip: the three moments and the honest "not checked" for library revisions. */
export function turnBasis(turn) {
  const t = turn && typeof turn === "object" ? turn : null;
  if (!t) return "";
  return [
    `${tr("Pulled")} ${t.pulled_at || "—"}`,
    `${tr("Processed")} ${t.processed_at || "—"}`,
    `${tr("Returned")} ${t.returned_at || "—"}`,
    t.note ? tr(String(t.note)) : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Fleet line: which bids turned in the last N days, which wait. Counts, never a percent.
 * @param {Array<{ turn?: object }>} fleet
 * @param {{ days?: number, now?: Date }} [opts]
 */
export function turnsSummaryLine(fleet, opts = {}) {
  const rows = Array.isArray(fleet) ? fleet.filter((r) => r && typeof r.turn === "object" && r.turn) : [];
  if (!rows.length) return "";
  const days = Number.isFinite(opts.days) ? opts.days : 7;
  const now = opts.now instanceof Date ? opts.now : new Date();
  const since = new Date(now.getTime() - days * 86400000);
  let turned = 0;
  const by = { returned: 0, processed: 0, pulled: 0, no_pull: 0 };
  for (const r of rows) {
    const v = String(r.turn.verdict || "no_pull");
    by[v] = (by[v] || 0) + 1;
    const last = new Date(String(r.turn.last_turn_at || ""));
    if (!Number.isNaN(last.getTime()) && last >= since) turned += 1;
  }
  const parts = [tr("{n} turned in the last {d} days").replace("{n}", String(turned)).replace("{d}", String(days))];
  if (by.processed) parts.push(tr("{n} processed, waiting for Return").replace("{n}", String(by.processed)));
  if (by.pulled) parts.push(tr("{n} pulled, not processed").replace("{n}", String(by.pulled)));
  if (by.no_pull) parts.push(tr("{n} with no pull").replace("{n}", String(by.no_pull)));
  return parts.join(" · ");
}

/**
 * Re-read the fleet on the human pulse while the projector is on screen.
 * @param {{ refetch: () => (void|Promise<void>), isVisible?: () => boolean }} opts
 * @returns {() => void} unsubscribe
 */
export function attachFleetPulses({ refetch, isVisible } = {}) {
  if (typeof refetch !== "function") return () => {};
  return subscribeBidContext({
    isVisible: typeof isVisible === "function" ? isVisible : () => true,
    refresh: refetch,
    also: [...FLEET_PULSE_TOPICS],
  });
}

export default {
  FLEET_PULSE_TOPICS,
  asOfLabel,
  libraryShortName,
  fedByLabel,
  fedByBasis,
  turnLabel,
  turnBasis,
  turnsSummaryLine,
  attachFleetPulses,
};
