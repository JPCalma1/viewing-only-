/**
 * CATCH JOIN — trigger · leftover · catch as-of next to the receipt.
 * Same μ on Tuesday rail · Command · Bid Review. Absent stays absent.
 */
import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { explainAction } from "./action_explain.js";
import { fetchRuntimeState, lastRuntimeState } from "./runtime_state_face.js";
import { paintJoinVolume } from "./tuesday_rail_join_volume.js";

export const TUESDAY_RAIL_CATCH_JOIN_ID = "luxon-tuesday-rail-catch-join";
export const TUESDAY_RAIL_CATCH_JOIN_ROLE = "tuesday-rail-catch-join";
export const COMMAND_CATCH_JOIN_ID = "luxon-command-catch-join";
export const BID_REVIEW_CATCH_JOIN_ID = "luxon-bid-review-catch-join";
export const CATCH_JOIN_ATTR = "data-catch-join";
export const CATCH_MISMATCH_LINE = "catch mismatch";

/** Last bits the Tuesday receipt painted. Other faces compare to this. */
let _railCatchBits = null;

export function lastRailCatchBits() {
  return _railCatchBits;
}

export function rememberRailCatchBits(bits) {
  _railCatchBits = bits && typeof bits === "object"
    ? { trigger: bits.trigger, leftover: bits.leftover, asOf: bits.asOf, door: bits.door }
    : null;
}

/**
 * @param {object|null|undefined} state GET /v1/runtime/state mapped face
 * @returns {{ trigger: string, leftover: number, asOf: string, door: "decision_space"|"versions" }|null}
 */
export function catchJoinBits(state) {
  if (!state || typeof state !== "object") return null;
  const block = state.catch && typeof state.catch === "object" ? state.catch : null;
  if (!block || !block.present) return null;
  const tickets = state.tickets && typeof state.tickets === "object" ? state.tickets : {};
  const items = Array.isArray(tickets.open_items) ? tickets.open_items : [];
  const first = items[0] && typeof items[0] === "object" ? items[0] : {};
  const runs = state.runs && typeof state.runs === "object" ? state.runs : {};
  const trigger = String(first.trigger || tickets.trigger || runs.trigger || "").trim();
  const packets = Array.isArray(block.packets) ? block.packets.filter((p) => p && typeof p === "object") : [];
  const roomLess = Number(block.room_less_finishes);
  let leftover = packets.length;
  if (!leftover && Number.isFinite(roomLess) && roomLess > 0) leftover = roomLess;
  const asOf = String(state.asOf || "").trim();
  return {
    trigger,
    leftover,
    asOf,
    door: packets.length ? "decision_space" : "versions",
  };
}

/**
 * @param {object|null|undefined} state
 * @param {(s: string) => string} [tr_]
 */
export function catchJoinLine(state, tr_ = (s) => s) {
  const bits = catchJoinBits(state);
  if (!bits) return "";
  const parts = [];
  if (bits.trigger) parts.push(`${tr_("trigger")} ${bits.trigger}`);
  if (bits.leftover) parts.push(`${bits.leftover} ${tr_("leftover")}`);
  if (bits.asOf) parts.push(`${tr_("catch as of")} ${bits.asOf}`);
  return parts.join(" · ");
}

/**
 * Named when this face disagrees with the Tuesday receipt. Absent rail is not a miss.
 * @param {{ trigger?: string, leftover?: number, asOf?: string }|null|undefined} faceBits
 * @param {{ trigger?: string, leftover?: number, asOf?: string }|null|undefined} railBits
 */
export function catchJoinMismatch(faceBits, railBits) {
  if (!railBits) return "";
  if (!faceBits) return CATCH_MISMATCH_LINE;
  if (
    String(faceBits.trigger || "") !== String(railBits.trigger || "") ||
    Number(faceBits.leftover || 0) !== Number(railBits.leftover || 0) ||
    String(faceBits.asOf || "") !== String(railBits.asOf || "")
  ) {
    return CATCH_MISMATCH_LINE;
  }
  return "";
}

/**
 * Same join on rail / Command / Bid Review. Does not invent packets.
 * @param {HTMLElement|null|undefined} host
 * @param {object|null|undefined} state
 * @param {{ document?: Document, tr?: (s: string) => string, id?: string, role?: string, rememberRail?: boolean, railBits?: object|null }} [opts]
 */
