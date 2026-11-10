/** Tech Console face host — same app, different document. Admin-only data. */

export const TECH_CONSOLE_HOSTNAME = "tech.mdcc.online";
export const PORTAL_ORIGIN = "https://www.mdcc.online";

/**
 * @param {{ hostname?: string, href?: string }|null} [loc]
 */
export function isTechConsoleFace(loc = typeof window !== "undefined" ? window.location : null) {
  if (!loc) return false;
  const host = String(loc.hostname || "").toLowerCase();
  if (host === TECH_CONSOLE_HOSTNAME) return true;
  try {
    const href = String(loc.href || "");
    if (!href) return false;
    const q = new URL(href, "https://www.mdcc.online").searchParams.get("face") || "";
    return q.trim().toLowerCase() === "tech";
  } catch {
    return false;
  }
}

export function portalHref() {
  return `${PORTAL_ORIGIN}/`;
}
