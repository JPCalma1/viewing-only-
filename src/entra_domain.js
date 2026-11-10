/**
 * Entra UPN domain allowlist — comma-separated hosts + B2B guest #EXT# form.
 *
 * Default env stays ``mdcc.com.ph`` (one host). Invited firms are added as
 * ``mdcc.com.ph,studio.example`` — never "any address that looks corporate."
 * Twin of ``openclaw/entra_domain.py``.
 */

/** @param {string} [raw] @returns {string[]} */
export function parseEntraDomainAllowlist(raw) {
  const text = String(raw || "")
    .trim()
    .toLowerCase();
  if (!text) return [];
  const out = [];
  const seen = new Set();
  for (const part of text.split(",")) {
    const host = part.trim().replace(/^@+/, "");
    if (!host || seen.has(host)) continue;
    seen.add(host);
    out.push(host);
  }
  return out;
}

/** @param {string} upn */
function hostAfterAt(upn) {
  const at = upn.lastIndexOf("@");
  if (at < 0) return "";
  return upn.slice(at + 1).trim();
}

/**
 * ``alice_studio.com#ext#@tenant.com`` → ``studio.com``.
 * @param {string} upn
 */
export function b2bGuestOriginHost(upn) {
  const u = String(upn || "").trim().toLowerCase();
  const marker = "#ext#";
  if (!u.includes(marker)) return "";
  const local = u.split("@", 1)[0].split(marker, 1)[0];
  const idx = local.lastIndexOf("_");
  if (idx < 0) return "";
  const host = local.slice(idx + 1).trim();
  return host.includes(".") ? host : "";
}

/**
 * True when ``upn`` matches an allowlisted host, or the allowlist is empty.
 * Empty allowlist = accept (``VITE_ENTRA_REQUIRED_DOMAIN`` unset).
 * Exact host match only — no suffix / substring.
 *
 * @param {string} [upn]
 * @param {string} [allowlistCsv]
 * @returns {boolean}
 */
export function entraUpnDomainAllowed(upn, allowlistCsv) {
  const allowed = parseEntraDomainAllowlist(allowlistCsv);
  if (!allowed.length) return true;
  const u = String(upn || "").trim().toLowerCase();
  if (!u.includes("@")) return false;
  const host = hostAfterAt(u);
  if (allowed.includes(host)) return true;
  const origin = b2bGuestOriginHost(u);
  return Boolean(origin) && allowed.includes(origin);
}
