/**
 * Bids by stage on Platform Command (JOURNEY_SPINE S3): the project's recent bids counted by their
 * journey record's stage, the three oldest waits (a click switches to the bid and opens its door) and
 * the blocked bids grouped by their stored failure. Read from GET /v1/runtime/journeys when the board
 * refreshes; no timer of its own. A 404 says why there is nothing to count; a 403 shows nothing.
 */

import { gatewayFetch } from "./gateway/client.js";
import { tr } from "./i18n.js";
import { openJourney, roleSay, stageSay, waitedLabel } from "./journey_record_read.js";
import { paintJourneyFixButtons } from "./journey_fix_buttons.js";
import { settleRow } from "./journey_settle.js";
import { FILTER_STAGES, stageJourneys, stagePill } from "./journeys_stage_filter.js";
import { heldByLine } from "./decision_space_held_by.js";

export const JOURNEYS_ATTR = "data-journeys";
const ORDER = ["not_started", "processing", "stalled", "deciding", "packing", "approving", "returning", "blocked", "returned", "unread"];
/** Phase 28 R3: stage → its fast-lane title (the same two lanes My work leads with). */
const READY_LANES = Object.freeze([
  ["returning", "Ready to Return"],
  ["approving", "Ready to Approve"],
]);

async function gatewayCall(path) {
  const r = await gatewayFetch(path, { mode: "cors", cache: "no-store" }, {
    panel: "journeys",
  });
  if (!r || !r.status) return { status: 0, body: null };
  let body = null;
  try {
    body = await r.json();
  } catch {
    body = null;
  }
  return { status: r.status, body };
}

