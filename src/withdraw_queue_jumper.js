/**
 * WAY_FORWARD §13b N7 — the queue jumper at the top of Deliverables. Reads GET /v1/runtime/journeys?mine=1
 * and lists the other bids whose next step is Approve or Return (oldest wait first, as the gateway sorts
 * them). Once Approve or Return completes on the open bid, one button switches to the next waiting bid.
 * Read on mount, when the bid changes and after each Approve/Return; no timer of its own. Nothing here
 * approves or returns anything — the gateway decides who may.
 */
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { tr } from "./i18n.js";
import { openJourney, stageSay } from "./journey_record_read.js";
import { pathwayButton } from "./pathway_button.js";

export const JUMPER_ATTR = "data-queue-jumper";
const READY_STAGES = new Set(["approving", "returning"]);
const DONE_KINDS = new Set(["deliverable_approved", "sharepoint_returned"]);

export const JUMPER_COPY = Object.freeze({
  waiting: "Waiting on Approve or Return: {bids}",
  none: "No other bid is waiting on Approve or Return.",
  next: "Next Ready Bid ({bid}) →",
  off: "Next ready bid reads the flat bid layout; this gateway has none configured.",
  role: "Bids waiting on Approve or Return need an approver or operator role on this project — sign in again or ask an admin to grant it.",
  failed: "Bids waiting on Approve or Return could not be read just now ({status}).",
  offline: "Bids waiting on Approve or Return could not be read — the gateway did not answer.",
  retry: "Read again →",
  unconfigured: "Not connected — open Chat → Settings and set Service URL + access token.",
});

let _gwFn;
async function _gw(path, getOpenBid = "") {
  const fn = _gwFn || (_gwFn = (await import("./gateway/client.js")).gatewayFetch);
  let r;
  try {
    r = await fn(path, {}, { getOpenBid, panel: "withdraw" });
  } catch (e) {
    if (e?.code === "no_gateway") return { status: 0, body: null };
    throw e;
  }
  let body = null;
  try {
    body = await r.json();
  } catch {
    body = null;
  }
  return { status: r.status, body };
}

const clean = (prefix) => String(prefix || "").trim().replace(/^\/+|\/+$/g, "");
const bidOf = (prefix) => clean(prefix).split("/").slice(2).join("/");

/** The bids waiting on Approve or Return, the open bid left out, in the gateway's order. */
export function readyBids(journeys, current) {
  const open = clean(current);
  return (Array.isArray(journeys) ? journeys : []).filter((j) =>
    j && READY_STAGES.has(String(j.stage || "")) && clean(j.prefix) && clean(j.prefix) !== open && bidOf(j.prefix));
}

/**
 * @param {HTMLElement} host
 * @param {{ getActivePrefix: () => string, bus?: object, call?: (path: string) => Promise<{status: number, body: any}> }} opts
 */
export function mountWithdrawQueueJumper(host, opts = {}) {
  if (!host) return { refresh: () => Promise.resolve(), dispose: () => {} };
  const doc = host.ownerDocument || document;
  const bus = opts.bus || eventBus;
  const getActivePrefix = typeof opts.getActivePrefix === "function" ? opts.getActivePrefix : () => "";
  const call = opts.call || ((path) => _gw(path, getActivePrefix));
  const bar = doc.createElement("section");
  bar.setAttribute(JUMPER_ATTR, "1");
  bar.style.cssText = "margin:6px 0;font-size:var(--lux-fs-sm, 0.875rem);line-height:1.4";
  host.appendChild(bar);
  let seq = 0;
  let doneOn = "";

  const say = (name, text) => {
    const p = doc.createElement("p");
    p.style.cssText = "margin:2px 0";
    p.dataset.queueJumperLine = name;
    p.textContent = text;
    bar.appendChild(p);
  };

  function paint(reading, current) {
    bar.replaceChildren();
    const status = Number(reading?.status) || 0;
    if (status === -1 || (status !== 200 && status !== 401 && status !== 403 && status !== 404)) {
      say("failed", status === -1 ? tr(JUMPER_COPY.offline) : tr(JUMPER_COPY.failed).replace("{status}", String(status)));
      return bar.appendChild(pathwayButton(tr(JUMPER_COPY.retry), { id: "withdraw" }, { document: doc, onClick: () => void refresh() }));
    }
    if (!status) return say("unconfigured", tr(JUMPER_COPY.unconfigured));
    if (status === 404) return say("off", tr(JUMPER_COPY.off));
    if (status === 401 || status === 403) return say("role", tr(JUMPER_COPY.role));
    const ready = readyBids(reading.body?.journeys, current);
    if (!ready.length) return say("none", tr(JUMPER_COPY.none));
    const names = ready.map((j) => `${bidOf(j.prefix)} (${stageSay(String(j.stage))})`).join(" · ");
    say("waiting", tr(JUMPER_COPY.waiting).replace("{bids}", names));
    if (!doneOn || doneOn !== clean(current)) return;
    const target = ready[0];
    const btn = pathwayButton(tr(JUMPER_COPY.next).replace("{bid}", bidOf(target.prefix)), { id: "withdraw" }, {
      document: doc,
      primary: true,
      onClick: () => openJourney({ prefix: clean(target.prefix), door: "withdraw" }, bus),
    });
    btn.dataset.queueJumperNext = clean(target.prefix);
    bar.appendChild(btn);
  }

  async function refresh() {
    const mine = ++seq;
    const current = clean(getActivePrefix());
    let reading;
    try {
      reading = await call("/v1/runtime/journeys?mine=1");
    } catch (e) {
      if (e?.code === "bid_moved") return;
      reading = { status: -1, body: null };
    }
    if (mine !== seq) return;
    paint(reading, current);
  }

  const stops = [
    bus.subscribe?.(TOPICS.DECISION_ROW_ADDED, (payload) => {
      if (!DONE_KINDS.has(String(payload?.kind || ""))) return;
      const current = clean(getActivePrefix());
      const at = clean(payload?.key_prefix);
      if (!current || (at && at !== current && !at.startsWith(`${current}/`))) return;
      doneOn = current;
      void refresh();
    }),
    bus.subscribe?.(TOPICS.BID_CONTEXT_CHANGED, () => {
      doneOn = "";
      void refresh();
    }),
  ];
  void refresh();
  return {
    refresh,
    dispose: () => {
      seq += 1;
      for (const stop of stops) if (typeof stop === "function") stop();
      bar.remove();
    },
  };
}
