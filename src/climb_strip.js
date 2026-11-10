/**
 * Climb strip — one line of constant-climb presence for any panel
 * (HARNESS_SURFACE_MAP.md). The surface census found the climb visible on 6
 * surfaces and invisible on ~20; this strip is the reusable hand: it reads
 * the bid's climb note through the light lane (`GET /v1/climb/note`) and
 * paints the SAME honest line the heat map speaks — staged ◌, last climb,
 * seeds, and the ONE named need. Reads only; absent note is said, never
 * faked. EVENT_FACTORY: a climb that rewrote this bid's note (sweep, upload
 * hook, factory rule) is told on `bid:event` (`journeys: ["climb"]`) and the
 * strip re-reads it; a resync after a stream gap does too.
 */
import { tr } from "./i18n.js";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { startBidEventsLater } from "./bid_event_match.js";
import { climbLineForBid } from "./constant_climb.js";
import { proofTierWord, readClimbJson } from "./machine_presence.js";
import { ensureHarnessTypography } from "./harness_typography.js";

export const CALIBRATION_STAGED_UNTIL = 30;

function _ratio(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return n.toFixed(2);
}

/**
 * Bid calibration totals as a reading. Counts, never a percent, never a name.
 * Empty / missing totals → "" (omit, do not invent zeroes).
 * Unread (Spaces / gateway could not be read) is said, never omitted as empty.
 * @param {object|null|undefined} calibration
 */
export function climbCalibrationGlanceLine(calibration) {
  const c = calibration && typeof calibration === "object" ? calibration : null;
  if (!c) return "";
  if (c.unread) {
    return tr("Could not read calibration — sign in. This is not an empty bid.");
  }
  const n = Number(c.n_decided) || 0;
  if (n <= 0) {
    const openN = Number(c.open_n) || 0;
    if (openN <= 0) return "";
    const names = Array.isArray(c.interpreters)
      ? c.interpreters.filter((name) => typeof name === "string" && name)
      : [];
    const empty = tr("No decided rows yet — calibration begins when humans Validate or Reject.");
    return names.length ? `${openN} · ${names.join(" · ")} — ${empty}` : `${openN} — ${empty}`;
  }
  if (c.staged || n < CALIBRATION_STAGED_UNTIL) {
    return tr("calibration — ◌ unscored — {n} decided, {need} needed")
      .replace("{n}", String(n))
      .replace("{need}", String(CALIBRATION_STAGED_UNTIL));
  }
  return tr("calibration — {n} decided · {agreed} agreed · expected {expected} · observed {observed}")
    .replace("{n}", String(n))
    .replace("{agreed}", String(Number(c.n_agreed) || 0))
    .replace("{expected}", _ratio(c.expected))
    .replace("{observed}", _ratio(c.observed));
}

/**
 * The strip's one line from a climb note (or null) plus an optional
 * calibration.v1 totals glance from GET /v1/climb/note.
 * @param {object|null} note
 * @param {object|null} [calibration]
 */
export function climbStripLine(note, calibration) {
  const bits = [];
  if (!note || typeof note !== "object") {
    bits.push(tr("No saved progress note yet."));
  } else {
    const stagedFiles = Number(note.staged_files || 0);
    if (!note.readiness_present && stagedFiles > 0) {
      bits.push(
        tr("◌ {n} file(s) staged, never scored").replace("{n}", String(stagedFiles)),
      );
    }
    bits.push(climbLineForBid({ climb: note }));
  }
  const glance = climbCalibrationGlanceLine(calibration);
  if (glance) bits.push(glance);
  const tier = (note && note.tier) || (calibration && calibration.tier) || "";
  const word = proofTierWord(tier);
  const line = bits.join(" · ");
  if (!word) return line;
  return line ? `${line} · ${word}` : word;
}

/**
 * Mount the strip into a host element. Returns { refresh } — call it after
 * an ingest or when the bid prefix changes. Fail-soft: a fetch error or an
 * unconfigured gateway paints nothing (the panel owns connect messaging).
 *
 * @param {{ host: HTMLElement, getPrefix: () => string, fetchImpl?: typeof fetch, onNote?: (note: object|null, strip: HTMLElement) => void }} opts
 */
export function attachClimbStrip({ host, getPrefix, fetchImpl, readJson, onNote }) {
  ensureHarnessTypography(host?.ownerDocument || document);
  const strip = document.createElement("div");
  strip.className = "climb-strip";
  strip.dataset.climbStrip = "1";
  host.appendChild(strip);

  let seq = 0;
  async function refresh() {
    const prefix = String(getPrefix ? getPrefix() : "").trim();
    if (!prefix) {
      strip.textContent = "";
      return;
    }
    const mySeq = ++seq;
    try {
      const path = `/v1/climb/note?prefix=${encodeURIComponent(prefix)}`;
      const body = await readClimbJson(path, { fetchImpl, readJson });
      if (mySeq !== seq || body == null) return;
      strip.textContent = `${tr("Progress")}: ${climbStripLine(body.note, body.calibration)}`;
      if (typeof onNote === "function") {
        try {
          onNote(body.note || null, strip);
        } catch {
          /* face paint is best-effort — the strip never blocks */
        }
      }
    } catch {
      /* fail-soft — the strip never blocks or alarms the panel */
    }
  }
  const clean = (p) => String(p || "").trim().replace(/^\/+|\/+$/g, "");
  const unsub = eventBus.subscribe(TOPICS.BID_EVENT, (event) => {
    const told = event?.resync || (Array.isArray(event?.journeys) && event.journeys.includes("climb"));
    if (!told || !strip.isConnected) return;
    if (clean(event.prefix) === clean(getPrefix ? getPrefix() : "")) void refresh();
  });
  void startBidEventsLater();
  return { refresh, el: strip, dispose: () => unsub?.() };
}

export default { climbStripLine, climbCalibrationGlanceLine, attachClimbStrip };
