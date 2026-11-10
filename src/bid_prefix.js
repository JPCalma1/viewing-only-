/**
 * Bid Spaces prefix normalisation (UAT 2026-07-15, flat-MDCC 2026-07-31).
 *
 * Prod ACL rejects uploads whose first segment is not LUXON_BIDS_ROOT
 * (`luxon`). Flat MDCC Versions only lists under `luxon/mdcc/<bid>/`, so
 * short names MUST expand under the flat project — never to a sibling
 * project like `luxon/tower-east/...` (invisible to Versions / Process).
 * Rooted `luxon/{workspace}/{bid}` stays in that workspace (invited firm).
 */

const PREFIX_RE = /^[a-z0-9][a-z0-9_\-./]{0,200}$/;

const RESERVED_PREFIX_SEGMENTS = new Set([
  "_outputs",
  "_viewer",
  "_manifests",
]);

/** Prod default — matches LUXON_BIDS_ROOT on luxon-mdcc. */
export const DEFAULT_BIDS_ROOT = "luxon";

/** Prod default — matches LUXON_BIDS_FLAT_PROJECT_SLUG on luxon-mdcc. */
export const DEFAULT_FLAT_PROJECT = "mdcc";

/** Filled by bid_prefix_workspace.js after sign-in (not an entry import). */
let _ws = () => "";
let _wn = () => 0;
export function _setBidWorkspaceHook(resolve, assignedCount) {
  if (typeof resolve === "function") _ws = resolve;
  if (typeof assignedCount === "function") _wn = assignedCount;
}

/**
 * Collapse a multi-segment bid name into one slug under the flat project.
 * Versions enumerates one CommonPrefix level under `luxon/mdcc/`, so
 * `tower-east/2026-may` must become a single bid segment.
 * @param {string[]} parts
 * @returns {string}
 */
