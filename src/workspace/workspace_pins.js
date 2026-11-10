/**
 * Workspace pins — pin, don't paste. Bind is on the bid
 * (`PUT /v1/bids/{prefix}/sharepoint/binding`); pin-name bindings are 410.
 */
import { normalizeUpn } from "./integration_session.js";

export const WORKSPACE_PINS_KEY = "luxon.workspace.pins.v1";
export const WORKSPACE_PINS_VERSION = 1;

const PIN_KIND = Object.freeze({ LIBRARY: "library", FOLDER: "folder" });

function defaultStorage() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

function clockOf(now) {
  return typeof now === "function" ? now : () => Date.now();
}

function stamp(value, clock) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const n = Date.parse(value);
    if (Number.isFinite(n)) return n;
  }
  return clock();
}

function emptyCache(upn = "") {
  return { upn, pins: [], bindings: [], pending: false };
}

/** @type {{ upn: string, pins: object[], bindings: object[], pending: boolean }} */
let _cache = emptyCache();
let _flushChain = Promise.resolve();

function readRaw(storage) {
  const s = storage || defaultStorage();
  if (!s) return { version: WORKSPACE_PINS_VERSION, byUpn: {} };
  try {
    const parsed = JSON.parse(s.getItem(WORKSPACE_PINS_KEY) || "");
    if (parsed && typeof parsed === "object" && parsed.byUpn) {
      return { version: WORKSPACE_PINS_VERSION, byUpn: { ...parsed.byUpn } };
    }
  } catch {
    /* missing / malformed → fresh */
  }
  return { version: WORKSPACE_PINS_VERSION, byUpn: {} };
}

function writeRaw(storage, data) {
  const s = storage || defaultStorage();
  if (!s) return;
  try {
    s.setItem(WORKSPACE_PINS_KEY, JSON.stringify(data));
  } catch {
    /* storage full / unavailable — pins stay in-memory for this session */
  }
}

function readLocal(upn, storage) {
  const slice = readRaw(storage).byUpn[upn] || {};
  const pins = Array.isArray(slice.pins)
    ? slice.pins.map((p) => normalizePin(p)).filter((p) => p.id)
    : [];
  const bindings = Array.isArray(slice.bindings)
    ? slice.bindings.map(normalizeBinding).filter((b) => b.pinId && b.project && b.bid)
    : [];
  return { pins, bindings };
}

function writeLocal(upn, { pins, bindings }, storage) {
  if (!upn) return;
  const data = readRaw(storage);
  data.byUpn[upn] = { pins, bindings };
  writeRaw(storage, data);
}

function inferPinKind(it) {
  const k = String(it.kind || it.pinKind || "").toLowerCase();
  if (k === PIN_KIND.LIBRARY) return PIN_KIND.LIBRARY;
  if (k === "file") return "";
  if (k === PIN_KIND.FOLDER) {
    if (it.parentId || it.libraryId || it.itemId) return PIN_KIND.FOLDER;
    if (it.siteName != null || it.itemCount != null) return PIN_KIND.LIBRARY;
    return PIN_KIND.FOLDER;
  }
  if (it.pinKind === PIN_KIND.LIBRARY) return PIN_KIND.LIBRARY;
  if (it.driveId && it.itemId) return PIN_KIND.FOLDER;
  if (it.siteName != null || it.itemCount != null) return PIN_KIND.LIBRARY;
  return PIN_KIND.FOLDER;
}

/**
 * Map a provider item (or an already-shaped pin) to the gateway Pin contract.
 * Never throws — garbage input yields an empty-id stub the store skips.
 *
 * @param {object} item
 * @param {{ now?: () => number }} [opts]
 * @returns {{ id: string, siteId: string, driveId: string, itemId?: string,
 *   label: string, webUrl: string, kind: "library"|"folder"|"" , pinnedAt: number }}
 */
export function normalizePin(item, { now } = {}) {
  const it = item && typeof item === "object" ? item : {};
  const kind = inferPinKind(it);
  const id = String(it.id || it.pinId || "").trim();
  const label = String(it.label || it.name || "").trim();
  const siteId = String(it.siteId || "").trim();
  const driveId = String(
    it.driveId || it.libraryId || (kind === PIN_KIND.LIBRARY ? it.id : "") || "",
  ).trim();
  const rawItemId =
    kind === PIN_KIND.FOLDER
      ? String(it.itemId || it.id || "").trim()
      : String(it.itemId || "").trim();
  const webUrl = String(it.webUrl || "").trim();
  const pinnedAt = stamp(it.pinnedAt, clockOf(now));
  const pin = { id, siteId, driveId, label, webUrl, kind, pinnedAt };
  if (rawItemId) pin.itemId = rawItemId;
  return pin;
}

/** @param {object} raw */
export function normalizeBinding(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  return {
    project: String(r.project || "").trim(),
    bid: String(r.bid || "").trim(),
    pinId: String(r.pinId || "").trim(),
    folderLabel: String(r.folderLabel || r.label || "").trim(),
    boundAt: stamp(r.boundAt, () => 0),
    boundBy: String(r.boundBy || r.by || "").trim(),
  };
}

/** Navigation node for a pin (library or folder) — same shape the picker stack uses. */
export function pinNavNode(pin) {
  const p = pin && typeof pin === "object" ? pin : {};
  const id = String(p.itemId || p.driveId || p.id || "").trim();
  return { id, name: String(p.label || p.name || id) };
}

export function isPinnable(item) {
  const kind = inferPinKind(item && typeof item === "object" ? item : {});
  return kind === PIN_KIND.LIBRARY || kind === PIN_KIND.FOLDER;
}

