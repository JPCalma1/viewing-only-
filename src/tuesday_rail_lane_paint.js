import { owningBidApiPrefix } from "./bid_api_prefix.js";
import { isBidBoundPrefix } from "./bid_prefix.js";
/**
 * After Tuesday rail refresh, name Feed · RCD · Return on the Bind line
 * and data-lane on each Files row. import() from refreshTuesdayRail —
 * not on the entry graph. Filename is never a lane. Unnamed omits.
 */
import { laneBits } from "./circuit_bind_reading.js";

export const BIND_LANES_ATTR = "data-bind-lanes";
export const FILE_LANE_ATTR = "data-lane";

function fileBase(name) {
  const n = String(name || "").trim();
  if (!n || n === "0") return "";
  const base = n.split("/").pop() || n;
  return base === "0" ? "" : base;
}

/** Attribute walk — filename may contain `+` (ID-201+ID-601). CSS querySelector is not a lane. */
function fileCell(el, name) {
  if (!el?.querySelectorAll) return null;
  const want = fileBase(name);
  if (!want) return null;
  for (const node of el.querySelectorAll("[data-file]")) {
    if (fileBase(node.getAttribute("data-file")) === want) return node;
  }
  return null;
}

export function bindLanesLine(namesDoor) {
  const bits = laneBits(namesDoor);
  return bits.join(" · ");
}

export function paintTuesdayBindLanes(doc, namesDoor) {
  const bind = doc?.querySelector?.('[data-tuesday-step="bind"]');
  if (!bind) return null;
  const line = bindLanesLine(namesDoor);
  if (!line) {
    bind.removeAttribute(BIND_LANES_ATTR);
    return bind;
  }
  bind.setAttribute(BIND_LANES_ATTR, line);
  return bind;
}

export function paintTuesdayFileLanes(host, items, opts = {}) {
  const doc = opts.document || host?.ownerDocument || (typeof document !== "undefined" ? document : null);
  let el = host;
  if (!el && doc) {
    el = doc.querySelector("[data-role='tuesday-files-join']");
    if (!el) {
      el = doc.createElement("section");
      el.setAttribute("data-role", "tuesday-files-join");
      (opts.mount || doc.body).appendChild(el);
    }
  }
  if (!el?.querySelectorAll) return el;
  for (const node of el.querySelectorAll(`[${FILE_LANE_ATTR}]`)) {
    node.removeAttribute(FILE_LANE_ATTR);
  }
  const rows = Array.isArray(items) ? items : [];
  for (const it of rows) {
    const name = fileBase(it && it.name);
    if (!name) continue;
    let cell = fileCell(el, name);
    if (!cell) {
      cell = (doc || el.ownerDocument).createElement("span");
      cell.setAttribute("data-file", name);
      cell.setAttribute("data-lane-created", "1");
      el.appendChild(cell);
    }
    const lane = String(it.lane || "").trim();
    if (!lane || lane === "0") cell.removeAttribute(FILE_LANE_ATTR);
    else cell.setAttribute(FILE_LANE_ATTR, lane);
  }
  return el;
}

let _laneEpoch = 0;
let _paintedBid = "";

function clearRailLanes(doc, rail) {
  _paintedBid = "";
  paintTuesdayBindLanes(doc, null);
  const files = doc?.querySelector?.("[data-role='tuesday-files-join']") || rail;
  if (files?.querySelectorAll) {
    for (const node of files.querySelectorAll("[data-lane-created]")) {
      node.remove();
    }
    for (const node of files.querySelectorAll(`[${FILE_LANE_ATTR}]`)) {
      node.removeAttribute(FILE_LANE_ATTR);
    }
  }
}

async function _gatewayJson(path, opts = {}, getOpenBid = "") {
  if (typeof opts.gatewayJson === "function") return opts.gatewayJson(path);
  const { gatewayJson } = await import("./gateway/client.js");
  return gatewayJson(path, {}, { getOpenBid: opts.getOpenBid || getOpenBid, panel: "tuesday_rail" });
}

export async function paintRailLanes(rail, prefix, opts = {}) {
  const doc = opts.document || rail?.ownerDocument;
  if (!doc?.querySelector) return null;
  const mine = ++_laneEpoch;
  const pfx = owningBidApiPrefix(prefix);
  const bound = isBidBoundPrefix(pfx);
  if (!bound || (_paintedBid && _paintedBid !== pfx)) {
    clearRailLanes(doc, rail);
  }
  const { isBidMoved } = await import("./gateway/client.js");
  const nowOpen = () =>
    typeof opts.getOpenBid === "function" ? owningBidApiPrefix(opts.getOpenBid()) : pfx;
  const onMoved = () => {
    if (mine !== _laneEpoch) return null;
    clearRailLanes(doc, rail);
    const next = nowOpen();
    if (next && next !== pfx && isBidBoundPrefix(next)) {
      return paintRailLanes(rail, next, opts);
    }
    return null;
  };
  let namesDoor = opts.namesDoor && typeof opts.namesDoor === "object" ? opts.namesDoor : null;
  let items = Array.isArray(opts.items) ? opts.items : null;
  if (bound && !namesDoor) {
    try {
      const body = await _gatewayJson(`/v1/runtime/state?prefix=${encodeURIComponent(pfx)}`, opts, pfx);
      if (body?.namesDoor && typeof body.namesDoor === "object") namesDoor = body.namesDoor;
    } catch (err) {
      if (isBidMoved(err)) return onMoved();
      /* GET unread — Bind line stays unnamed */
    }
  }
  if (bound && !items) {
    try {
      const man = await _gatewayJson(`/v1/bids/${encodeURIComponent(pfx)}/sharepoint/pulled-manifest`, opts, pfx);
      items = Array.isArray(man?.items) ? man.items : [];
    } catch (err) {
      if (isBidMoved(err)) return onMoved();
      items = [];
    }
  }
  if (mine !== _laneEpoch) return null;
  if (nowOpen() !== pfx) {
    return onMoved();
  }
  clearRailLanes(doc, rail);
  _paintedBid = pfx;
  paintTuesdayBindLanes(doc, namesDoor);
  const files = doc.querySelector("[data-role='tuesday-files-join']") || rail;
  if (Array.isArray(items)) paintTuesdayFileLanes(files, items, { document: doc });
  return { namesDoor, items };
}

export default {
  BIND_LANES_ATTR,
  FILE_LANE_ATTR,
  bindLanesLine,
  paintTuesdayBindLanes,
  paintTuesdayFileLanes,
  paintRailLanes,
};
