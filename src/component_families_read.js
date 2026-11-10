/** Phase 24 S4 — event-driven read of GET /v1/component-families/<prefix> for the right pane.
 * One fetch per prefix (in-flight shares, a stored reading is reused); never a timer. */
import { atom } from "nanostores";
import { subscribeAuthSession } from "./credential_session.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";
import { isBidBoundPrefix, normalizeBidPrefix, ownerPrefix } from "./bid_prefix.js";

function text(value) {
  return String(value == null ? "" : value).trim();
}

/** One family record. `state` is draft | approved; requires_revalidation flags drift. */
export function normalizeComponentFamily(record) {
  if (!record || typeof record !== "object") return null;
  const id = text(record.family_id || record.id);
  if (!id) return null;
  const state = text(record.state).toLowerCase() === "approved" ? "approved" : "draft";
  const members = Array.isArray(record.members)
    ? record.members.filter((m) => m && typeof m === "object")
    : [];
  return {
    family_id: id,
    state,
    requires_revalidation: record.requires_revalidation === true,
    label: text(record.label),
    members,
  };
}

/** Null when the route did not answer with a families array. */
export function normalizeComponentFamiliesPayload(body) {
  if (!body || typeof body !== "object" || !Array.isArray(body.families)) return null;
  return {
    prefix: text(body.prefix || body.key_prefix || body.keyPrefix),
    families: body.families.map(normalizeComponentFamily).filter(Boolean),
  };
}

let _lastFamilies = { prefix: "", families: null };

/** Live reading for the right pane. `families` stays null until a read lands. */
export const componentFamiliesStore = atom({ prefix: "", families: null });

const _familiesInflight = new Map();

/**
 * GET /v1/component-families/<prefix> once per bid. In-flight calls for the
 * same prefix share one request; a stored reading for that prefix is reused.
 * @param {string} prefix
 * @param {object} [opts]
 */
export async function fetchComponentFamiliesForPrefix(prefix, opts = {}) {
  const want = text(prefix);
  if (!want || !isBidBoundPrefix(want)) return null;
  if (!opts.force && text(_lastFamilies.prefix) === want && Array.isArray(_lastFamilies.families)) {
    return { prefix: want, families: _lastFamilies.families };
  }
  const pending = _familiesInflight.get(want);
  if (pending) return pending;
  const job = loadComponentFamilies(want, opts).finally(() => {
    if (_familiesInflight.get(want) === job) _familiesInflight.delete(want);
  });
  _familiesInflight.set(want, job);
  return job;
}

async function loadComponentFamilies(prefix, opts) {
  try {
    const resolveAuth = opts.resolveGatewayAuth || resolveGatewayAuth;
    const fetchImpl = opts.fetchWithDeadline || fetchWithDeadline;
    const urlFor = opts.gatewayUrl || gatewayUrl;
    const auth = await resolveAuth();
    if (!auth?.authorization) return null;
    const clean = ownerPrefix(prefix);
    const enc = clean.split("/").map(encodeURIComponent).join("/");
    const url = urlFor(`/v1/component-families/${enc}`);
    if (!url) return null;
    const response = await fetchImpl(url, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!response?.ok) return null;
    const body = await response.json();
    const normalized = normalizeComponentFamiliesPayload({ ...(body || {}), prefix: body?.prefix || prefix });
    if (!normalized) return null;
    _lastFamilies = { prefix: want_prefix(normalized, prefix), families: normalized.families };
    componentFamiliesStore.set({ prefix: _lastFamilies.prefix, families: _lastFamilies.families });
    return normalized;
  } catch {
    return null;
  }
}

function want_prefix(normalized, fallback) {
  return text(normalized.prefix) || normalizeBidPrefix(fallback) || text(fallback);
}

/** Drop a remembered reading that belongs to a different bid. */
export function clearComponentFamiliesIfPrefixChanged(activePrefix) {
  const want = text(activePrefix);
  const held = text(_lastFamilies.prefix);
  if (!held || held === want) return false;
  _lastFamilies = { prefix: "", families: null };
  componentFamiliesStore.set({ prefix: "", families: null });
  return true;
}

/** Clear the remembered reading. Tests use this so one file does not leak into the next. */
export function resetComponentFamiliesForTests() {
  _lastFamilies = { prefix: "", families: null };
  _familiesInflight.clear();
  componentFamiliesStore.set({ prefix: "", families: null });
}

subscribeAuthSession((ev) => {
  if (ev?.type === "logout" || ev?.type === "manual-clear") resetComponentFamiliesForTests();
});
