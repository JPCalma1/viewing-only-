/**
 * My work today (push 2, 2026-10-21) — top of the right pane, across recent bids.
 *
 * "Waiting for you" answered for the open bid only, and only when someone opened it. Nobody was
 * told that Process finished on another bid or that a pack waited for their approval. This reads
 * GET /v1/runtime/my-work (the same awaits counts, for the caller's roles, across recent bids):
 *   - one line per item, with a button that switches to that bid and opens its panel;
 *   - a notice (work:arrived → Notification Center) when an item is new or its count grew.
 * Like the rest of the right pane it never reads on a timer or while hidden (THREE_PANE_LAYOUT):
 * it reads when shown, on a bid change, on the human pulse (a decision, a pull, a finished
 * Process), and when the person comes back to the tab. The first read never notifies.
 * EVENT_FACTORY F2: it also watches the project its answer names (`project_prefix`) on the bid-events
 * stream, so any bid's ledger or counts moving re-reads it (gathered over 1.5 s).
 * Counts and doors only; an unread list says so, never "nothing".
 */
import * as eventBus from "./event_bus.js";
import { setOpenBid } from "./state/open_bid.js";
import { TOPICS } from "./event_topics.js";
import { watchBidEvents } from "./bid_events_stream.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";
import { tr } from "./i18n.js";
import { roleSay, waitedLabel } from "./journey_record_read.js";
import { paintMyWorkStagePills, stageJourneys } from "./journeys_stage_filter.js";
import { rememberProjectBidSlugs } from "./versions_list_session.js";

/** The human pulse: something happened that can add work for someone. */
export const MY_WORK_PULSE = Object.freeze([
  "bid:context_changed",
  "decision:row_added",
  "ingest:row_added",
  "workspace:files_pulled",
]);

/** awaits_me doors → viewer panel ids. */
const PANEL = Object.freeze({
  ea: "ea",
  decision_space: "decision_space",
  withdraw: "withdraw",
  platform_command: "manufacturing",
  versions: "versions",
});

export function panelForDoor(door) {
  return PANEL[String(door || "")] || "";
}

function bidName(prefix) {
  return String(prefix || "").split("/").slice(2).join("/") || String(prefix || "");
}

/** JOURNEY_SPINE S4: told waits not yet told this session (one per bid, stage and its start). */
export function toldSince(seen, journeys) {
  const out = [];
  for (const j of Array.isArray(journeys) ? journeys : []) {
    const key = `${j?.prefix}|${j?.stage}|${j?.stage_since}`;
    if (!j?.told || seen.has(key)) continue;
    seen.add(key);
    out.push(j);
  }
  return out;
}

function toldLabel(j) {
  return tr("waited {n} working day(s)").replace("{n}", String(Math.floor(Number(j.waited_working_days) || 0)));
}

/** Items that are new, or whose count grew, since the last reading. */
export function arrivedSince(prev, next) {
  const before = new Map((prev || []).map((w) => [`${w.prefix}|${w.what}`, Number(w.count) || 0]));
  return (next || []).filter((w) => (Number(w.count) || 0) > (before.get(`${w.prefix}|${w.what}`) ?? 0));
}

