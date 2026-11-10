/**
 * The Constant Climb — faces, first moves, and heat-map cell states
 * (CONSTANT_CLIMB.md). The co-pilot works between clicks: it mints readings
 * and proposals, humans stay the gate. This module keeps the heat map honest
 * AND talkative: every dot names its first move; staged-but-unscored bids
 * paint ◌, never a silent "·".
 */
import { tr } from "./i18n.js";
import { attractionLine, fffNoteLine } from "./fff_gravity.js";

/** Sealed: what the climb is. */
export const CONSTANT_CLIMB_FACE =
  "The co-pilot climbs between your clicks — it probes staged evidence, re-reads gate readings, and seeds machine proposals on a cadence. It mints readings and proposals, never approvals, never spend. Humans validate, reject, or reopen.";

/** Sealed: what a climb note is (and is not). */
export const CLIMB_NOTE_READING_FACE =
  "A climb note is a reading — at, staged files, first blocker, what was seeded, and the ONE named human input that unblocks the bid. It never scores a gate, never approves, and staged ◌ means files exist unscored, never a guessed state.";

/** First move per SOS rung — the named evidence + the panel that lands it. */
export const SOS_FIRST_MOVES = Object.freeze({
  parts: "No part index yet — Request reprocess so part_index.csv mints after Approve.",
  pattern_family:
    "No typical layouts yet — land rcd_typical_layouts.csv (RCD panel) or Request reprocess on catalogue CAD.",
  compound_step:
    "No compound bind yet — bind families to STEP in the ONM panel (onm_manifest.json).",
  rcd_site_instances:
    "No site instances yet — land rcd_site_instances.csv (RCD panel) with family + repetition.",
  production:
    "No production data yet — production_schedule.csv or fabrication-ready maturity releases ⑤.",
});

/**
 * One cell face: mark + color token + spoken title.
 * `staged` (files landed, never scored) outranks mute unknown.
 * @param {object} bid command-payload bid row
 * @param {string} rungId
 */
export function heatCellFace(bid, rungId) {
  const row = bid?.sos?.rungs?.[rungId] || {};
  const state = String(row.state || "unknown").toLowerCase();
  if (state === "pass")
    return { mark: "●", state, title: String(row.notes || tr("Pass — reading from committed evidence")) };
  if (state === "warning" || state === "fail") {
    // Blank server notes never leave a silent mark — the first move speaks.
    const title = String(row.notes || "").trim() || tr(SOS_FIRST_MOVES[rungId] || "No reading yet");
    return { mark: state === "warning" ? "▲" : "■", state, title };
  }
  const scored = Object.values(bid?.sos?.rungs || {}).some(
    (r) => String(r?.state || "unknown") !== "unknown",
  );
  const stagedFiles = Number(bid?.staged?.files || 0);
  if (!scored && bid?.staged?.present) {
    // Compute-on-ingest: "scoring now" ONLY on the sweep that actually
    // asked (requested && accepted) — a debounced leftover status must
    // never over-claim (Grok inspection P1).
    const ac = bid?.climb?.auto_compute || {};
    const computing = ac.requested === true && String(ac.status || "") === "accepted";
    const publishedUnscored = Boolean(bid?.climb?.readiness_present);
    const title = computing
      ? tr("{n} file(s) staged — the co-pilot requested Publish through the human lane; readings land when compute finishes.")
      : publishedUnscored
        ? tr("{n} file(s) published but gates unscored — Request reprocess so extract CSVs gain rows (do not Publish again).")
        : tr("{n} file(s) staged, never scored — Publish this bid to score ①–⑤.");
    return {
      mark: "◌",
      state: "staged",
      title: title.replace("{n}", String(stagedFiles)),
    };
  }
  return {
    mark: "·",
    state: "unknown",
    title: String(row.notes || "") || tr(SOS_FIRST_MOVES[rungId] || "No reading yet"),
  };
}

/** Color token per cell state (staged = waiting amber, muted). */
export function heatCellColor(state) {
  if (state === "pass") return "var(--lux-go,#5ec06d)";
  if (state === "warning") return "var(--lux-gen,#d6a84b)";
  if (state === "fail") return "var(--lux-act,#e95c5c)";
  if (state === "staged") return "var(--lux-gen,#b99a55)";
  return "var(--lux-text-muted,#777f8c)";
}

/**
 * The bid cell's spoken climb line from the server climb note (if any).
 * @param {object} bid
 */
export function climbLineForBid(bid) {
  const note = bid?.climb;
  if (!note || typeof note !== "object") {
    return tr("No saved progress note yet — the service records one after each check.");
  }
  const at = String(note.at || "").replace("T", " ").slice(0, 16);
  const needs = String(note.needs || "").trim();
  const seeded = Number(note.seeded || 0);
  const bits = [];
  if (at) bits.push(tr("last progress check {at}").replace("{at}", at));
  if (seeded > 0) bits.push(tr("{n} proposal(s) seeded").replace("{n}", String(seeded)));
  if (
    note.auto_compute?.requested === true &&
    String(note.auto_compute?.status || "") === "accepted"
  ) {
    bits.push(tr("auto-compute running"));
  }
  if (needs) bits.push(tr("needs: {x}").replace("{x}", needs));
  const fffLine = fffNoteLine(note.fff);
  if (fffLine) bits.push(fffLine);
  const attr = attractionLine(note.attraction);
  if (attr) bits.push(attr);
  return bits.join(" · ") || tr("Saved progress note available.");
}

/** Legend under the heat map heading — every mark explained once. */
export function heatLegendLine() {
  return tr(
    "● pass · ▲ warning · ■ fail · ◌ staged (files landed, never scored) · dots name their first move on hover",
  );
}

/**
 * The one-line fence under the legend (field feedback 2026-08-27: the marks
 * read as AI verdicts). Same truth as the sealed CONSTANT_CLIMB_FACE, sized
 * for the board: readings, never approvals.
 */
export function heatReadingFace() {
  return tr(
    "These marks are machine readings of committed evidence — never approvals. You decide at the gates (Validate / Reject / Approve).",
  );
}

export default {
  CONSTANT_CLIMB_FACE,
  CLIMB_NOTE_READING_FACE,
  SOS_FIRST_MOVES,
  heatCellFace,
  heatCellColor,
  climbLineForBid,
  heatLegendLine,
};
