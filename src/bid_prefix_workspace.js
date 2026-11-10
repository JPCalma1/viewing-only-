/**
 * Session workspace for bid prefix expansion.
 *
 * Leaf: no stores import. Installs into bid_prefix.js so the entry chunk
 * does not pull this module. ACL remains the grant.
 */

import { _setBidWorkspaceHook } from "./bid_prefix.js";

let _selected = "";
const _assigned = new Set();

function _slug(raw) {
  const slug = String(raw || "")
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .toLowerCase();
  if (!slug || slug.includes("/")) return "";
  return slug;
}

function _slugFromAccessRow(row) {
  if (typeof row === "string") return _slug(row);
  if (!row || typeof row !== "object") return "";
  return _slug(row.project_slug || row.projectSlug);
}

/** Remember ACL project_access slugs from GET /v1/me. */
export function rememberBidWorkspaceAccess(access) {
  _assigned.clear();
  if (!Array.isArray(access)) return;
  for (const row of access) {
    const slug = _slugFromAccessRow(row);
    if (slug) _assigned.add(slug);
  }
}

/** Remember the project the operator picked (My projects / bid context). */
export function rememberBidWorkspace(slug) {
  _selected = _slug(slug);
}

export function clearBidWorkspaceMemory() {
  _assigned.clear();
  _selected = "";
}

export function assignedBidWorkspaceCount() {
  return _assigned.size;
}

/**
 * Workspace an unrooted bid name expands under.
 * Explicit opts.flatProject wins; then context.project; then a pick; then
 * the sole assigned slug. Multiple assigned slugs with no pick → "".
 * @param {{ flatProject?: string, context?: { project?: string } }} [opts]
 * @returns {string}
 */
export function resolveBidWorkspace(opts = {}) {
  const explicit = _slug(opts.flatProject);
  if (explicit) return explicit;
  const fromContext = _slug(opts.context?.project);
  if (fromContext) return fromContext;
  if (_selected) return _selected;
  if (_assigned.size === 1) return [..._assigned][0];
  return "";
}

_setBidWorkspaceHook(resolveBidWorkspace, assignedBidWorkspaceCount);