/** Paint the counts (or the line that says why there are none); nothing for 403 or no answer. */
export function paintJourneys(host, reading, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  host.querySelector(`[${JOURNEYS_ATTR}]`)?.remove();
  const status = Number(reading?.status);
  if (!status || status === 401 || status === 403) return null;
  const box = doc.createElement("section");
  box.setAttribute(JOURNEYS_ATTR, "1");
  box.style.cssText = "margin:8px 0;font-size:var(--lux-fs-sm, 0.875rem);line-height:1.4";
  const head = doc.createElement("strong");
  head.textContent = tr("Bids by stage");
  box.appendChild(head);
  const say = (text, data = "") => {
    const p = doc.createElement("p");
    p.style.cssText = "margin:4px 0";
    if (data) p.dataset.journeysLine = data;
    p.textContent = text;
    box.appendChild(p);
    return p;
  };
  if (status === 404) {
    say(tr("Bids by stage read the flat bid layout; this gateway has none configured."), "off");
  } else if (status !== 200) {
    say(tr("Bids by stage could not be read just now ({status}).").replace("{status}", String(status)), "failed");
  } else {
    const body = reading.body || {};
    const counts = body.by_stage && typeof body.by_stage === "object" ? body.by_stage : {};
    const stages = ORDER.filter((s) => Number(counts[s]) > 0);
    // Phase 28 R3: the fast lane leads — each Ready bid one click to its door, owner and age named.
    if (!opts.stage) {
      for (const [stage, title] of READY_LANES) {
        const rows = stageJourneys(body.journeys, stage);
        if (!rows.length) continue;
        const lane = doc.createElement("div");
        lane.dataset.journeysReady = stage;
        const laneHead = doc.createElement("span");
        laneHead.dataset.journeysReadyHead = "";
        laneHead.textContent = `${tr(title)} (${rows.length})`;
        lane.appendChild(laneHead);
        for (const j of rows) {
          const btn = doc.createElement("button");
          btn.type = "button";
          btn.className = "versions-load-btn";
          btn.dataset.journeysReadyBid = `${j.prefix}|${j.stage}`;
          const name = String(j.prefix || "").split("/").slice(2).join("/");
          btn.textContent = [name, roleSay(String(j.owner || ""), j.governance), waitedLabel(j.stage_since)]
            .filter(Boolean).join(" · ") + " →";
          btn.addEventListener("click", () => openJourney(j, opts.bus));
          lane.appendChild(btn);
        }
        box.appendChild(lane);
      }
    }
    const countLine = say(stages.length ? "" : tr("No recent bids to count."), "counts");
    const select = opts.onStageChange || ((stage) => paintJourneys(host, reading, { ...opts, stage }));
    stages.forEach((stage, index) => {
      if (index) countLine.append(" · ");
      countLine.append(FILTER_STAGES.includes(stage)
        ? stagePill(doc, stage, Number(counts[stage]), opts.stage || "", select)
        : `${stageSay(stage)} ${Number(counts[stage])}`);
    });
    if (opts.stage) box.appendChild(stagePill(doc, "", 0, opts.stage, select));
    const journeys = stageJourneys(body.journeys, opts.stage);
    const waiting = journeys.filter((j) => j && j.stage && j.stage !== "returned" && j.owner);
    if (waiting.length) say(tr("Oldest waits"), "waits");
    if (opts.stage && !waiting.length) say(tr("No bids currently wait at this stage."), "no_matches");
    for (const j of waiting.slice(0, opts.stage ? waiting.length : opts.waits ?? 3)) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "versions-load-btn";
      btn.dataset.journeysWait = String(j.prefix || "");
      const name = String(j.prefix || "").split("/").slice(2).join("/");
      const step = j.rerun?.line ? tr(String(j.rerun.line)) : tr(String(j.next || ""));
      btn.textContent = [name, step, waitedLabel(j.stage_since), j.stage === "deciding" ? heldByLine(j.counts) : ""]
        .filter(Boolean).join(" · ") + " →";
      btn.addEventListener("click", () => openJourney(j, opts.bus));
      box.appendChild(btn);
      // Phase 28 R4: a stalled/blocked wait offers its settle — or says the recorded one.
      const roles = Array.isArray(body.roles) ? body.roles : [];
      const row = settleRow(doc, j, {
        canSettle: roles.includes("operator") || roles.includes("admin"),
        settle: opts.settle,
        onDone: () => (opts.onDone ? opts.onDone() : select(opts.stage || "")),
      });
      if (row) box.appendChild(row);
    }
    const blocked = new Map();
    for (const j of journeys) {
      if (j?.stage === "blocked") blocked.set(String(j.blocked_by || "unread"), (blocked.get(String(j.blocked_by || "unread")) || 0) + 1);
    }
    if (blocked.size) {
      const line = [...blocked].sort((a, b) => b[1] - a[1]).map(([why, n]) => `${why} (${n})`).join(" · ");
      say(`${tr("Blocked by")}: ${line}`, "blocked");
      // S5: proposed, never started — each opens Versions from its wait line or the bid's trail.
      const proposed = journeys.filter((j) => j?.stage === "blocked" && j.rerun).length;
      if (proposed) say(tr("Re-run proposed for {n}: press Process in Versions on each.").replace("{n}", String(proposed)), "rerun");
      const fixHost = doc.createElement("div");
      box.appendChild(fixHost);
      paintJourneyFixButtons(fixHost, journeys, { document: doc, bus: opts.bus });
    }
  }
  host.appendChild(box);
  return box;
}

/** @param {{ host: HTMLElement, getProject: () => string, call?: typeof gatewayCall, document?: Document }} opts */
export function attachJourneys(opts) {
  const call = opts.call || gatewayCall;
  let epoch = 0;
  let selected = "";
  let project = "";

  async function note() {
    const mine = ++epoch;
    const current = String(opts.getProject() || "").trim();
    if (!current) return clear();
    if (current !== project) { project = current; selected = ""; }
    let reading;
    try {
      reading = await call(`/v1/runtime/journeys${selected ? `?stage=${encodeURIComponent(selected)}` : ""}`);
    } catch {
      reading = { status: 0 };
    }
    if (mine !== epoch) return null;
    const now = String(opts.getProject() || "").trim();
    if (now !== current) {
      opts.host?.querySelector?.(`[${JOURNEYS_ATTR}]`)?.remove();
      return now ? note() : clear();
    }
    return paintJourneys(opts.host, reading, { document: opts.document, bus: opts.bus, stage: selected,
      settle: opts.settle, onDone: () => { void note(); },
      onStageChange: (stage) => { selected = stage; void note(); } });
  }

  function clear() {
    epoch += 1;
    selected = ""; project = "";
    opts.host?.querySelector?.(`[${JOURNEYS_ATTR}]`)?.remove();
    return null;
  }

  return { note, clear };
}

export default { JOURNEYS_ATTR, attachJourneys, paintJourneys };
