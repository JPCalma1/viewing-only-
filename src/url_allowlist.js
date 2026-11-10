/**
 * Asset-host allowlist for the attacker-controllable URL entry points
 * (``?manifest=``, ``?demo_manifest=``, ``?xkt=``). Defense-in-depth against a
 * crafted link that points the viewer at attacker-hosted JSON / models.
 *
 * This is applied ONLY to query-param-derived URLs — never to URLs that come
 * from an already-trusted manifest — so the normal publish load path and the
 * e2e fixtures (served from localhost) are unaffected.
 *
 * Operators can widen the allowlist at build time with a comma/space separated
 * ``VITE_ALLOWED_ASSET_HOSTS`` (hostnames only, no scheme).
 */

// Hosts whose subtree is always trusted (the host itself + any subdomain).
export const DEFAULT_ALLOWED_HOST_SUFFIXES = Object.freeze([
  "digitaloceanspaces.com", // Spaces origin + CDN + presigned downloads
  "mdcc.online", // MDCC viewer + gateway
]);

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/** Lowercase + trim a hostname and drop any trailing dot(s). */
export function normalizeHost(host) {
  return String(host || "")
    .trim()
    .toLowerCase()
    .replace(/\.+$/, "");
}

/**
 * @param {string} host
 * @param {{ exact?: string[], suffixes?: readonly string[] }} [opts]
 */
export function hostIsAllowed(
  host,
  { exact = [], suffixes = DEFAULT_ALLOWED_HOST_SUFFIXES } = {},
) {
  const h = normalizeHost(host);
  if (!h) return false;
  if (LOCAL_HOSTS.has(h)) return true;
  for (const e of exact) {
    if (h === normalizeHost(e)) return true;
  }
  for (const s of suffixes) {
    const suf = normalizeHost(s);
    if (suf && (h === suf || h.endsWith(`.${suf}`))) return true;
  }
  return false;
}

/** @returns {boolean} true when the URL is http(s) and on an allowed host. */
export function isAllowedAssetUrl(urlString, opts = {}) {
  let u;
  try {
    u = new URL(String(urlString || ""));
  } catch {
    return false;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  return hostIsAllowed(u.hostname, opts);
}

/**
 * Throw a descriptive error when ``urlString`` is not on an allowed host.
 * Returns the URL string unchanged when it is allowed.
 */
export function assertAllowedAssetUrl(urlString, opts = {}) {
  if (!isAllowedAssetUrl(urlString, opts)) {
    let host = "";
    try {
      host = new URL(String(urlString || "")).hostname;
    } catch {
      /* leave blank */
    }
    const err = new Error(
      `Refusing to load from a non-allowlisted host${host ? ` "${host}"` : ""}. ` +
        "Use a Spaces/MDCC URL or set VITE_ALLOWED_ASSET_HOSTS.",
    );
    err.code = "asset_host_not_allowed";
    throw err;
  }
  return urlString;
}

/** Parse a comma/space separated host list (e.g. VITE_ALLOWED_ASSET_HOSTS). */
export function parseHostList(raw) {
  return String(raw || "")
    .split(/[,\s]+/)
    .map((s) => normalizeHost(s))
    .filter(Boolean);
}
