/**
 * WELL 8 — stale Accept on the thread names who · when · what moved. Pure.
 * Never "stale" alone. Never a % or a sum.
 */
import { tr } from "./i18n.js";
import { clipVolumeReaderLine } from "./volume_reader.js";

export const STALE_LINE = "{place} (lab) · {moved} — {who} · as of {when}";
export const STALE_WHO_UNREAD = "who not read";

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

function _kingName(vol) {
  const nodes = vol && Array.isArray(vol.nodes) ? vol.nodes : [];
  const named = nodes.find((n) => _bit(n && n.name).toUpperCase() === "GUESTROOM KING");
  if (named) return _bit(named.name);
  const room = nodes.find((n) => _bit(n && n.kind) === "room" && _bit(n && n.name));
  return room ? _bit(room.name) : "";
}

function _staleRow(vol) {
  const rec = vol && vol.vendor_delta && typeof vol.vendor_delta === "object" ? vol.vendor_delta : {};
  const rows = Array.isArray(rec.stale) ? rec.stale : [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const moved = _bit(row.say) || _bit(row.sku);
    if (moved && moved.toLowerCase() !== "stale" && !/%/.test(moved)) return { row, moved };
  }
  const pack = vol && vol.vendor_pack && typeof vol.vendor_pack === "object" ? vol.vendor_pack : {};
  const accepted = Array.isArray(pack.accepted) ? pack.accepted : [];
  for (const row of accepted) {
    const moved = _bit(row && row.stale);
    if (moved && moved.toLowerCase() !== "stale" && !/%/.test(moved)) return { row, moved };
  }
  return null;
}

function _who(vol, tr_) {
  const pack = vol && vol.vendor_pack && typeof vol.vendor_pack === "object" ? vol.vendor_pack : {};
  const who = _bit(pack.approves);
  if (who && who !== "0" && who.toLowerCase() !== "stale") return who;
  return tr_(STALE_WHO_UNREAD);
}

function _when(state, vol) {
  const catchBlock = state && state.catch && typeof state.catch === "object" ? state.catch : null;
  const issue = catchBlock && catchBlock.issue && typeof catchBlock.issue === "object"
    ? catchBlock.issue
    : {};
  const rec = vol && vol.vendor_delta && typeof vol.vendor_delta === "object" ? vol.vendor_delta : {};
  return _bit(rec.as_of) || _bit(issue.as_of);
}

/**
 * @param {object|null|undefined} state
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function volumeStaleLine(state, tr_ = tr) {
  const vol = _volumes(state);
  const hit = _staleRow(vol);
  if (!hit) return "";
  const place = _bit(hit.row.place) || _kingName(vol);
  const when = _when(state, vol);
  const who = _who(vol, tr_);
  if (!place || !when || /%/.test(place) || /%/.test(when)) return "";
  const line = _fill(tr_(STALE_LINE), { place, moved: hit.moved, who, when });
  if (/%/.test(line) || line.toLowerCase() === "stale") return "";
  return clipVolumeReaderLine(line, tr_);
}

export default { volumeStaleLine, STALE_LINE };
