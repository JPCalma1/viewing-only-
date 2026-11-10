/**
 * Versions list kept across the Open reload.
 *
 * Opening a version still reloads (the manifest URL is what the viewer
 * boots from). sessionStorage paints the same project and bid at once,
 * then a quiet fetch replaces it. The copy expires quickly so a later
 * visit does not keep a list from a previous bid.
 */

export const VERSIONS_LIST_TTL_MS = 60_000;
const KEY = "luxon.versions.list.v1";

function storageOf(opts) {
  if (opts.storage !== undefined) return opts.storage;
  try {
    return typeof sessionStorage !== "undefined" ? sessionStorage : null;
  } catch {
    return null;
  }
}

export function rememberVersionsList(project, bid, versions, opts = {}) {
  const storage = storageOf(opts);
  if (!storage || !project || !bid || !Array.isArray(versions)) return false;
  try {
    storage.setItem(KEY, JSON.stringify({
      project: String(project),
      bid: String(bid),
      at: Number(opts.now ?? Date.now()),
      versions,
    }));
    return true;
  } catch {
    return false;
  }
}

export function readVersionsList(project, bid, opts = {}) {
  const storage = storageOf(opts);
  if (!storage || !project || !bid) return null;
  try {
    const rec = JSON.parse(storage.getItem(KEY) || "");
    if (!rec || String(rec.project) !== String(project) || String(rec.bid) !== String(bid)) return null;
    const at = Number(rec.at);
    const now = Number(opts.now ?? Date.now());
    const ttl = Number(opts.ttlMs ?? VERSIONS_LIST_TTL_MS);
    if (!Number.isFinite(at) || !Number.isFinite(now) || now - at > ttl) return null;
    return Array.isArray(rec.versions) ? rec.versions : null;
  } catch {
    return null;
  }
}

const _flatLegacyProjects = new Set();
const _nestedProjects = new Set();
const _projectBids = new Map();

export function markFlatLegacyProject(project) {
  const p = String(project || "").trim();
  if (!p) return;
  _nestedProjects.delete(p);
  _flatLegacyProjects.add(p);
}

export function markNestedProject(project) {
  const p = String(project || "").trim();
  if (!p || _flatLegacyProjects.has(p)) return;
  _nestedProjects.add(p);
}

export function isFlatLegacyProject(project) {
  return _flatLegacyProjects.has(String(project || "").trim());
}

export function hasClassifiedProject(project) {
  const p = String(project || "").trim();
  return _flatLegacyProjects.has(p) || _nestedProjects.has(p);
}

export function rememberProjectBidSlugs(project, slugs = []) {
  const p = String(project || "").trim();
  if (!p || !Array.isArray(slugs)) return;
  let set = _projectBids.get(p);
  if (!set) {
    set = new Set();
    _projectBids.set(p, set);
  }
  for (const raw of slugs) {
    const b = String(raw || "").trim();
    if (b && b !== "_legacy") set.add(b);
  }
}

export function readProjectBidSlugs(project) {
  const set = _projectBids.get(String(project || "").trim());
  return set ? [...set] : [];
}

export function clearProjectBidSlugsForTests() {
  _flatLegacyProjects.clear();
  _nestedProjects.clear();
  _projectBids.clear();
}
