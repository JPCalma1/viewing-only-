/**
 * L4 — yellow What's next names the place and the person from mill volume + rail.
 * Pure. Never a count, never a %. tuesday_rail_gps.js reads this leaf.
 */
import { tr } from "./i18n.js";
import { volumeLinkAsked, volumeLinkNode } from "./volume_link.js";

export const GPS_OPEN_PLACE = "Open {place}";
export const GPS_DECIDE_CODE = "Decide {code} on {place}";
export const GPS_DECIDE_PLACE = "Decide on {place}";
export const GPS_APPROVE_WHO = "Approve is {who}'s";
export const GPS_APPROVE_UNREAD = "Approve is unread";
export const GPS_SEE_MOVED = "See what moved on {place}";

function _bit(value) {
  return String(value ?? "").trim();
}

function _fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => _bit(vars[key]));
}

function _volumes(state) {
  if (!state || typeof state !== "object") return null;
  const catchBlock = state.catch && typeof state.catch === "object" ? state.catch : null;
  if (catchBlock && catchBlock.volumes && typeof catchBlock.volumes === "object") {
    return catchBlock.volumes;
  }
  if (state.volumes && typeof state.volumes === "object") return state.volumes;
  return null;
}

function _kingNode(vol) {
  const nodes = vol && Array.isArray(vol.nodes) ? vol.nodes : [];
  const named = nodes.find((n) => _bit(n && n.name).toUpperCase() === "GUESTROOM KING");
  if (named) return named;
  const room = nodes.find((n) => _bit(n && n.kind) === "room" && _bit(n && n.name));
  return room || null;
}

function _place(state) {
  const name = _bit(_kingNode(_volumes(state))?.name);
  if (!name || /%/.test(name)) return "";
  return name;
}

function _formCode(state) {
  const node = _kingNode(_volumes(state));
  const seen = [];
  const add = (raw) => {
    const token = _bit(raw);
    if (!token || seen.includes(token)) return;
    seen.push(token);
  };
  const keys = Array.isArray(node && node.vendor_key) ? node.vendor_key : [];
  for (const key of keys) {
    if (_bit(key && key.modality) === "form") add(key && key.code);
  }
  if (Array.isArray(node && node.forms)) {
    for (const row of node.forms) add(row && row.code);
  }
  return seen[0] || "";
}

function _asOf(state) {
  const catchBlock = state && state.catch && typeof state.catch === "object" ? state.catch : null;
  const vol = _volumes(state);
  const issue = catchBlock && catchBlock.issue && typeof catchBlock.issue === "object"
    ? catchBlock.issue
    : vol && vol.issue && typeof vol.issue === "object"
      ? vol.issue
      : null;
  return _bit(issue && issue.as_of);
}

function _revB(state) {
  return /^Rev B\b/i.test(_asOf(state));
}

function _step(payload, id) {
  const steps = payload && Array.isArray(payload.steps) ? payload.steps : [];
  return steps.find((s) => s && s.id === id) || {};
}

function _ready(payload, id) {
  return _bit(_step(payload, id).state) === "ready";
}

function _has(payload, id) {
  return _bit(_step(payload, id).id) === id;
}

function _approves(payload, state) {
  const decide = _step(payload, "decide");
  const form = decide.form_decide && typeof decide.form_decide === "object" ? decide.form_decide : {};
  const vendor = decide.vendor_decide && typeof decide.vendor_decide === "object"
    ? decide.vendor_decide
    : {};
  const boq = decide.boq_decide && typeof decide.boq_decide === "object" ? decide.boq_decide : {};
  const fromDecide = _bit(form.approves || vendor.approves || boq.approves || decide.approves);
  if (fromDecide && fromDecide !== "0") return fromDecide;
  const vol = _volumes(state);
  const pack = vol && vol.vendor_pack && typeof vol.vendor_pack === "object" ? vol.vendor_pack : {};
  const rec = vol && vol.form && typeof vol.form === "object" ? vol.form : {};
  const who = _bit(pack.approves || rec.approves);
  return who && who !== "0" ? who : "";
}

function _move(move, panelId, reason, label) {
  return { move, panelId, label, reason };
}

/**
 * One yellow next from mill volume + rail steps. No named place → null
 * (tuesday_rail_gps keeps Catch / Approve / Open). WELL 12: earlier verb wins
 * (Pull before Open before Decide before Return). Rev B is after Decide.
 * @param {object|null|undefined} payload Tuesday rail GET
 * @param {object|null|undefined} state GET /v1/runtime/state
 * @param {(s: string) => string} [tr_]
 * @returns {{ move: string, panelId: string, label: string, reason: string }|null}
 */
export function volumeGpsNext(payload, state, tr_ = tr) {
  const asked = volumeLinkAsked(payload && payload.search);
  if (asked && !volumeLinkNode(state, asked)) return null;
  const place = _place(state);
  if (!place) return null;
  if (_has(payload, "pull") && !_ready(payload, "pull")) return null;
  if (!_ready(payload, "open")) {
    return _move("open", "versions", "open", _fill(tr_(GPS_OPEN_PLACE), { place }));
  }
  if (!_ready(payload, "decide")) {
    const code = _formCode(state);
    const label = code
      ? _fill(tr_(GPS_DECIDE_CODE), { code, place })
      : _fill(tr_(GPS_DECIDE_PLACE), { place });
    return _move("decide", "decision_space", "decide", label);
  }
  if (_revB(state)) {
    return _move("see", "versions", "rev", _fill(tr_(GPS_SEE_MOVED), { place }));
  }
  const who = _approves(payload, state);
  const label = who ? _fill(tr_(GPS_APPROVE_WHO), { who }) : tr_(GPS_APPROVE_UNREAD);
  return _move("approve", "decision_space", "ticket", label);
}

export default {
  GPS_OPEN_PLACE,
  GPS_DECIDE_CODE,
  GPS_APPROVE_WHO,
  GPS_SEE_MOVED,
  volumeGpsNext,
};