export function paintCatchJoinOn(host, state, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument;
  if (!doc?.createElement) return null;
  const t = typeof opts.tr === "function" ? opts.tr : tr;
  const id = String(opts.id || TUESDAY_RAIL_CATCH_JOIN_ID);
  const role = String(opts.role || TUESDAY_RAIL_CATCH_JOIN_ROLE);
  const bits = catchJoinBits(state);
  if (opts.rememberRail) rememberRailCatchBits(bits);
  const railBits = opts.rememberRail
    ? bits
    : (opts.railBits !== undefined ? opts.railBits : lastRailCatchBits());
  const mismatch = opts.rememberRail ? "" : catchJoinMismatch(bits, railBits);
  let join = doc.getElementById(id);
  if (!bits && !mismatch) {
    join?.remove();
    const joinEl = paintJoinVolume(host, state, { document: doc });
    void import("./tuesday_rail_form_paint.js").then((m) => {
      const vol = state && state.catch && state.catch.volumes ? state.catch.volumes : null;
      m.paintVolumeFormQuote(joinEl, vol, "join");
    });
    void import("./tuesday_rail_boq_pack_paint.js").then((m) => {
      const vol = state && state.catch && state.catch.volumes ? state.catch.volumes : null;
      m.paintVolumeBoqPack(joinEl, vol, "join");
    });
    void import("./tuesday_rail_vendor_pack_paint.js").then((m) => {
      const vol = state && state.catch && state.catch.volumes ? state.catch.volumes : null;
      m.paintVolumeVendorPack(joinEl, vol, "join");
    });
    return null;
  }
  if (!join) {
    join = doc.createElement("div");
    join.id = id;
    join.setAttribute("data-role", role);
    join.setAttribute(CATCH_JOIN_ATTR, "1");
    host.appendChild(join);
  }
  join.style.cssText =
    "pointer-events:auto;margin-top:2px;font-size:var(--lux-fs-xs, 0.8rem);line-height:1.3;display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:center";
  join.replaceChildren();
  const line = bits ? catchJoinLine(state, t) : "";
  if (line) {
    const span = doc.createElement("span");
    span.setAttribute("data-catch-join-line", "1");
    span.textContent = line;
    join.appendChild(span);
  }
  if (mismatch) {
    const miss = doc.createElement("span");
    miss.setAttribute("data-catch-mismatch", "1");
    miss.textContent = t(mismatch);
    join.appendChild(miss);
    join.dataset.catchMismatch = "1";
  } else {
    delete join.dataset.catchMismatch;
  }
  join.title = explainAction("catch_join");
  const door = bits ? bits.door : "versions";
  join.dataset.catchDoor = door;
  if (bits?.trigger) join.dataset.catchTrigger = bits.trigger;
  else delete join.dataset.catchTrigger;
  if (bits?.leftover) join.dataset.catchLeftover = String(bits.leftover);
  else delete join.dataset.catchLeftover;
  if (bits?.asOf) join.dataset.catchAsOf = bits.asOf;
  else delete join.dataset.catchAsOf;
  const label = door === "decision_space" ? t("Open Decision Space →") : t("Open Versions →");
  join.appendChild(pathwayButton(label, { id: door }, { document: doc }));
  const joinEl = paintJoinVolume(host, state, { document: doc });
  void import("./tuesday_rail_form_paint.js").then((m) => {
    const vol = state && state.catch && state.catch.volumes ? state.catch.volumes : null;
    m.paintVolumeFormQuote(joinEl, vol, "join");
  });
  void import("./tuesday_rail_boq_pack_paint.js").then((m) => {
    const vol = state && state.catch && state.catch.volumes ? state.catch.volumes : null;
    m.paintVolumeBoqPack(joinEl, vol, "join");
  });
  void import("./tuesday_rail_vendor_pack_paint.js").then((m) => {
    const vol = state && state.catch && state.catch.volumes ? state.catch.volumes : null;
    m.paintVolumeVendorPack(joinEl, vol, "join");
  });
  return join;
}

/**
 * Sibling of the Tuesday receipt sentence. Remembers bits for Command / Bid Review.
 */
export function paintCatchJoinNextTo(host, state, opts = {}) {
  return paintCatchJoinOn(host, state, {
    ...opts,
    id: TUESDAY_RAIL_CATCH_JOIN_ID,
    role: TUESDAY_RAIL_CATCH_JOIN_ROLE,
    rememberRail: true,
  });
}

/** GET /v1/runtime/state then paint. Empty prefix uses last state unless allowLast is false. */
export async function refreshCatchJoinOn(host, prefix, opts = {}) {
  if (!host) return null;
  const pfx = String(prefix || "").trim();
  const fetched = pfx ? await fetchRuntimeState(pfx, opts) : null;
  if (typeof opts.stillCurrent === "function" && !opts.stillCurrent()) {
    return null;
  }
  const state = fetched || (opts.allowLast === false ? null : lastRuntimeState());
  return paintCatchJoinOn(host, state, opts);
}
