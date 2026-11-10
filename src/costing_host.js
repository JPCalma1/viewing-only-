/** Costing face host — same app, ?face=costing document. */

export const PORTAL_ORIGIN = "https://www.mdcc.online";

/**
 * @param {{ hostname?: string, href?: string }|null} [loc]
 */
export function isCostingFace(loc = typeof window !== "undefined" ? window.location : null) {
  if (!loc) return false;
  try {
    const href = String(loc.href || "");
    if (!href) return false;
    const q = new URL(href, PORTAL_ORIGIN).searchParams.get("face") || "";
    return q.trim().toLowerCase() === "costing";
  } catch {
    return false;
  }
}

export function portalHref() {
  return `${PORTAL_ORIGIN}/`;
}