export async function fetchMyWork(opts = {}) {
  const auth = await (opts.resolveGatewayAuth || resolveGatewayAuth)();
  if (!auth?.authorization) return null;
  try {
    const r = await (opts.fetch || fetchWithDeadline)((opts.gatewayUrl || gatewayUrl)("/v1/runtime/my-work"), {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!r?.ok) return null;
    const body = await r.json();
    return body && Array.isArray(body.work) ? body : null;
  } catch {
    return null;
  }
}

/** The bid:context_changed payload that switches to this item's bid; null without a prefix. */
export function bidContext(prefix) {
  const clean = String(prefix || "").trim();
  if (!clean) return null;
  const [, project, ...rest] = clean.split("/");
  return { prefix: clean, project, bid: rest.join("/") };
}

function openWork(w) {
  const ctx = bidContext(w.prefix);
  const id = panelForDoor(w.door);
  // The one writer (PHASE_40 §4): another bid while a snapshot is open reloads onto it, door included.
  if (ctx && setOpenBid(ctx, { panel: id }).reload) return;
  if (id) eventBus.publish("request:open_panel", { id, source: "my_work" });
}

function arrivalLabel(arrival) {
  if (arrival?.what === "spec_template_group") return tr("Validate this Spec Template group");
  const label = tr("Start the 60-second door walkthrough");
  // Your open file group could not be read: said on the button, never a silent fallback.
  const failed = (Array.isArray(arrival?.read_failed) ? arrival.read_failed : [])
    .filter((row) => row && typeof row.part === "string" && row.part)
    .map((row) => `${tr(row.part)} (${String(row.code || "unread")})`);
  return failed.length ? `${label} · ${tr("Read failed: {parts}.").replace("{parts}", failed.join(", "))}` : label;
}

function openArrival(arrival) {
  const ctx = bidContext(arrival?.prefix);
  const id = panelForDoor(arrival?.door || "decision_space");
  if (ctx && setOpenBid(ctx, { panel: id }).reload) return;
  if (!id) return;
  eventBus.publish("request:open_panel", { id, source: "my_work_arrival", group: arrival?.group || "" });
}

function retryButton(doc, onRetry) {
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.dataset.myWorkRetry = "";
  btn.textContent = tr("Retry");
  btn.addEventListener("click", () => onRetry());
  return btn;
}

function moreButton(doc, kind, text, onClick) {
  const more = doc.createElement("button");
  more.type = "button";
  more.className = "my-work-item lux-card";
  more.dataset.myWorkMore = kind;
  more.textContent = `${text} →`;
  more.addEventListener("click", onClick);
  return more;
}

/** Paint the list into ``host``. ``body`` null = unread. */
export function paintMyWork(host, body, doc = host?.ownerDocument, onRetry) {
  if (!host || !doc) return;
  host.replaceChildren();
  const head = doc.createElement("span");
  head.dataset.myWorkTitle = "";
  head.textContent = tr("My work today");
  host.appendChild(head);
  const line = doc.createElement("p");
  line.dataset.myWorkLine = "";
  if (!body) {
    line.textContent = tr("My work could not be read just now.");
    host.appendChild(line);
    // The block names its fix: the mount passes refresh, so Retry re-reads.
    if (typeof onRetry === "function") host.appendChild(retryButton(doc, onRetry));
    return;
  }
  for (const row of [...(Array.isArray(body.work) ? body.work : []), ...(Array.isArray(body.journeys) ? body.journeys : []), ...(body.arrival ? [body.arrival] : [])]) {
    const ctx = bidContext(row?.prefix);
    if (ctx?.project && ctx?.bid) rememberProjectBidSlugs(ctx.project, [ctx.bid]);
  }
  line.textContent = body.work.length
    ? tr("{n} thing(s) wait on you across your recent bids").replace("{n}", String(body.work.length))
    : tr("Nothing waits on you across your recent bids");
  host.appendChild(line);
  if (body.arrival && typeof body.arrival === "object") {
    const arrival = doc.createElement("button");
    arrival.type = "button";
    arrival.dataset.myWorkArrival = body.arrival.what || "";
    arrival.textContent = arrivalLabel(body.arrival);
    arrival.addEventListener("click", () => openArrival(body.arrival));
    host.appendChild(arrival);
  }
  // Phase 28 R3: the fast lane leads — Ready to Return · Ready to Approve, each
  // one click to its door — then the stage pills, the oldest waits, the work list.
  paintReadyLanes(host, body.journeys, doc);
  const stage = host.dataset.myWorkStage || "";
  if (Array.isArray(body.journeys) && body.journeys.length) {
    paintMyWorkStagePills(host, body.journeys, stage, (next) => {
      host.dataset.myWorkStage = next; paintMyWork(host, body, doc, onRetry);
    });
  }
  const journeys = Array.isArray(body.journeys) ? stageJourneys(body.journeys, stage) : body.journeys;
  paintOldestWaits(host, journeys, doc, Boolean(stage), onRetry);
  const workRows = Array.isArray(body.work) ? body.work : [];
  const workOpen = host.dataset.myWorkWorkOpen === "1";
  for (const w of (workOpen ? workRows : workRows.slice(0, 8))) {
    const row = doc.createElement("button");
    row.type = "button";
    row.className = "my-work-item lux-card";
    row.dataset.myWorkItem = `${w.prefix}|${w.what}`;
    row.textContent = `${bidName(w.prefix)} · ${w.line} →`;
    row.addEventListener("click", () => openWork(w));
    host.appendChild(row);
  }
  const moreBids = Math.max(0, Number(body.more?.count) || 0);
  const hiddenWork = workOpen ? 0 : Math.max(0, workRows.length - 8);
  // 21 §3.2: the 26th bid, with no hidden work rows, is the literal "and 1 more".
  // Extra bids and hidden work rows stay separate. Their counts are never added and called bids.
  if (moreBids > 0) {
    const bidText = moreBids === 1 && hiddenWork === 0
      ? tr("and {n} more").replace("{n}", "1")
      : tr("and {n} more bid(s)").replace("{n}", String(moreBids));
    host.appendChild(moreButton(doc, "bids", bidText, () =>
      eventBus.publish("request:open_panel", { id: panelForDoor(body.more?.door || "versions"), source: "my_work_more" }),
    ));
  }
  if (hiddenWork > 0) {
    host.appendChild(moreButton(doc, "work", tr("and {n} more").replace("{n}", String(hiddenWork)), () => {
      host.dataset.myWorkWorkOpen = "1";
      paintMyWork(host, body, doc, onRetry);
    }));
  }
}

/** C6 fast lane: the bids at Return / Approve, each a one-click door. */
const READY_LANES = Object.freeze([
  ["returning", "Ready to Return"],
  ["approving", "Ready to Approve"],
]);
export function paintReadyLanes(host, journeys, doc = host?.ownerDocument) {
  if (!host || !doc || !Array.isArray(journeys)) return;
  for (const [stage, title] of READY_LANES) {
    const rows = stageJourneys(journeys, stage).filter((j) => j && j.stage === stage);
    if (!rows.length) continue;
    const lane = doc.createElement("div");
    lane.dataset.myWorkReady = stage;
    const head = doc.createElement("span");
    head.dataset.myWorkReadyHead = "";
    // The journeys read returns the oldest ten waits overall, so a lane at the
    // cap can be truncated — say "(10+)" rather than a claimed total.
    const count = rows.length >= 10 ? `${rows.length}+` : `${rows.length}`;
    head.textContent = tr(title).replace("{n}", count) + ` (${count})`;
    lane.appendChild(head);
    for (const j of rows) {
      const row = doc.createElement("button");
      row.type = "button";
      row.className = "my-work-item lux-card";
      row.dataset.myWorkReadyBid = `${j.prefix}|${j.stage}`;
      const age = j.told ? toldLabel(j) : waitedLabel(j.stage_since);
      row.textContent = [bidName(j.prefix), roleSay(String(j.owner || ""), j.governance), age].filter(Boolean).join(" · ") + " →";
      row.addEventListener("click", () => openWork({ prefix: j.prefix, door: j.door }));
      lane.appendChild(row);
    }
    host.appendChild(lane);
  }
}

/** JOURNEY_SPINE S3: the bids whose next step is yours, oldest wait first — one line each. */
function paintOldestWaits(host, journeys, doc, filtered = false, onRetry) {
  if (journeys === "unread") {
    const p = doc.createElement("p");
    p.dataset.myWorkWaits = "unread";
    p.textContent = tr("Oldest waits could not be read just now.");
    host.appendChild(p);
    if (typeof onRetry === "function") host.appendChild(retryButton(doc, onRetry));
    return;
  }
  if (!Array.isArray(journeys) || !journeys.length) return;
  const head = doc.createElement("span");
  head.dataset.myWorkWaits = "";
  head.textContent = tr("Oldest waits");
  host.appendChild(head);
  for (const j of journeys.slice(0, filtered ? journeys.length : 5)) {
    const row = doc.createElement("button");
    row.type = "button";
    row.className = "my-work-item lux-card";
    row.dataset.myWorkWait = `${j.prefix}|${j.stage}`;
    if (j.told) row.dataset.myWorkTold = "1";
    const age = j.told ? toldLabel(j) : waitedLabel(j.stage_since);
    const step = j.rerun?.line ? tr(String(j.rerun.line)) : tr(String(j.next || ""));
    row.textContent = [bidName(j.prefix), step, age].filter(Boolean).join(" · ") + " →";
    row.addEventListener("click", () => openWork({ prefix: j.prefix, door: j.door }));
    host.appendChild(row);
  }
}

/**
 * Mount above "Waiting for you". Returns { refresh, dispose }.
 * @param {HTMLElement} section the right-pane section
 */
export function mountMyWork(section, opts = {}) {
  const doc = section?.ownerDocument;
  if (!doc) return null;
  // C5: the decision strip's ticker sits behind a Diagnostics pill. Arming it
  // here keeps the pill's code out of the entry chunk (bundle gate).
  import("./decision_strip_diag.js")
    .then((m) => m.armStripDiagnostics(doc))
    .catch(() => {});
  const host = doc.createElement("div");
  host.dataset.myWork = "";
  // C6: My work leads the right pane — first child, above the section title.
  section.prepend(host);
  let last = null;
  const told = new Set();
  let unwatch = null;
  let pending = null;
  const watch = opts.watch || watchBidEvents;
  const shown = typeof opts.isVisible === "function" ? opts.isVisible : () => !doc.hidden;
  const refresh = async () => {
    if (doc.hidden || !shown()) return;
    const body = await fetchMyWork(opts);
    if (body?.project_prefix && !unwatch) unwatch = watch(body.project_prefix);
    paintMyWork(host, body, doc, () => void refresh());
    if (body && last) {
      for (const w of arrivedSince(last, body.work)) {
        const door = panelForDoor(w.door);
        if (!door) continue;
        const dfmaAction = { type: "open-panel", panel: door, ctx: bidContext(w.prefix), label: tr("Open →") };
        eventBus.publish("work:arrived", { ...w, level: "info", message: `${bidName(w.prefix)} · ${w.line}`, meta: { dfmaAction } });
      }
    }
    for (const j of body ? toldSince(told, body.journeys) : []) {
      const door = panelForDoor(j.door);
      const dfmaAction = door ? { type: "open-panel", panel: door, ctx: bidContext(j.prefix), label: tr("Open →") } : null;
      const message = `${bidName(j.prefix)} · ${tr(String(j.next || ""))} · ${toldLabel(j)}`;
      eventBus.publish("work:arrived", { prefix: j.prefix, what: "waiting", level: "warning", message, meta: { dfmaAction } });
    }
    if (body) last = body.work;
  };
  void refresh();
  const unsubs = MY_WORK_PULSE.map((topic) => eventBus.subscribe(topic, () => {
    // A local bid switch does not mutate cross-bid work — once this session
    // has one reading, `bid:context_changed` must not re-fire the gather.
    // The list still refreshes on the real pulses (decision/ingest/pull).
    if (topic === "bid:context_changed" && last !== null) return;
    void refresh();
  }));
  unsubs.push(eventBus.subscribe(TOPICS.BID_EVENT, () => {
    if (pending) return;
    pending = setTimeout(() => { pending = null; void refresh(); }, opts.gatherMs ?? 1500);
  }));
  const onBack = () => void refresh();
  doc.addEventListener("visibilitychange", onBack);
  return {
    refresh,
    dispose() {
      for (const u of unsubs) u?.();
      unwatch?.();
      clearTimeout(pending);
      doc.removeEventListener("visibilitychange", onBack);
      host.remove();
    },
  };
}