export function isPinned(item) {
  const id = String((item && (item.id || item.pinId)) || "").trim();
  return !!id && _cache.pins.some((p) => p.id === id);
}

export function listPins() {
  return _cache.pins.map((p) => ({ ...p }));
}

export function listBindings() {
  return [];
}

export function isSyncPending() {
  return !!_cache.pending;
}

export function findBindingForBid() {
  return null;
}

function applyState({ pins }) {
  _cache.pins = Array.isArray(pins) ? pins.map((p) => ({ ...p })) : [];
  _cache.bindings = [];
}

function hydrateUpn(upn, storage) {
  const u = normalizeUpn(upn != null ? upn : _cache.upn);
  if (u !== _cache.upn) {
    const local = readLocal(u, storage);
    _cache.upn = u;
    applyState(local);
  } else if (!_cache.upn && u) {
    _cache.upn = u;
  }
  return _cache.upn;
}

let _gwFn;
async function _gw(path, init = {}) {
  const fn = _gwFn || (_gwFn = (await import("../gateway/client.js")).gatewayFetch);
  return fn(path, init, { panel: "workspace_pins" });
}

async function flushToGateway() {
  const upn = _cache.upn;
  if (!upn) {
    _cache.pending = false;
    return;
  }
  _cache.pending = true;
  try {
    const pinsRes = await _gw("/v1/workspace/pins", {
      method: "PUT",
      body: JSON.stringify({ upn, pins: _cache.pins }),
    });
    if (!pinsRes || pinsRes.status === 404 || !pinsRes.ok) {
      throw new Error("pins put failed");
    }
    if (_cache.upn === upn) _cache.pending = false;
  } catch {
    if (_cache.upn === upn) _cache.pending = true;
  }
}

function persistAndSync({ storage } = {}) {
  writeLocal(_cache.upn, { pins: _cache.pins, bindings: _cache.bindings }, storage);
  _cache.pending = true;
  _flushChain = _flushChain.then(() => flushToGateway()).catch(() => {});
}

/** Await the in-flight best-effort PUT queue (tests). */
export function whenPinsFlushed() {
  return _flushChain;
}

/**
 * Gateway-first load. 404 / network / unconfigured → localStorage for this
 * UPN and mark pending when there is something that still needs to sync.
 *
 * @param {{ upn?: string, storage?: Storage, now?: () => number }} [opts]
 */
export async function loadPins({ upn, storage, now } = {}) {
  const u = normalizeUpn(upn);
  _cache.upn = u;
  const local = readLocal(u, storage);
  if (!u) {
    applyState(local);
    _cache.pending = false;
    return { pins: listPins(), bindings: listBindings(), pending: false };
  }
  try {
    const r = await _gw(
      `/v1/workspace/pins?upn=${encodeURIComponent(u)}`,
    );
    if (!r || r.status === 404 || !r.ok) throw new Error("fallback");
    const body = await r.json();
    const pins = (Array.isArray(body.pins) ? body.pins : [])
      .map((p) => normalizePin(p, { now }))
      .filter((p) => p.id);
    applyState({ pins });
    _cache.pending = false;
    writeLocal(u, { pins: _cache.pins, bindings: [] }, storage);
  } catch {
    applyState(local);
    _cache.pending = local.pins.length > 0;
  }
  return { pins: listPins(), bindings: listBindings(), pending: _cache.pending };
}

/**
 * Add or remove a pin. Files are ignored. Unpinning drops bindings to that pin.
 *
 * @param {object} item
 * @param {{ upn?: string, storage?: Storage, now?: () => number }} [opts]
 */
export function togglePin(item, { upn, storage, now } = {}) {
  hydrateUpn(upn, storage);
  const pin = normalizePin(item, { now });
  if (!pin.id || (pin.kind !== PIN_KIND.LIBRARY && pin.kind !== PIN_KIND.FOLDER)) {
    return listPins();
  }
  const idx = _cache.pins.findIndex((p) => p.id === pin.id);
  if (idx >= 0) {
    _cache.pins.splice(idx, 1);
  } else {
    _cache.pins.push(pin);
  }
  persistAndSync({ storage });
  return listPins();
}

export function bindPinToBid() {
  return [];
}

export function unbindPinFromBid() {
  return [];
}

export function bidBindingPath(prefix) {
  const clean = String(prefix || "").trim().replace(/\/+$/, "");
  if (!clean) return "";
  return `/v1/bids/${encodeURIComponent(clean).replace(/%2F/g, "/")}/sharepoint/binding`;
}

const LANE_NAME = { feed: "Feed", rcd: "RCD", return: "Return" };

export function bindingLanes(row) {
  const labels = row && typeof row.labels === "object" && row.labels ? row.labels : {};
  return ["feed", "rcd", "return"]
    .filter((k) => String(labels[k] || "").trim())
    .map((k) => LANE_NAME[k]);
}

export function bindingLine(row) {
  if (!String(row?.folderId || "").trim()) return "";
  const lanes = bindingLanes(row);
  return lanes.length ? `Bound on this bid — ${lanes.join(" · ")}` : "Bound on this bid";
}

export { getBidBinding, putBidBinding } from "../sharepoint_bind_client.js";

/** Reset in-memory cache (and optionally wipe storage). Tests / sign-out. */
export function resetWorkspacePins({ storage } = {}) {
  _cache = emptyCache();
  _flushChain = Promise.resolve();
  if (storage) {
    try {
      storage.removeItem(WORKSPACE_PINS_KEY);
    } catch {
      /* best-effort */
    }
  }
}

