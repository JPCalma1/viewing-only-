/**
 * WorkspaceFileProvider — the deeper-integration seam (pure).
 *
 * One narrow contract that both the mock SharePoint (this sprint) and a real
 * server-side Microsoft Graph provider (a later sprint) implement, so the UI
 * (connect overlay, picker, "From SharePoint" segment) and the ingest path
 * never learn which is underneath. The shape deliberately mirrors Microsoft
 * Graph's drive model:
 *
 *   - `listLibraries()`            -> document libraries (Graph: drives)
 *   - `listFolder(folderId)`       -> children of a folder/library root
 *   - `getItem(itemId)`            -> one item, with content for files
 *   - `putItem(folderId, file)`    -> write-back (Graph: PUT .../content)
 *
 * This module is PURE: it defines the contract, normalizes items to one shape,
 * derives file categories + provenance, and validates that an implementation
 * honours the four methods. No DOM, no fetch, no `Date`. Concrete providers
 * (mock or real) live in their own files and are lazy-loaded by the host.
 *
 * Normalized item shape (what every provider must return):
 *   {
 *     id: string,            // stable item id within the provider
 *     name: string,          // display/file name
 *     kind: "folder"|"file",
 *     sizeBytes: number,     // 0 for folders
 *     modified: string,      // ISO-8601 (or "")
 *     revisionTag: string,   // document-control revision (e.g. "Rev C"), or ""
 *     webUrl: string,        // canonical link back to the source
 *     mimeType: string,      // "" for folders
 *     category: string,      // drawing|model|document|data|folder|other
 *     status: string,        // "" | "current" | "superseded"
 *   }
 */

/** The four methods every WorkspaceFileProvider must implement. */
export const PROVIDER_METHODS = Object.freeze([
  "listLibraries",
  "listFolder",
  "getItem",
  "putItem",
]);

/** Item kinds. */
export const ITEM_KIND = Object.freeze({ FOLDER: "folder", FILE: "file" });

/** Where a pulled file came from (stamped into the ingest record). */
export const PROVENANCE_SOURCE = "sharepoint";

// Extension -> coarse construction category. Drives picker icons and gives the
// docs/document-control teaching step something concrete to point at.
const EXT_CATEGORY = Object.freeze({
  pdf: "document",
  doc: "document",
  docx: "document",
  txt: "document",
  dwg: "drawing",
  dxf: "drawing",
  ifc: "model",
  rvt: "model",
  nwd: "model",
  glb: "model",
  gltf: "model",
  xlsx: "data",
  xls: "data",
  csv: "data",
  // Reference imagery (the Image Bank seam): renders / photos / sketches / mockups
  // pulled from the same workspace and cited in a build.
  png: "image",
  jpg: "image",
  jpeg: "image",
  gif: "image",
  webp: "image",
  svg: "image",
  bmp: "image",
  tif: "image",
  tiff: "image",
  avif: "image",
});

const MIME_BY_EXT = Object.freeze({
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
  dwg: "application/acad",
  dxf: "image/vnd.dxf",
  ifc: "application/x-step",
  rvt: "application/octet-stream",
  nwd: "application/octet-stream",
  glb: "model/gltf-binary",
  gltf: "model/gltf+json",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  csv: "text/csv",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  bmp: "image/bmp",
  tif: "image/tiff",
  tiff: "image/tiff",
  avif: "image/avif",
});

/** Lowercase extension without the dot (`"A-101.PDF"` -> `"pdf"`). */
export function extensionOf(name) {
  const n = String(name || "");
  const dot = n.lastIndexOf(".");
  if (dot < 0 || dot === n.length - 1) return "";
  return n.slice(dot + 1).toLowerCase();
}

/** Coarse construction category for a filename. */
export function categoryForName(name) {
  return EXT_CATEGORY[extensionOf(name)] || "other";
}

/** Best-effort MIME type for a filename. */
export function mimeForName(name) {
  return MIME_BY_EXT[extensionOf(name)] || "application/octet-stream";
}

