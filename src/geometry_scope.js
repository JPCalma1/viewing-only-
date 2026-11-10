/**
 * A geometry URL belongs to this snapshot only when its path is under the prefix.
 * An unnamed prefix keeps the URL, so older manifests still open.
 */

export function manifestScopePrefix(manifest) {
  const body = manifest && typeof manifest === "object" ? manifest : null;
  const spaces = body && body.spaces && typeof body.spaces === "object" ? body.spaces : null;
  const fromSpaces = spaces ? String(spaces.keyPrefix || "").trim() : "";
  if (fromSpaces) return fromSpaces.replace(/^\/+|\/+$/g, "");
  const viewer = body && body.viewer && typeof body.viewer === "object" ? body.viewer : null;
  const fromViewer = viewer ? String(viewer.spacesKeyPrefix || "").trim() : "";
  return fromViewer.replace(/^\/+|\/+$/g, "");
}

export function geometryUrlInScope(url, prefix) {
  const scope = String(prefix || "").replace(/^\/+|\/+$/g, "");
  if (!scope) return true;
  const text = String(url || "").trim();
  if (!text) return false;
  let path = text;
  if (/^https?:\/\//i.test(text)) {
    try {
      path = new URL(text).pathname;
    } catch {
      return false;
    }
  }
  const norm = `/${String(path).replace(/^\/+/, "").split("?")[0].split("#")[0]}`;
  return norm.startsWith(`/${scope}/`);
}

/** Manifest artifact URL for this bid. Empty when the URL is missing or another bid. */
export function scopedArtifactUrl(url, manifest) {
  const text = typeof url === "string" ? url.trim() : "";
  if (!text || !geometryUrlInScope(text, manifestScopePrefix(manifest))) return "";
  return text;
}
