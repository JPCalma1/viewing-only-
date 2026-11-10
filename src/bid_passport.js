/**
 * Bid passport — one as-of story of what happened to this bid (BID_PASSPORT.md).
 *
 * Six honest lines under the machine-presence line on Platform Command, each a
 * pathway: Fed by → Process read → RCD¹ drafts / RCD² yours → Decision Space →
 * Minted → Returns to. Every number is a count the platform already kept
 * (receipt manifest · droplet extract ledger · RCD descriptor · Decision
 * Space glance · generation glance · Return lane). Never a percent. A missing
 * glance paints its absence and its door — never nothing. Reads only.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { fedByLabel } from "./fleet_read_face.js";
import { fetchLoopContext, noteIngestEtlFromLoopContext } from "./loop_context_client.js";
import { fetchReturnLaneStatus } from "./sharepoint_return_ui.js";
import { lastStaleMap } from "./stale_map_state.js";
import { outDoorLabel } from "./withdraw_doors_face.js";
import { bidScopedFetch } from "./bid_scoped_fetch.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { bidContext, rcdDescriptor } from "./state/stores.js";
import { openSnapshotPrefix } from "./state/open_snapshot.js";
import { commandFacePrefix } from "./command_face_prefix.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { clearBidPassportLines, noteBidPassportLines } from "./bid_passport_state.js";
import {
  CIRCUIT_TRANSFORM_CLAUSE,
  clearCircuitReading,
  noteCircuitSrc,
} from "./circuit_bind_reading.js";

export const BID_PASSPORT_FACE =
  "Bid passport: one as-of story of what happened to this bid — fed by · Process read · RCD¹ drafts (RCD² stays yours) · decided · minted · Returns to. Six lines on Platform Command, each a door. Not a dashboard. Every number is a count the platform already kept.";

export const BID_PASSPORT_ASKS = Object.freeze([
  "bid passport",
  "passport",
  "what happened to this bid",
  "what happened to the bid",
  "bid story",
  "story of this bid",
  "anong nangyari sa bid",
  "ano nangyari sa bid",
  "anong nangyari",
]);

const BID_PASSPORT_ATTR = "data-bid-passport";
export const BID_PASSPORT_NO_OPEN_ATTR = "data-bid-passport-no-open";

/** No prefix — empty is honest. Name the missing bid and keep the Open door. */
export const BID_PASSPORT_NO_OPEN =
  "No bid is Open — the six lines wait until then. Open a bid is the first move.";
const BID_PASSPORT_NO_OPEN_PATHWAY = "Open a bid — Versions →";

/** @typedef {{ id: string, text: string, pathway: string, present: boolean }} PassportLine */

