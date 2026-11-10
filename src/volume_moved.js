/**
 * L10 — after Rev B the thread says what moved. Pure.
 * place · parameter · from → to · as of. Every token is the mill's.
 */
import { tr } from "./i18n.js";

export const MOVED_LINE = "{place} (lab) · {parameter} {from} → {to} · as of {rev}";
export const VOLUME_MOVED_MAX = 160;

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
  return nodes.find((n) => _bit(n && n.kind) === "room" && _bit(n && n.name)) || null;
}

function _asOf(state, vol, move) {
  const catchBlock = state && state.catch && typeof state.catch === "object" ? state.catch : null;
  const issue = catchBlock && catchBlock.issue && typeof catchBlock.issue === "object"
    ? catchBlock.issue
    : vol && vol.issue && typeof vol.issue === "object"
      ? vol.issue
      : {};
  const delta = vol && vol.vendor_delta && typeof vol.vendor_delta === "object" ? vol.vendor_delta : {};
  return _bit(move && move.as_of) || _bit(delta.as_of) || _bit(issue.as_of);
}

function _firstMove(vol) {
  const delta = vol && vol.vendor_delta && typeof vol.vendor_delta === "object" ? vol.vendor_delta : {};
  const rows = Array.isArray(delta.moves) ? delta.moves : [];
  for (const row of rows) {
    if (_bit(row && row.from) && _bit(row && row.to) && _bit(row && row.parameter) && !/%/.test(_bit(row.from))) {
      return row;
    }
  }
  const node = _kingNode(vol);
  const rec = node && node.delta && typeof node.delta === "object" ? node.delta : {};
  const changed = Array.isArray(rec.changed) ? rec.changed : [];
  for (const row of changed) {
    if (_bit(row && row.from) && _bit(row && row.to) && _bit(row && row.parameter) && !/%/.test(_bit(row.from))) {
      return row;
    }
  }
  return null;
}

/**
 * @param {object|null|undefined} state
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function volumeMovedLine(state, tr_ = tr) {
  const vol = _volumes(state);
  const move = _firstMove(vol);
  if (!move) return "";
  const place = _bit(move.place) || _bit(_kingNode(vol) && _kingNode(vol).name);
  const rev = _asOf(state, vol, move);
  if (!place || !rev || /%/.test(place) || /%/.test(rev)) return "";
  const line = _fill(tr_(MOVED_LINE), {
    place,
    parameter: _bit(move.parameter),
    from: _bit(move.from),
    to: _bit(move.to),
    rev,
  });
  if (/%/.test(line) || line.length > VOLUME_MOVED_MAX) return "";
  return line;
}

export default { volumeMovedLine, MOVED_LINE };