function _flatBidSlug(parts) {
  return parts
    .map((p) => String(p || "").trim())
    .filter(Boolean)
    .join("-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Expand a user-typed bid name into a Spaces key_prefix.
 * @param {string} raw
 * @param {{ root?: string, flatProject?: string, context?: { project?: string } }} [opts]
 * @returns {string}
 */
export function normalizeBidPrefix(raw, opts = {}) {
  const root =
    String(opts.root || DEFAULT_BIDS_ROOT).replace(/^\/+|\/+$/g, "") ||
    DEFAULT_BIDS_ROOT;
  const flatProject =
    String(opts.flatProject || opts.context?.project || _ws(opts) || DEFAULT_FLAT_PROJECT)
      .replace(/^\/+|\/+$/g, "") || DEFAULT_FLAT_PROJECT;
  const ambig = !opts.flatProject && !opts.context?.project && !_ws(opts) && _wn() > 1;
  let trimmed = String(raw || "")
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .toLowerCase();
  const dryAt = trimmed.indexOf("/_dryrun/");
  if (dryAt > 0) trimmed = trimmed.slice(0, dryAt);
  if (!trimmed) return "";

  // Legacy alias used in older docs/tests.
  if (trimmed.startsWith("luxon-bids/")) {
    trimmed = `${root}/${trimmed.slice("luxon-bids/".length)}`;
  }

  const flatBase = `${root}/${flatProject}`;

  // Already under the resolved workspace — keep (one bid segment preferred).
  if (trimmed === flatBase || trimmed.startsWith(`${flatBase}/`)) {
    const rest = trimmed.slice(flatBase.length).replace(/^\/+/, "");
    if (!rest) return flatBase;
    const segs = rest.split("/").filter(Boolean);
    if (segs.length <= 1) return `${flatBase}/${segs[0] || ""}`.replace(/\/$/, "");
    return `${flatBase}/${_flatBidSlug(segs)}`;
  }

  // Rooted luxon/{workspace}/{bid} stays; one segment after root is a flat run.
  if (trimmed.startsWith(`${root}/`)) {
    const segs = trimmed.slice(root.length + 1).split("/").filter(Boolean);
    if (segs.length >= 2) return `${root}/${segs[0]}/${_flatBidSlug(segs.slice(1))}`;
    return `${flatBase}/${_flatBidSlug(segs)}`;
  }

  if (ambig) return "";

  const parts = trimmed.split("/").filter(Boolean);
  if (parts[0] === flatProject || parts[0] === DEFAULT_FLAT_PROJECT) {
    const workspace = parts[0];
    const bidParts = parts.slice(1);
    if (!bidParts.length) return `${root}/${workspace}`;
    if (bidParts.length === 1 && bidParts[0] === "_legacy") return `${root}/${workspace}`;
    return `${root}/${workspace}/${_flatBidSlug(bidParts)}`;
  }
  if (parts.length === 1 && parts[0] === "_legacy") return flatBase;
  return `${flatBase}/${_flatBidSlug(parts)}`;
}

function _isValidGatewayPrefix(p) {
  if (!p || !PREFIX_RE.test(p)) return false;
  return !p.split("/").some((seg) => RESERVED_PREFIX_SEGMENTS.has(seg));
}

/**
 * True when Process may target this Spaces prefix (must include a bid segment).
 * Bare `luxon/mdcc` syncs every child bid — never Process that root.
 * @param {string} prefix
 * @returns {boolean}
 */
export function isProcessableBidPrefix(prefix) {
  const p = String(prefix || "").trim().replace(/^\/+|\/+$/g, "");
  if (!_isValidGatewayPrefix(p)) return false;
  const segs = p.split("/").filter(Boolean);
  return segs.length >= 3;
}

/**
 * True when the prefix names one concrete bid — not a bare project root and
 * not a `_legacy` umbrella. Bid-bound APIs (mai-steps, runtime state, journey,
 * tuesday-rail, sharepoint reads) 400/422 on the umbrella shapes, so callers
 * guard with this before firing.
 *   "luxon/mdcc"          → false (bare 2-segment flat project root)
 *   "luxon-bids/mdcc"     → false
 *   "luxon/mdcc/_legacy"  → false (umbrella tail)
 *   "luxon/mdcc/sample-bid"   → true
 *   "luxon/run-99"        → true (flat run is a concrete bid)
 * @param {string} prefix
 * @param {string} [flatProject]
 * @returns {boolean}
 */
export function isConcreteBidPrefix(prefix, flatProject = "mdcc") {
  const p = String(prefix || "").trim().replace(/^\/+|\/+$/g, "");
  if (!_isValidGatewayPrefix(p) || p === "_legacy" || p.endsWith("/_legacy")) return false;
  const proj = String(flatProject || "").trim().replace(/^\/+|\/+$/g, "");
  const segs = p.split("/").filter(Boolean);
  if (proj && segs.length === 2 && segs[1] === proj) return false;
  return true;
}

/**
 * May this prefix fire bid-bound APIs (mai-steps, runtime state, journey,
 * tuesday-rail, sharepoint reads, decision-space entries, bid-events)? Union
 * of the two shapes the gateway accepts: a ≥3-segment bid path
 * (isProcessableBidPrefix — includes `luxon/mdcc/_legacy`, the real flat
 * legacy folder) or a concrete non-umbrella prefix (isConcreteBidPrefix —
 * `luxon/run-99`, `acme/bid-1`). Blocked: empty, lone `_legacy`, and the bare
 * 2-segment `luxon|luxon-bids/<project>` roots the API 4xx's on.
 * @param {string} prefix
 * @param {string} [flatProject]
 * @returns {boolean}
 */
export function isBidBoundPrefix(prefix, flatProject = "mdcc") {
  const p = ownerPrefix(prefix);
  return isProcessableBidPrefix(p) || isConcreteBidPrefix(p, flatProject);
}

const DRYRUN_SUFFIX_RE = /^(.+)\/_dryrun\/[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/;

/**
 * Owning bid for bid-owned APIs (Decide entries/groups, mai-steps,
 * awaits-me, deliverables). A review run `<bid>/_dryrun/<run>` resolves to
 * `<bid>`; review-artifact reads (CSVs/manifests) keep the run prefix.
 * Only strips when the owner still names a bid (never a project root).
 * @param {string} prefix
 * @returns {string}
 */
export function ownerPrefix(prefix) {
  const p = String(prefix || "").trim().replace(/\/+$/, "");
  const m = DRYRUN_SUFFIX_RE.exec(p);
  return m && isProcessableBidPrefix(m[1]) ? m[1] : p;
}

/**
 * Read and sanitise the `?prefix=` query parameter from a URL, href,
 * `URLSearchParams`, or query string (`?prefix=...` / `prefix=...`).
 * @param {string|URL|URLSearchParams|undefined|null} hrefOrSearch
 * @returns {string}
 */
export function urlBidPrefix(hrefOrSearch) {
  if (hrefOrSearch == null) return "";
  try {
    const str = String(hrefOrSearch?.href ?? hrefOrSearch ?? "").trim();
    const q =
      hrefOrSearch instanceof URLSearchParams
        ? hrefOrSearch
        : /^[a-z][a-z0-9+.-]*:\/\//i.test(str) || str.startsWith("/")
          ? new URL(str, "https://www.mdcc.online").searchParams
          : new URLSearchParams(str.replace(/^\?/, ""));
    const c = String(q.get("prefix") || "").trim().replace(/^\/+|\/+$/g, "");
    return !c || c.includes("..") || c.length > 512 || /[\x00-\x1f\x7f]/.test(c) ? "" : c;
  } catch {
    return "";
  }
}

export function projectSlugFromPrefix(raw) {
  const p = String(raw || "").trim().replace(/^\/+|\/+$/g, "").split("/").filter(Boolean);
  return (p[0] === "luxon" || p[0] === "luxon-bids") && p[1] ? p[1] : p.length === 2 ? p[0] : null;
}

/**
 * Validate and normalise a bid prefix. Throws on invalid input.
 * @param {string} raw
 * @param {{ root?: string, flatProject?: string, context?: { project?: string } }} [opts]
 * @returns {string}
 */
export function validateBidPrefix(raw, opts = {}) {
  const trimmed = normalizeBidPrefix(raw, opts);
  if (!trimmed) {
    if (!opts.flatProject && !opts.context?.project && !_ws(opts) && _wn() > 1) {
      throw new Error(
        "Select a project before naming a bid — more than one workspace is assigned",
      );
    }
    throw new Error("Bid name is required (e.g. pilot-1)");
  }
  if (trimmed.length > 200) {
    throw new Error("Bid name must be <= 200 chars");
  }
  if (!PREFIX_RE.test(trimmed)) {
    throw new Error(
      "Bid name may only contain lowercase letters, digits, hyphen, underscore, dot, slash; must start with a letter or digit",
    );
  }
  for (const seg of trimmed.split("/")) {
    if (RESERVED_PREFIX_SEGMENTS.has(seg)) {
      throw new Error(`Bid name segment "${seg}" is reserved by the publish pipeline`);
    }
  }
  return trimmed;
}

/**
 * The open bid object on the shell. Callers read and seed it here so
 * `host.currentBid` stays in this module and in the bus mirror.
 * A function is returned as the caller stored it.
 * @param {object | null | undefined} host
 */
export function hostCurrentBid(host) {
  if (!host || typeof host !== "object") return null;
  const bid = host.currentBid;
  if (typeof bid === "function") return bid;
  return bid && typeof bid === "object" ? bid : null;
}

/** @param {object | null | undefined} host @param {object} bid */
export function seedHostCurrentBid(host, bid) {
  if (!host || typeof host !== "object") return null;
  host.currentBid = bid && typeof bid === "object" ? bid : {};
  return host.currentBid;
}
