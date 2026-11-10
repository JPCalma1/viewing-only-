/**
 * Bid outcomes card — KICK_ASS_DESIGN O3 · O4 · S3 on Platform Command.
 *
 * One lazy read of ``GET /v1/evidence/bid-outcomes?prefix=`` paints three
 * honest lines on the catch desk: Pull → Return hours (or the exact unread /
 * not-pulled / not-returned state), Decide load (need a person · evidence can
 * rank) and Process seconds per phase. Every API state is preserved — a
 * missing reading says ``unread``, never zero, never an estimate. Reads only.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { gatewayJson, isBidMoved } from "./gateway/client.js";
import { stampOpenBid } from "./bid_scoped_fetch.js";
import { commandFacePrefix } from "./command_face_prefix.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { owningBidApiPrefix } from "./bid_api_prefix.js";
import { bidContext } from "./state/stores.js";
import { subscribeBidContext } from "./state/bid_sync.js";

export const OUTCOMES_ATTR = "data-bid-outcomes";
export const OUTCOMES_UNREAD_LINE = "Bid outcomes — unread";

async function _gatewayJson(path, getOpenBid = "") {
  return gatewayJson(path, {}, { getOpenBid, panel: "bid_outcomes" });
}

/**
 * NS-40-c. The viewer reads `keep_same_bid` on the bid-outcomes body. The
 * gateway adds that field only when `LUXON_BID_OUTCOMES_KEEP_SAME_BID` is on
 * (`setting_value`); omitted means today's blank.
 */
export function bidOutcomesKeepSameBid(face) {
  return Boolean(face && face.keep_same_bid === true);
}

function sameStampedBid(a, b) {
  const left = stampOpenBid(a);
  const right = stampOpenBid(b);
  return Boolean(left) && left === right;
}

/** One read per refresh — never an N+1 walk across bids. */
export async function fetchBidOutcomes(prefix, opts = {}) {
  const pfx = owningBidApiPrefix(prefix);
  if (!pfx) return null;
  const getOpenBid = opts.getOpenBid || pfx;
  const gw =
    typeof opts.gatewayJson === "function"
      ? opts.gatewayJson
      : (path) => _gatewayJson(path, getOpenBid);
  try {
    const body = await gw(`/v1/evidence/bid-outcomes?prefix=${encodeURIComponent(pfx)}`);
    return body && typeof body === "object" ? body : null;
  } catch (err) {
    if (isBidMoved(err)) return { __bid_moved: true };
    return { __unread: String(err?.message || err || "unread") };
  }
}

const _num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** W17: a server timestamp as "YYYY-MM-DD HH:MM UTC"; a missing or unparseable one says unread. */
function _when(iso) {
  const d = iso ? new Date(String(iso)) : null;
  return d && Number.isFinite(d.getTime()) ? `${d.toISOString().slice(0, 16).replace("T", " ")} UTC` : tr("unread");
}

/** "{stage} {s} s" for one timed phase; a phase nobody timed stays unread. */
function phaseBit(name, seconds) {
  const n = _num(seconds);
  return `${name} ${n == null ? tr("unread") : `${n} s`}`;
}

/**
 * Pure: fold the API body into card lines. Every section keeps its own state —
 * an unread Pull → Return never borrows the Process reading and vice versa.
 * @param {object|null|undefined} body `/v1/evidence/bid-outcomes` response
 * @returns {{ id: string, text: string, title: string, pathway?: string, needPerson?: boolean }[]}
 */
export function outcomeLines(body) {
  const src = body && typeof body === "object" ? body : {};
  const lines = [];

  const ptr = src.pull_to_return && typeof src.pull_to_return === "object" ? src.pull_to_return : {};
  const ptrState = String(ptr.state || "unread");
  if (ptrState === "returned") {
    const h = _num(ptr.hours);
    lines.push({
      id: "pull_to_return",
      text: h == null ? tr("Pull → Return: unread") : tr("Pull → Return: {h} h").replace("{h}", String(h)),
      title: [ptr.pulled_at, ptr.returned_at].filter(Boolean).map(_when).join(" → "),
    });
  } else if (ptrState === "not_returned") {
    lines.push({
      id: "pull_to_return",
      text: tr("Pull → Return: pulled {at} · not returned yet")
        .replace("{at}", _when(ptr.pulled_at)),
      title: "",
      pathway: "versions",
    });
  } else if (ptrState === "not_pulled") {
    lines.push({
      id: "pull_to_return",
      text: tr("Pull → Return: not pulled yet"),
      title: "",
      pathway: "versions",
    });
  } else {
    lines.push({ id: "pull_to_return", text: tr("Pull → Return: unread"), title: "" });
  }

  const load = src.decide_load && typeof src.decide_load === "object" ? src.decide_load : {};
  if (String(load.state || "") === "read") {
    const need = _num(load.need_a_person);
    const rank = _num(load.evidence_can_rank);
    lines.push({
      id: "decide_load",
      text: tr("Decide: {n} need a person · {m} evidence can rank")
        .replace("{n}", need == null ? tr("unread") : String(need))
        .replace("{m}", rank == null ? tr("unread") : String(rank)),
      title: "",
      pathway: need != null && need > 0 ? "decision_space" : "",
      needPerson: need != null && need > 0,
    });
  } else {
    lines.push({ id: "decide_load", text: tr("Decide load: unread"), title: "" });
  }

  const phases = src.process_phases && typeof src.process_phases === "object" ? src.process_phases : {};
  const seconds = phases.seconds && typeof phases.seconds === "object" ? phases.seconds : null;
  if (String(phases.state || "") === "read" && seconds && Object.keys(seconds).length) {
    const bits = Object.keys(seconds).map((name) => phaseBit(name, seconds[name]));
    const total = _num(phases.total_s);
    lines.push({
      id: "process_phases",
      text: tr("Process: {phases}").replace("{phases}", bits.join(" · ")),
      title: total == null ? "" : tr("total {t} s").replace("{t}", String(total)),
    });
  } else {
    lines.push({ id: "process_phases", text: tr("Process: unread"), title: "" });
  }
  return lines;
}

