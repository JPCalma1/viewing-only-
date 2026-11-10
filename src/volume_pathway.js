/**
 * L8 — volume first-move doors as pathway rows. Pure.
 * Every mill first_move maps to a panel. Never a % or a sum.
 */
import { tr } from "./i18n.js";

export const PATH_FEED = "Feed → {place}";
export const PATH_CATALOG = "Catalog → {place}";
export const PATH_DECIDE = "Decide → {place}";
export const PATH_OPEN = "Open → {place}";
export const PATH_INTENT = "Open the intent folder →";
export const FROM_PLACE = "From {place} (lab)";

export const VOLUME_DOORS = Object.freeze({
  Feed: { door: "Feed", panelId: "bid_upload", label: PATH_FEED },
  Catalog: { door: "Catalog", panelId: "vendor_catalog", label: PATH_CATALOG },
  Decide: { door: "Decide", panelId: "decision_space", label: PATH_DECIDE },
  Open: { door: "Open", panelId: "versions", label: PATH_OPEN },
  RCD: { door: "intent", panelId: "rcd", label: PATH_INTENT },
});

const DOOR_ORDER = Object.freeze(["Feed", "Catalog", "Decide", "Open", "RCD"]);

/** Feed is `#bid_panel`. Other doors keep `${id}_panel`. Never mission_proof. */
const VOLUME_DOOR_ELEMENT_IDS = Object.freeze({
  bid_upload: "bid_panel",
});

export function volumeDoorElementId(panelId) {
  const key = String(panelId || "").trim();
  return VOLUME_DOOR_ELEMENT_IDS[key] || `${key}_panel`;
}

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

function _moves(vol) {
  const out = [];
  for (const key of ["vendor_wants", "boq_gaps"]) {
    const rows = Array.isArray(vol && vol[key]) ? vol[key] : [];
    for (const row of rows) {
      if (row && typeof row === "object") out.push(row);
    }
  }
  return out;
}

/**
 * @param {string} place
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function volumeFromLine(place, tr_ = tr) {
  const here = _bit(place);
  if (!here || /%/.test(here)) return "";
  return _fill(tr_(FROM_PLACE), { place: here });
}

/**
 * Unique doors from GET first_move rows. Counts stay the mill's.
 * @param {object|null|undefined} state
 * @param {(s: string) => string} [tr_]
 * @returns {Array<{ door: string, panelId: string, place: string, label: string }>}
 */
export function volumePathwayRows(state, tr_ = tr) {
  const vol = _volumes(state);
  const place = _kingName(vol);
  if (!place || /%/.test(place)) return [];
  const raw = _moves(vol);
  const out = [];
  for (const move of DOOR_ORDER) {
    const hit = raw.find((row) => _bit(row && row.first_move) === move);
    if (!hit) continue;
    const spec = VOLUME_DOORS[move];
    if (!spec) continue;
    const here = _bit(hit.place) || place;
    if (!here || /%/.test(here)) continue;
    out.push({
      door: spec.door,
      panelId: spec.panelId,
      place: here,
      label: spec.label.includes("{")
        ? _fill(tr_(spec.label), { place: here })
        : tr_(spec.label),
    });
  }
  return out;
}

export default { volumePathwayRows, volumeFromLine, VOLUME_DOORS, FROM_PLACE };
