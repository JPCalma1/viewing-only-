/**
 * L2 — one volume sentence from GET catch.volumes.nodes[KING].
 * Pure. Every count is the mill's. Unread says unread. Never a % or a sum.
 */
import { tr } from "./i18n.js";
import { volumeForbidLine } from "./volume_forbid.js";
import { volumeMovedLine } from "./volume_moved.js";
import { volumeStaleLine } from "./volume_stale.js";
import { volumeTruthLine } from "./volume_truth.js";

export const VOLUME_READER_MAX = 160;
export const VOLUME_MORE = "more";
export const VOLUME_LINE_NO_PLACE = "No room named — a BOQ is not a room (lab)";
export const VOLUME_TYPICAL = "typical of {n} rooms — counts are per room";
export const VOLUME_TYPICAL_UNREAD = "typical not read";
export const VOLUME_FORM_UNREAD = "Form not read";
export const VOLUME_FORM_NONE = "Form none";
export const VOLUME_FORMLESS_UNREAD = "Formless not read";
export const VOLUME_FORMLESS_NONE = "Formless none";
export const VOLUME_TAKEOFF_UNREAD = "takeoff not read";
export const VOLUME_TAKEOFF_NONE = "takeoff none";
export const VOLUME_TAKEOFF_LINES = "{n} takeoff lines";
export const VOLUME_SKUS_UNREAD = "SKUs not read";
export const VOLUME_SKUS_NONE = "SKUs none";
export const VOLUME_SKUS_ON = "{n} lab SKUs on {code}";
export const VOLUME_FITS = "{n} fits";
export const VOLUME_APPROVE_NONE = "Approve: none yet";
export const VOLUME_APPROVE_N = "Approve: {n}";
export const VOLUME_AS_OF = "as of {rev}";
export const VOLUME_AS_OF_UNREAD = "as of not read";
export const FACE_FORM_UNREAD = "Form not yet placed";
export const FACE_NOT_PLACED = "{kind} {n} not yet placed";
export const FACE_STILL_MISSING = "still missing";
export const FACE_READ = "read";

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
  if (Array.isArray(state.nodes)) return state;
  return null;
}

function _kingNode(vol) {
  const nodes = vol && Array.isArray(vol.nodes) ? vol.nodes : [];
  const named = nodes.find((n) => _bit(n && n.name).toUpperCase() === "GUESTROOM KING");
  if (named) return named;
  const room = nodes.find((n) => _bit(n && n.kind) === "room" && _bit(n && n.name));
  return room || null;
}

function _codes(node, modality) {
  const out = [];
  const seen = new Set();
  const add = (raw) => {
    const token = _bit(raw);
    if (!token || seen.has(token)) return;
    seen.add(token);
    out.push(token);
  };
  const keys = Array.isArray(node && node.vendor_key) ? node.vendor_key : [];
  for (const key of keys) {
    if (_bit(key && key.modality) === modality) add(key && key.code);
  }
  const rows = modality === "form" ? node && node.forms : node && node.formless;
  if (Array.isArray(rows)) {
    for (const row of rows) add(row && row.code);
  }
  if (modality === "formless" && node && node.surfaces && typeof node.surfaces === "object") {
    for (const value of Object.values(node.surfaces)) add(value);
  }
  return out;
}

function _leftoverBit(leftover, key, unreadKey, noneKey, tr_) {
  if (!leftover || typeof leftover !== "object" || leftover[key] == null || leftover[key] === "") {
    return tr_(unreadKey);
  }
  const n = _bit(leftover[key]);
  if (n === "0") return tr_(noneKey);
  return n;
}

function _fffBit(leftover, key, label, unreadKey, noneKey, codes, tr_) {
  const count = _leftoverBit(leftover, key, unreadKey, noneKey, tr_);
  if (count === tr_(unreadKey) || count === tr_(noneKey)) return count;
  const codeBit = codes.length ? ` (${codes.join(" · ")})` : "";
  return `${label} ${count}${codeBit}`;
}

function _takeoffBit(node, tr_) {
  const boq = node && node.boq && typeof node.boq === "object" ? node.boq : null;
  if (!boq || boq.lines == null || boq.lines === "") return tr_(VOLUME_TAKEOFF_UNREAD);
  const n = _bit(boq.lines);
  if (n === "0") return tr_(VOLUME_TAKEOFF_NONE);
  return _fill(tr_(VOLUME_TAKEOFF_LINES), { n });
}

function _skuBit(node, tr_, leftoverUnproven) {
  const vendor = node && node.vendor && typeof node.vendor === "object" ? node.vendor : null;
  if (!vendor) return tr_(VOLUME_SKUS_UNREAD);
  const rows = Array.isArray(vendor.rows) ? vendor.rows : [];
  const bits = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const code = _bit(row.code);
    if (!code) continue;
    if (row.skus == null || row.skus === "") {
      bits.push(`${code} · ${tr_(VOLUME_SKUS_UNREAD)}`);
      continue;
    }
    const n = _bit(row.skus);
    if (n === "0") {
      bits.push(`${code} · ${tr_(leftoverUnproven ? VOLUME_SKUS_UNREAD : VOLUME_SKUS_NONE)}`);
      continue;
    }
    const sku = _fill(tr_(VOLUME_SKUS_ON), { n, code });
    const fits = _bit(row.fits);
    if (fits && fits !== "0") bits.push(`${sku}, ${_fill(tr_(VOLUME_FITS), { n: fits })}`);
    else bits.push(sku);
  }
  return bits.length ? bits.join(" · ") : tr_(VOLUME_SKUS_UNREAD);
}