/**
 * Paint the three outcome lines. ``face`` is the API body, a ``__unread``
 * marker (gateway miss / error), or null to clear.
 */
export function paintBidOutcomes(host, face, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  let el = host.querySelector(`[${OUTCOMES_ATTR}]`);
  if (!face || face.__bid_moved) {
    el?.remove();
    return null;
  }
  if (!el) {
    el = doc.createElement("div");
    el.setAttribute(OUTCOMES_ATTR, "1");
    el.className = "bid-outcomes-card";
    el.style.cssText =
      "display:flex;flex-direction:column;gap:var(--lux-sp-1, 4px);font-size:var(--lux-fs-sm, 0.875rem);color:var(--lux-text-2, #b9c1cc)";
    host.appendChild(el);
  }
  el.replaceChildren();
  if (face.__unread) {
    const line = doc.createElement("p");
    line.dataset.bidOutcomesUnread = "1";
    line.style.margin = "0";
    line.textContent = tr(OUTCOMES_UNREAD_LINE);
    line.title = String(face.__unread);
    el.appendChild(line);
    return el;
  }
  for (const row of outcomeLines(face)) {
    const line = doc.createElement("p");
    line.dataset.bidOutcomesLine = row.id;
    line.style.margin = "0";
    line.textContent = row.text;
    if (row.title) line.title = row.title;
    el.appendChild(line);
    if (row.needPerson) {
      el.appendChild(
        pathwayButton(tr("Open Decision Space →"), { id: "decision_space" }, { document: doc }),
      );
    } else if (row.pathway === "versions") {
      el.appendChild(
        pathwayButton(tr("Open Versions →"), { id: "versions" }, { document: doc }),
      );
    }
  }
  return el;
}

/**
 * Attach to a catch-desk host. ``note()`` starts reads for the live project;
 * ``clear()`` blanks the card honestly. Refreshes on bid-context and decision
 * pulses only when visible — the face owns no timer.
 */
export function attachBidOutcomes(host, opts = {}) {
  if (!host) return { note() {}, clear() {}, dispose() {} };
  let active = false;
  let epoch = 0;
  let paintedPrefix = "";
  let keepSameBid = false;
  const prefix = () => {
    try {
      return commandFacePrefix(
        selectBidPrefix(),
        typeof opts.getPrefix === "function" ? opts.getPrefix() : "",
      );
    } catch {
      return typeof opts.getPrefix === "function" ? String(opts.getPrefix() || "").trim() : "";
    }
  };
  const refresh = async () => {
    if (!active) return;
    const mine = ++epoch;
    const asked = prefix();
    const sameBid = (a, b) => keepSameBid && sameStampedBid(a, b);
    if (!asked || (paintedPrefix && paintedPrefix !== asked && !sameBid(paintedPrefix, asked))) {
      paintedPrefix = "";
      paintBidOutcomes(host, null, opts);
    }
    if (!asked) return;
    const face = await fetchBidOutcomes(asked, { ...opts, getOpenBid: () => prefix() });
    if (!active || host.isConnected === false || mine !== epoch) return;
    if (face && !face.__bid_moved && !face.__unread) keepSameBid = bidOutcomesKeepSameBid(face);
    const now = prefix();
    const still = (a, b) => keepSameBid && sameStampedBid(a, b);
    if (face?.__bid_moved && still(now, asked)) return;
    if (face?.__bid_moved || (now !== asked && !still(now, asked))) {
      paintedPrefix = "";
      paintBidOutcomes(host, null, opts);
      if (now && now !== asked && !still(now, asked)) void refresh();
      return;
    }
    paintedPrefix = asked;
    paintBidOutcomes(host, face, opts);
  };
  const off = subscribeBidContext({
    isVisible: typeof opts.isVisible === "function" ? opts.isVisible : () => active,
    refresh: () => void refresh(),
    also: ["decision:row_added", "ingest:row_added"],
  });
  return {
    note() {
      active = true;
      void refresh();
    },
    clear() {
      active = false;
      epoch += 1;
      paintedPrefix = "";
      keepSameBid = false;
      paintBidOutcomes(host, null);
    },
    dispose() {
      active = false;
      epoch += 1;
      paintedPrefix = "";
      keepSameBid = false;
      try {
        off?.();
      } catch {
        /* best-effort */
      }
    },
  };
}