/** Human-friendly size (`1536` -> `"1.5 KB"`). Folders/0 -> `""`. */
export function formatBytes(n) {
  const bytes = Number(n);
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = bytes;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  const rounded = v >= 100 || i === 0 ? Math.round(v) : Math.round(v * 10) / 10;
  return `${rounded} ${units[i]}`;
}

/**
 * Coerce a raw provider item to the normalized shape with safe defaults.
 * Never throws — unknown/garbage input yields a benign file stub.
 */
export function normalizeItem(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const kind = r.kind === ITEM_KIND.FOLDER ? ITEM_KIND.FOLDER : ITEM_KIND.FILE;
  const name = String(r.name || "").trim();
  const isFolderKind = kind === ITEM_KIND.FOLDER;
  const sizeBytes = isFolderKind ? 0 : Math.max(0, Number(r.sizeBytes) || 0);
  return {
    id: String(r.id || "").trim(),
    name,
    kind,
    sizeBytes,
    modified: String(r.modified || "").trim(),
    revisionTag: String(r.revisionTag || "").trim(),
    // Graph change stamps (TARGET_STATE P2): cTag moves only when content
    // changes, eTag on any change. Machine revision — revisionTag stays the
    // human label. Blank when the provider has none (mock, old receipts).
    eTag: String(r.eTag || "").trim(),
    cTag: String(r.cTag || "").trim(),
    webUrl: String(r.webUrl || "").trim(),
    mimeType: isFolderKind ? "" : String(r.mimeType || mimeForName(name)),
    category: isFolderKind ? "folder" : r.category || categoryForName(name),
    status: String(r.status || "").trim(),
  };
}

/** @param {{kind?: string}} item */
export function isFolder(item) {
  return !!item && item.kind === ITEM_KIND.FOLDER;
}

/** @param {{kind?: string}} item */
export function isFile(item) {
  return !!item && item.kind === ITEM_KIND.FILE;
}

/**
 * True when an item is reference imagery (the Image Bank seam). Trusts an
 * explicit `category: "image"` from the provider, else falls back to the
 * filename extension so callers work against any provider.
 *
 * @param {{kind?: string, category?: string, name?: string}} item
 */
export function isImage(item) {
  if (!item || item.kind === ITEM_KIND.FOLDER) return false;
  if (String(item.category || "").toLowerCase() === "image") return true;
  return categoryForName(item.name) === "image";
}

/** True when an item is a superseded/replaced revision (document control). */
export function isSuperseded(item) {
  return !!item && String(item.status || "").toLowerCase() === "superseded";
}

/**
 * Build the provenance record stamped onto a pulled file's ingest entry, so
 * document-control lineage (where it came from, which revision) is real — not
 * decorative. Extra fields (libraryId, path, workspaceId) are merged in.
 */
export function itemProvenance(item, extra = {}) {
  const it = item && typeof item === "object" ? item : {};
  return {
    source: PROVENANCE_SOURCE,
    itemId: String(it.id || ""),
    name: String(it.name || ""),
    webUrl: String(it.webUrl || ""),
    revisionTag: String(it.revisionTag || ""),
    eTag: String(it.eTag || ""),
    cTag: String(it.cTag || ""),
    ...(extra && typeof extra === "object" ? extra : {}),
  };
}

/**
 * Validate that `impl` honours the WorkspaceFileProvider contract. Throws a
 * TypeError naming the first missing method. Returns `impl` for chaining so a
 * host can do `const p = assertProvider(createMockSharePointProvider())`.
 */
export function assertProvider(impl) {
  if (!impl || typeof impl !== "object") {
    throw new TypeError("WorkspaceFileProvider: expected a provider object");
  }
  for (const m of PROVIDER_METHODS) {
    if (typeof impl[m] !== "function") {
      throw new TypeError(`WorkspaceFileProvider: missing method "${m}()"`);
    }
  }
  return impl;
}