function _approveBit(vol, tr_) {
  const pack = vol && vol.vendor_pack && typeof vol.vendor_pack === "object" ? vol.vendor_pack : null;
  if (!pack || pack.accepted_n == null || pack.accepted_n === "") return tr_(VOLUME_APPROVE_NONE);
  const n = _bit(pack.accepted_n);
  if (n === "0") return tr_(VOLUME_APPROVE_NONE);
  return _fill(tr_(VOLUME_APPROVE_N), { n });
}

function _asOfBit(state, vol, tr_) {
  const catchBlock = state && state.catch && typeof state.catch === "object" ? state.catch : null;
  const issue = catchBlock && catchBlock.issue && typeof catchBlock.issue === "object"
    ? catchBlock.issue
    : vol && vol.issue && typeof vol.issue === "object"
      ? vol.issue
      : null;
  const rev = _bit(issue && issue.as_of);
  if (!rev) return tr_(VOLUME_AS_OF_UNREAD);
  return _fill(tr_(VOLUME_AS_OF), { rev });
}

function _typicalBit(node, tr_) {
  const env = node && node.envelope && typeof node.envelope === "object" ? node.envelope : null;
  const n = _bit(env && env.n);
  if (env && env.present && _bit(env.kind) === "typical" && n && n !== "0") {
    return _fill(tr_(VOLUME_TYPICAL), { n });
  }
  return tr_(VOLUME_TYPICAL_UNREAD);
}

/**
 * Reword a mill vol.line for the face. Counts stay. leftover / wants / dry leave.
 * Both languages via tr_. Never translates codes · places · numbers.
 * @param {string} line
 * @param {(s: string) => string} [tr_]
 */
export function volumeFaceLine(line, tr_ = tr) {
  return _bit(line)
    .replace(/\bleftover unread\b/gi, tr_(FACE_FORM_UNREAD))
    .replace(/\bleftover (Form|Formless|Fix) (\d+)\b/gi, (_, kind, n) =>
      _fill(tr_(FACE_NOT_PLACED), { kind, n }),
    )
    .replace(/\bleftover\s+/gi, "")
    .replace(/\bwants\b/gi, tr_(FACE_STILL_MISSING))
    .replace(/\bdry\b/gi, tr_(FACE_READ));
}

export function clipVolumeReaderLine(line, _tr_ = tr) {
  const said = _bit(line);
  if (said.length <= VOLUME_READER_MAX) return said;
  const keep = VOLUME_READER_MAX - VOLUME_MORE.length - 3;
  const bits = said.split(" · ");
  let clipped = "";
  for (const bit of bits) {
    const next = clipped ? `${clipped} · ${bit}` : bit;
    if (next.length > keep) break;
    clipped = next;
  }
  if (!clipped) clipped = said.slice(0, Math.max(0, keep)).trimEnd();
  return `${clipped} · ${VOLUME_MORE}`;
}

/**
 * @param {object|null|undefined} state GET /v1/runtime/state or catch.volumes
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function volumeReaderLine(state, tr_ = tr) {
  const vol = _volumes(state);
  const node = _kingNode(vol);
  const place = _bit(node && node.name);
  if (!place || /%/.test(place)) {
    return volumeTruthLine(volumeForbidLine(clipVolumeReaderLine(tr_(VOLUME_LINE_NO_PLACE), tr_)), state);
  }
  const leftover = node.leftover && typeof node.leftover === "object" ? node.leftover : null;
  const moved = volumeMovedLine(state, tr_);
  if (moved) return volumeTruthLine(volumeForbidLine(moved), state);
  const stale = volumeStaleLine(state, tr_);
  if (stale) return volumeTruthLine(volumeForbidLine(stale), state);
  const bits = [
    `${place} (lab)`,
    _typicalBit(node, tr_),
    _fffBit(leftover, "form", "Form", VOLUME_FORM_UNREAD, VOLUME_FORM_NONE, _codes(node, "form"), tr_),
    _fffBit(
      leftover,
      "formless",
      "Formless",
      VOLUME_FORMLESS_UNREAD,
      VOLUME_FORMLESS_NONE,
      _codes(node, "formless"),
      tr_,
    ),
    _takeoffBit(node, tr_),
    _skuBit(node, tr_, Boolean(vol && vol.vendor_match && vol.vendor_match.unproven)),
    _approveBit(vol, tr_),
    _asOfBit(state, vol, tr_),
  ];
  return volumeTruthLine(volumeForbidLine(clipVolumeReaderLine(bits.join(" · "), tr_)), state);
}

export default {
  VOLUME_READER_MAX,
  VOLUME_MORE,
  VOLUME_LINE_NO_PLACE,
  volumeReaderLine,
  volumeFaceLine,
  clipVolumeReaderLine,
};