function _n(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Pure: fold the existing glances into six lines.
 * @param {{ referenced?: object|null, lane?: object|null, ingestEtl?: object|null, rcd?: object|null, rcdSite?: object|null, dsSource?: object|null, generation?: object|null }} src
 * @returns {PassportLine[]}
 */
/** "9 min" · "1 h 12 min" · "40 s" — an elapsed reading, never a percent. */
export function elapsedLabel(seconds) {
  if (seconds == null || seconds === "") return ""; // a missing moment is nothing, not "0 s"
  const s = Number(seconds);
  if (!Number.isFinite(s) || s < 0) return "";
  if (s < 60) return `${Math.round(s)} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `${h} h ${rem} min` : `${h} h`;
}

/**
 * The first-turn clock on the Process line: pull → first RCD¹ draft when both
 * moments exist; pull → Process when only the receipt exists; "" otherwise.
 * @param {{ pull_to_first_draft_s?: number|null, pull_to_process_s?: number|null }|null|undefined} t
 */
export function firstTurnLine(t) {
  if (!t || typeof t !== "object") return "";
  const draft = elapsedLabel(t.pull_to_first_draft_s);
  if (draft) return tr("first RCD¹ draft {t} after pull").replace("{t}", draft);
  const proc = elapsedLabel(t.pull_to_process_s);
  if (proc) return tr("Process receipt {t} after pull").replace("{t}", proc);
  return "";
}

export function passportLines(src = {}) {
  const lines = [];

  // 1 · Fed by — with the revision reading when the picker read one
  // (RECONCILIATION_LOOP.md §4): a count on the line, the full map in the title.
  let fedText = tr("Fed by {door}").replace("{door}", fedByLabel(src.referenced || null));
  let fedTitle = "";
  const stale = src.staleMap && typeof src.staleMap === "object" ? src.staleMap : null;
  if (stale && Array.isArray(stale.changed) && stale.changed.length) {
    fedText += ` · ${tr("{n} changed since your pull").replace("{n}", String(stale.changed.length))}`;
    fedTitle = String(stale.line || "");
  }
  lines.push({
    id: "fed_by",
    text: fedText,
    title: fedTitle,
    pathway: "files",
    present: Boolean(src.referenced && src.referenced.door && src.referenced.door !== "unknown"),
  });

  // 2 · Process read
  const etl = src.ingestEtl && src.ingestEtl.present ? src.ingestEtl : null;
  if (etl) {
    const proposals =
      typeof etl.rcd_baseline_proposal_rows === "number" ? etl.rcd_baseline_proposal_rows : null;
    let text = tr("Process read {n} of {t} files")
      .replace("{n}", String(_n(etl.extracted)))
      .replace("{t}", String(_n(etl.files)));
    if (proposals != null) {
      text += ` · ${tr("{n} RCD¹ proposals").replace("{n}", String(proposals))}`;
    }
    // Feed gate (FEED_GATE.md): refused files are part of the story, never hidden.
    const quarantined = _n(etl.quarantined);
    if (quarantined > 0) {
      text += ` · ${tr("{n} refused at the feed gate").replace("{n}", String(quarantined))}`;
    }
    // First-turn clock (FABLE_3_0 B1): Pull → first RCD¹ draft, as elapsed — read, never scored.
    const clock = firstTurnLine(src.firstTurn);
    if (clock) text += ` · ${clock}`;
    lines.push({ id: "process", text, pathway: "versions", present: true });
  } else {
    lines.push({
      id: "process",
      text: tr("No Process receipt yet — Request reprocess starts a dry; Approve writes live"),
      pathway: "versions",
      present: false,
    });
  }

  // 3 · RCD¹ drafts · RCD² yours
  const rcd = src.rcd && typeof src.rcd === "object" ? src.rcd : null;
  const rows = Array.isArray(rcd?.paramRows) ? rcd.paramRows.length : 0;
  const site = src.rcdSite && src.rcdSite.present ? src.rcdSite : null;
  if (rcd && rcd.present) {
    let text = tr("RCD¹ {status} · {n} draft rows")
      .replace("{status}", String(rcd.status || tr("unversioned")))
      .replace("{n}", String(rows));
    if (site) {
      text += ` · ${tr("RCD² C/W/F yours ({r}/{t} ready)")
        .replace("{r}", String(_n(site.ready_count)))
        .replace("{t}", String(_n(site.count)))}`;
    } else {
      text += ` · ${tr("RCD² C/W/F yours")}`;
    }
    lines.push({ id: "rcd", text, pathway: "rcd", present: true });
  } else {
    lines.push({
      id: "rcd",
      text: tr("No RCD¹ baseline yet — Process fills it from PDF notes; RCD² C/W/F stays yours"),
      pathway: "rcd",
      present: false,
    });
  }

  // 4 · Decision Space
  const ds = src.dsSource && src.dsSource.present ? src.dsSource : null;
  noteCircuitSrc({
    referenced: src.referenced || null,
    ingestEtl: etl,
    dsSource: ds,
    prefix: src.prefix || "",
  });
  if (ds) {
    lines.push({
      id: "decisions",
      text: tr("Decision Space {n} rows on this Open snapshot · {m} name a file")
        .replace("{n}", String(_n(ds.count)))
        .replace("{m}", String(_n(ds.named_count)))
        + ` · ${tr(CIRCUIT_TRANSFORM_CLAUSE)}`,
      pathway: "decision_space",
      present: true,
    });
  } else {
    lines.push({
      id: "decisions",
      text: tr("No Decision Space rows yet — Interpret seeds them. Looking at a detail does not."),
      pathway: "decision_space",
      present: false,
    });
  }

  // 5 · Minted
  const gen = src.generation && src.generation.present ? src.generation : null;
  if (gen) {
    lines.push({
      id: "minted",
      text: tr("Minted {c} CSV · {d} envelope-DXF · STEP on demand")
        .replace("{c}", String(_n(gen.csv_files)))
        .replace("{d}", String(_n(gen.dxf_envelopes))),
      pathway: "outputs",
      present: true,
    });
  } else {
    lines.push({
      id: "minted",
      text: tr("No outputs yet. Request reprocess to preview, then Approve to save."),
      pathway: "manufacturing",
      present: false,
    });
  }

  // 6 · Returns to
  const lane = src.lane && typeof src.lane === "object" ? src.lane : { enabled: false, reason: "" };
  const returned = Array.isArray(lane.last_returns) ? lane.last_returns.length : 0;
  let out = outDoorLabel(lane);
  if (returned) out += ` · ${tr("{n} returned").replace("{n}", String(returned))}`;
  lines.push({
    id: "returns",
    text: out,
    pathway: "withdraw",
    present: Boolean(lane.enabled && lane.dest),
  });

  return lines;
}

/**
 * Paint (or repaint) the passport. Idempotent per host.
 * @param {HTMLElement|null} host
 * @param {PassportLine[]} lines
 * @param {{ document?: Document }} [opts]
 */
export function paintBidPassport(host, lines, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  host.querySelector(`[${BID_PASSPORT_NO_OPEN_ATTR}]`)?.remove();
  let wrap = host.querySelector(`[${BID_PASSPORT_ATTR}]`);
  if (!wrap) {
    wrap = doc.createElement("section");
    wrap.setAttribute(BID_PASSPORT_ATTR, "1");
    wrap.className = "bid-passport";
    wrap.setAttribute("aria-label", tr("Bid passport"));
    host.appendChild(wrap);
  }
  wrap.replaceChildren();
  const title = doc.createElement("div");
  title.className = "bid-passport__title";
  title.textContent = tr("Bid passport");
  title.title = tr(BID_PASSPORT_FACE);
  wrap.appendChild(title);
  const list = doc.createElement("ol");
  list.className = "bid-passport__lines";
  for (const line of lines) {
    const li = doc.createElement("li");
    li.className = "bid-passport__line";
    li.dataset.passportLine = line.id;
    li.dataset.present = line.present ? "1" : "0";
    if (line.title) li.title = line.title;
    li.appendChild(doc.createTextNode(line.text + " "));
    li.appendChild(pathwayButton(tr("Open →"), { id: line.pathway }, { document: doc, quiet: true }));
    list.appendChild(li);
  }
  wrap.appendChild(list);
  // Chat's "where am I" recites the same lines — no second fetch.
  noteBidPassportLines(lines);
  return wrap;
}

/** Remove six-line and no-Open strips. */
export function clearBidPassport(host) {
  host?.querySelector?.(`[${BID_PASSPORT_ATTR}]`)?.remove();
  host?.querySelector?.(`[${BID_PASSPORT_NO_OPEN_ATTR}]`)?.remove();
  clearBidPassportLines();
  clearCircuitReading();
}

/**
 * No prefix — do not invent six lines. Say why the strip is empty and keep Open.
 * @param {HTMLElement|null} host
 * @param {{ document?: Document }} [opts]
 */
export function paintBidPassportNoOpen(host, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  clearBidPassport(host);
  const wrap = doc.createElement("section");
  wrap.setAttribute(BID_PASSPORT_NO_OPEN_ATTR, "1");
  wrap.className = "bid-passport bid-passport--no-open";
  wrap.setAttribute("aria-label", tr("Bid passport"));
  const title = doc.createElement("div");
  title.className = "bid-passport__title";
  title.textContent = tr("Bid passport");
  wrap.appendChild(title);
  const line = doc.createElement("p");
  line.className = "bid-passport__line";
  line.dataset.passportLine = "no_open";
  line.dataset.present = "0";
  line.textContent = tr(BID_PASSPORT_NO_OPEN) + " ";
  line.appendChild(
    pathwayButton(tr(BID_PASSPORT_NO_OPEN_PATHWAY), { id: "versions" }, { document: doc, primary: true }),
  );
  wrap.appendChild(line);
  host.appendChild(wrap);
  noteBidPassportLines([
    { id: "no_open", text: tr(BID_PASSPORT_NO_OPEN), pathway: "versions", present: false },
  ]);
  return wrap;
}

async function _gatewayJson(path) {
  const r = await bidScopedFetch(path, {}, () => selectBidPrefix(), { unconfigured: "gateway not configured", panel: "bid_passport" });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/**
 * Read the existing glances for a prefix and paint. Best-effort per source —
 * a failed read paints that line's honest absence, never an invented count.
 * @param {HTMLElement|null} host
 * @param {{ prefix: string, gatewayJson?: (path: string) => Promise<any>, loopFetch?: Function, rcd?: object|null, document?: Document }} opts
 */
export async function refreshBidPassport(host, opts = {}) {
  if (!host) return null;
  const prefix = String(opts.prefix || "").trim();
  if (!prefix) {
    clearCircuitReading();
    return paintBidPassportNoOpen(host, { document: opts.document });
  }
  const gatewayJson = typeof opts.gatewayJson === "function" ? opts.gatewayJson : _gatewayJson;
  const [lane, ctx] = await Promise.all([
    fetchReturnLaneStatus(gatewayJson, { prefix }).catch(() => null),
    (typeof opts.loopFetch === "function"
      ? fetchLoopContext(prefix, opts.loopFetch)
      : fetchLoopContext(prefix)
    ).catch(() => null),
  ]);
  const pack = ctx && typeof ctx === "object" ? ctx : {};
  const ingestEtl = noteIngestEtlFromLoopContext(ctx);
  const rcd = Object.prototype.hasOwnProperty.call(opts, "rcd") ? opts.rcd : rcdDescriptor.get?.();
  const lines = passportLines({
    prefix,
    referenced: lane?.referenced || null,
    lane,
    ingestEtl,
    staleMap: lastStaleMap(),
    firstTurn: pack.first_turn || null,
    rcd,
    rcdSite: pack.rcd_site || null,
    dsSource: pack.ds_source || null,
    generation: pack.generation || null,
  });
  if (host.isConnected === false) return null;
  return paintBidPassport(host, lines, { document: opts.document });
}

/**
 * Mount under Platform Command's presence host. `note()` paints for the live
 * bid; `clear()` names the Open door. Re-reads on the human pulse while visible.
 * @param {HTMLElement} host
 * @param {{ isVisible?: () => boolean }} [opts]
 */
export function attachBidPassport(host, opts = {}) {
  if (!host) return { note: () => {}, clear: () => {}, dispose: () => {} };
  paintBidPassportNoOpen(host);
  let active = false;
  // The open snapshot first (PHASE_40 §4): a pinned unapproved review is an open bid even before its
  // context carries Open stamps, so the passport never reads it as "No bid is Open".
  const prefix = () => {
    try {
      return commandFacePrefix(
        openSnapshotPrefix() || selectBidPrefix(),
        typeof opts.getPrefix === "function" ? opts.getPrefix() : "",
      );
    } catch {
      return typeof opts.getPrefix === "function" ? String(opts.getPrefix() || "").trim() : "";
    }
  };
  const refresh = () => {
    if (!active) return;
    void refreshBidPassport(host, { prefix: prefix(), gatewayJson: opts.gatewayJson });
  };
  const off = subscribeBidContext({
    isVisible: typeof opts.isVisible === "function" ? opts.isVisible : () => active,
    refresh,
    also: ["ingest:row_added", "decision:row_added", "stale_map:read"],
  });
  return {
    note() {
      active = true;
      refresh();
    },
    clear() {
      active = false;
      paintBidPassportNoOpen(host);
    },
    dispose() {
      active = false;
      clearBidPassport(host);
      try {
        off?.();
      } catch {
        /* best-effort */
      }
    },
  };
}

export default {
  BID_PASSPORT_FACE,
  BID_PASSPORT_ASKS,
  passportLines,
  paintBidPassport,
  paintBidPassportNoOpen,
  clearBidPassport,
  refreshBidPassport,
  attachBidPassport,
};
