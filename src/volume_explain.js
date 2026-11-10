/**
 * L7 — unread / stale / 0 on the volume say does · next · basis.
 * Pure. Every token is the mill's. Never a % or a sum. Never Fit 0.
 */
import { tr } from "./i18n.js";
import { clipVolumeReaderLine } from "./volume_reader.js";

export const EXPLAIN_ENVELOPE_UNREAD =
  "envelope unread — the IFC carries no dimensions — ask the designer for the Pset";
export const EXPLAIN_LENGTH_CONFLICT =
  "{note} — named human resolves which length governs";
export const EXPLAIN_LENGTH_ALIAS =
  "{note} — named human resolves the alias";
export const EXPLAIN_FORM_UNREAD =
  "Form unread — the IFC named no Form on this room — Open {place} (lab)";
export const EXPLAIN_FORM_NONE =
  "Form none — the mill read none on this room — nothing to place yet";
export const EXPLAIN_STALE = "{say} — {who} re-Accepts or Returns";
export const EXPLAIN_WHO_UNREAD = "who unread";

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

function _who(vol, tr_) {
  const pack = vol && vol.vendor_pack && typeof vol.vendor_pack === "object" ? vol.vendor_pack : {};
  const form = vol && vol.form && typeof vol.form === "object" ? vol.form : {};
  const who = _bit(pack.approves || form.approves);
  return who && who !== "0" ? who : tr_(EXPLAIN_WHO_UNREAD);
}

function _staleSay(vol) {
  const rec = vol && vol.vendor_delta && typeof vol.vendor_delta === "object" ? vol.vendor_delta : {};
  const rows = Array.isArray(rec.stale) ? rec.stale : [];
  for (const row of rows) {
    const say = _bit(row && row.say);
    if (say && !/%/.test(say)) return say;
    const sku = _bit(row && row.sku);
    if (sku && !/%/.test(sku)) return sku;
  }
  const pack = vol && vol.vendor_pack && typeof vol.vendor_pack === "object" ? vol.vendor_pack : {};
  const packRows = Array.isArray(pack.rows) ? pack.rows : [];
  for (const row of packRows) {
    const say = _bit(row && row.stale);
    if (say && !/%/.test(say)) return say;
  }
  return "";
}

/**
 * @param {object|null|undefined} state GET /v1/runtime/state
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function volumeExplainLine(state, tr_ = tr) {
  const vol = _volumes(state);
  const node = _kingNode(vol);
  if (!node) return "";
  const stale = _staleSay(vol);
  if (stale) {
    return clipVolumeReaderLine(_fill(tr_(EXPLAIN_STALE), { say: stale, who: _who(vol, tr_) }), tr_);
  }
  const env = node.envelope && typeof node.envelope === "object" ? node.envelope : null;
  if (env && env.kind === "conflict") {
    const note = _bit(env.note);
    if (note) {
      return clipVolumeReaderLine(_fill(tr_(EXPLAIN_LENGTH_CONFLICT), { note }), tr_);
    }
  }
  if (env && env.present && _bit(env.alias)) {
    return clipVolumeReaderLine(
      _fill(tr_(EXPLAIN_LENGTH_ALIAS), { note: _bit(env.alias) }),
      tr_,
    );
  }
  if (!env || !env.present) {
    return clipVolumeReaderLine(tr_(EXPLAIN_ENVELOPE_UNREAD), tr_);
  }
  const leftover = node.leftover && typeof node.leftover === "object" ? node.leftover : null;
  const form = leftover ? leftover.form : null;
  const place = _bit(node.name);
  if (form == null || form === "") {
    return clipVolumeReaderLine(_fill(tr_(EXPLAIN_FORM_UNREAD), { place }), tr_);
  }
  if (_bit(form) === "0") {
    return clipVolumeReaderLine(tr_(EXPLAIN_FORM_NONE), tr_);
  }
  return "";
}

export default { volumeExplainLine, EXPLAIN_ENVELOPE_UNREAD, EXPLAIN_LENGTH_CONFLICT, EXPLAIN_STALE };
