/**
 * L5 — one See sentence on the exact xeokit hit. Look-only. Never a chip wall.
 * Pure. Every count is the mill's. tuesday HUD reads this leaf.
 */
import { tr } from "./i18n.js";
import { clipVolumeReaderLine } from "./volume_reader.js";

export const HIT_FORM = "Form";
export const HIT_FORMLESS = "Formless";
export const HIT_FIX = "Fix";
export const HIT_NOT_PLACED = "{kind} {n} not yet placed";
export const HIT_TAKEOFF = "{n} (takeoff {rev})";
export const HIT_TAKEOFF_UNREAD = "{n} (takeoff unread)";
export const HIT_SKUS = "{n} lab SKUs, {fits} fits";
export const HIT_SKUS_NONE = "{n} lab SKUs";
export const HIT_APPROVE_WHO = "Approve pending — {who}";
export const HIT_APPROVE_UNREAD = "Approve pending — unread";

function _bit(value) {
  return String(value ?? "").trim();
}

function _fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => _bit(vars[key]));
}

function _node(vol) {
  const nodes = vol && Array.isArray(vol.nodes) ? vol.nodes : [];
  const named = nodes.find((n) => _bit(n && n.name).toUpperCase() === "GUESTROOM KING");
  if (named) return named;
  return nodes.find((n) => _bit(n && n.kind) === "room" && _bit(n && n.name)) || nodes[0] || null;
}

function _formName(node) {
  const forms = Array.isArray(node && node.forms) ? node.forms : [];
  for (const row of forms) {
    const name = _bit(row && (row.name || row.code));
    if (name && !/%/.test(name)) return name;
  }
  const keys = Array.isArray(node && node.vendor_key) ? node.vendor_key : [];
  for (const key of keys) {
    if (_bit(key && key.modality) === "form") {
      const code = _bit(key && key.code);
      if (code) return code;
    }
  }
  return "";
}

function _modality(node, leftover) {
  if (_formName(node) || (leftover.form != null && leftover.form !== "")) return HIT_FORM;
  if (leftover.formless != null && leftover.formless !== "") return HIT_FORMLESS;
  if (leftover.fix != null && leftover.fix !== "") return HIT_FIX;
  return "";
}

function _asOf(vol) {
  const issue = vol && vol.issue && typeof vol.issue === "object" ? vol.issue : null;
  return _bit(issue && issue.as_of);
}

function _takeoff(node, vol, tr_) {
  const boq = node && node.boq && typeof node.boq === "object" ? node.boq : null;
  if (!boq || boq.lines == null || boq.lines === "") return "";
  const n = _bit(boq.lines);
  if (n === "0") return "";
  const rev = _asOf(vol);
  if (rev) return _fill(tr_(HIT_TAKEOFF), { n, rev });
  return _fill(tr_(HIT_TAKEOFF_UNREAD), { n });
}

function _skus(node, tr_) {
  const vendor = node && node.vendor && typeof node.vendor === "object" ? node.vendor : null;
  const rows = vendor && Array.isArray(vendor.rows) ? vendor.rows : [];
  for (const row of rows) {
    if (!row || row.skus == null || row.skus === "" || _bit(row.skus) === "0") continue;
    const n = _bit(row.skus);
    const fits = _bit(row.fits);
    if (fits && fits !== "0") return _fill(tr_(HIT_SKUS), { n, fits });
    return _fill(tr_(HIT_SKUS_NONE), { n });
  }
  return "";
}

function _approve(vol, tr_) {
  const pack = vol && vol.vendor_pack && typeof vol.vendor_pack === "object" ? vol.vendor_pack : {};
  const form = vol && vol.form && typeof vol.form === "object" ? vol.form : {};
  const who = _bit(pack.approves || form.approves);
  if (who && who !== "0") return _fill(tr_(HIT_APPROVE_WHO), { who });
  return tr_(HIT_APPROVE_UNREAD);
}

/**
 * @param {object|null|undefined} volumes GET catch.volumes
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function volumeHitLine(volumes, tr_ = tr) {
  const vol = volumes && typeof volumes === "object" ? volumes : null;
  const node = _node(vol);
  const place = _bit(node && node.name);
  if (!place || /%/.test(place)) return "";
  const leftover = node.leftover && typeof node.leftover === "object" ? node.leftover : {};
  const name = _formName(node);
  const kind = _modality(node, leftover);
  const bits = [];
  if (name) bits.push(name);
  else if (kind && leftover[kind.toLowerCase()] != null && leftover[kind.toLowerCase()] !== "") {
    bits.push(_fill(tr_(HIT_NOT_PLACED), { kind, n: _bit(leftover[kind.toLowerCase()]) }));
  } else if (kind) bits.push(kind);
  else bits.push(`${place} (lab)`);
  if (name && kind) bits.push(kind);
  const takeoff = _takeoff(node, vol, tr_);
  if (takeoff) bits.push(takeoff);
  const skus = _skus(node, tr_);
  if (skus) bits.push(skus);
  bits.push(_approve(vol, tr_));
  return clipVolumeReaderLine(bits.join(" · "), tr_);
}

export default { volumeHitLine };
