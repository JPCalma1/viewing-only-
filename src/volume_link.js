/**
 * WELL 13 — ?place= names the room; a wrong name is no such room.
 * Pure. Exact place token. Never a substring. Never a %.
 */
import { tr } from "./i18n.js";

export const VOLUME_NO_SUCH_ROOM = "No such room — {place} is not on this bid (lab)";
export const VOLUME_LINK_ATTR = "data-volume-link";
export const VOLUME_LINK_MISS_ATTR = "data-volume-link-miss";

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

/**
 * @param {string} search  location.search or query string
 * @returns {string} exact place token, or ""
 */
export function volumeLinkAsked(search) {
  const raw = _bit(search);
  if (!raw || /%/.test(raw)) return "";
  const cut = raw.includes("?") ? raw.slice(raw.indexOf("?") + 1) : raw;
  let asked = "";
  try {
    asked = _bit(new URLSearchParams(cut).get("place"));
  } catch {
    asked = "";
  }
  return asked && !/%/.test(asked) ? asked : "";
}

/**
 * @param {object|null|undefined} state
 * @param {string} asked
 */
export function volumeLinkNode(state, asked) {
  const want = _bit(asked).toUpperCase();
  if (!want) return null;
  const nodes = Array.isArray(_volumes(state)?.nodes) ? _volumes(state).nodes : [];
  return nodes.find((n) => _bit(n && n.name).toUpperCase() === want) || null;
}

/**
 * @param {string} asked
 * @param {(s: string) => string} [tr_]
 */
export function volumeLinkMissLine(asked, tr_ = tr) {
  const place = _bit(asked);
  if (!place || /%/.test(place)) return "";
  return _fill(tr_(VOLUME_NO_SUCH_ROOM), { place });
}

let _link = { asked: "", miss: false };

export function rememberVolumeLink(search, state) {
  const asked = volumeLinkAsked(search);
  const miss = Boolean(asked && !volumeLinkNode(state, asked));
  _link = { asked, miss };
  return _link;
}

export function lastVolumeLink() {
  return _link;
}

export function clearVolumeLink() {
  _link = { asked: "", miss: false };
  return _link;
}

export default {
  VOLUME_NO_SUCH_ROOM,
  volumeLinkAsked,
  volumeLinkNode,
  volumeLinkMissLine,
  rememberVolumeLink,
  lastVolumeLink,
  clearVolumeLink,
};
