/**
 * Image Bank model (pure) — the visual sibling of the parts bank.
 *
 * Where the parts bank (parts_bank.js) answers "have we drawn / priced / built
 * this before?" from the component catalogue, the Image Bank answers "what does
 * it look like?" from reference imagery pulled out of the SAME workspace:
 * renders, site photos, mockups, detail sketches. Both are fed by the one
 * WorkspaceFileProvider, so connecting a workspace lights up both banks.
 *
 * This module is PURE: it normalises provider items / pulled descriptors into
 * one bank-entry shape, dedupes them, filters/sorts for the grid, indexes them
 * by controlling drawing id (so an image pairs with its parts-bank part), and
 * mints the reference token an operator drops into a build. No DOM, no fetch,
 * no Date — the panel and the image cache own those.
 */
import { docIdFromName } from "./parts_bank.js";
import { extensionOf, isImage } from "./workspace_provider.js";

/** True for an item/descriptor that is reference imagery. */
export function isImageItem(item) {
  return isImage(item);
}

/** Filename without its extension: "A-101 Lobby Render.png" -> "A-101 Lobby Render". */
export function labelFromName(name) {
  const n = String(name || "").trim();
  const dot = n.lastIndexOf(".");
  return dot > 0 ? n.slice(0, dot) : n;
}

/**
 * Stable key for dedupe/cache. Prefers the provider item id; falls back to the
 * library + path + name so two descriptors of the same source file collapse
 * even before an id is known.
 */
export function imageKey(item) {
  const it = item && typeof item === "object" ? item : {};
  const id = String(it.id || it.itemId || "").trim();
  if (id) return id;
  const lib = String(it.libraryId || "").trim();
  const path = String(it.path || "").trim();
  const name = String(it.name || "").trim().toLowerCase();
  return [lib, path, name].filter(Boolean).join("|") || name;
}

/**
 * Project a provider item (or a pulled provenance descriptor) into the Image
 * Bank entry shape the panel renders. Never throws.
 *
 * @returns {{
 *   key:string, id:string, name:string, label:string, ext:string,
 *   revisionTag:string, status:string, libraryId:string, path:string,
 *   webUrl:string, sizeBytes:number, modified:string, docId:string,
 *   superseded:boolean
 * }}
 */
export function toBankImage(item) {
  const it = item && typeof item === "object" ? item : {};
  const name = String(it.name || "").trim();
  const status = String(it.status || "").trim().toLowerCase();
  return {
    key: imageKey(it),
    id: String(it.id || it.itemId || "").trim(),
    name,
    label: labelFromName(name),
    ext: extensionOf(name),
    revisionTag: String(it.revisionTag || it.revision || "").trim(),
    status,
    libraryId: String(it.libraryId || "").trim(),
    path: String(it.path || "").trim(),
    webUrl: String(it.webUrl || "").trim(),
    sizeBytes: Math.max(0, Number(it.sizeBytes) || 0),
    modified: String(it.modified || "").trim(),
    // Pairs an image with its parts-bank part (same controlling drawing id).
    docId: docIdFromName(name),
    superseded: status === "superseded",
  };
}

/**
 * Dedupe a list of bank images by key. When the same source appears twice, a
 * `current` revision beats a `superseded` one; otherwise last-writer wins (a
 * freshly pulled descriptor refreshes an earlier stub).
 *
 * @param {Array<object>} images already-projected bank images
 */
export function dedupeImages(images) {
  const byKey = new Map();
  for (const img of Array.isArray(images) ? images : []) {
    if (!img || !img.key) continue;
    const prev = byKey.get(img.key);
    if (!prev) {
      byKey.set(img.key, img);
      continue;
    }
    // Keep the non-superseded one; if neither/both, prefer the newer entry.
    if (prev.superseded && !img.superseded) byKey.set(img.key, img);
    else if (!prev.superseded && img.superseded) {
      /* keep prev */
    } else byKey.set(img.key, img);
  }
  return [...byKey.values()];
}

/** Normalize + dedupe in one step (the panel's main intake). */
export function buildImageBank(items) {
  return dedupeImages((Array.isArray(items) ? items : []).filter(isImageItem).map(toBankImage));
}

/**
 * JB-2 (ARTIFACT_JAILBREAKS.md): the Images picker keeps images ONLY — by
 * design — but it used to discard everything else silently, so operators
 * thought SharePoint "lost" their DWG/PDF. Split the pull so the host can
 * say what was kept and what was skipped.
 * @param {Array<object>} items picker selections
 * @returns {{ images: object[], skipped: object[] }}
 */
export function splitImagePull(items) {
  const list = Array.isArray(items) ? items : [];
  const images = [];
  const skipped = [];
  for (const it of list) (isImageItem(it) ? images : skipped).push(it);
  return { images, skipped };
}

/**
 * The honesty line for a filtered pull — names the filter and the door the
 * other files actually belong to (never a silent discard).
 * @param {number} kept
 * @param {number} skippedCount
 */
export function imagePullSkipNote(kept, skippedCount) {
  return (
    `Pulled ${kept} image${kept === 1 ? "" : "s"} · skipped ${skippedCount} other file${skippedCount === 1 ? "" : "s"} — ` +
    "this picker takes reference images only. DWG / PDF / CAD files belong in the bid package: Add Files → From SharePoint, then Request reprocess → Approve → Open in Versions."
  );
}

/**
 * Split + speak in one call (what the host wires to the image picker):
 * keeps images, says the skip note, counts a filtered-to-zero pull.
 * @param {Array<object>} items picker selections
 * @param {{ notify?: (kind: string, msg: string, extra?: object) => void, noteFriction?: (signal: string, panel: string) => void }} [hooks]
 * @returns {object[]} the image items to stage
 */
export function filterImagePullWithHonesty(items, hooks = {}) {
  const { images, skipped } = splitImagePull(items);
  if (skipped.length) {
    try {
      hooks.notify?.("info", imagePullSkipNote(images.length, skipped.length), { source: "image_bank" });
    } catch {
      /* toast is advisory */
    }
  }
  if (!images.length && skipped.length) {
    try {
      hooks.noteFriction?.("integration_fail:image_pull_filtered", "image_bank");
    } catch {
      /* best-effort side hook */
    }
  }
  return images;
}

/** Case-insensitive search across name, path, revision, and doc id. */
export function filterImages(images, query) {
  const q = String(query || "").trim().toLowerCase();
  const list = Array.isArray(images) ? images : [];
  if (!q) return list;
  return list.filter((img) => {
    const hay = `${img.name} ${img.path} ${img.revisionTag} ${img.docId}`.toLowerCase();
    return hay.includes(q);
  });
}

/** Sort for the grid: name | modified (newest first) | size (largest first). */
export function sortImages(images, by = "name") {
  const list = [...(Array.isArray(images) ? images : [])];
  if (by === "modified") {
    return list.sort((a, b) => String(b.modified).localeCompare(String(a.modified)));
  }
  if (by === "size") return list.sort((a, b) => b.sizeBytes - a.sizeBytes);
  return list.sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

/**
 * Index images by controlling drawing id + library, so a parts-bank part can
 * ask "show me reference imagery for A-101" and the panel can group by library.
 */
export function indexImages(images) {
  const byDoc = new Map();
  const byLibrary = new Map();
  for (const img of Array.isArray(images) ? images : []) {
    if (!img) continue;
    if (img.docId) {
      if (!byDoc.has(img.docId)) byDoc.set(img.docId, []);
      byDoc.get(img.docId).push(img);
    }
    const lib = img.libraryId || "";
    if (!byLibrary.has(lib)) byLibrary.set(lib, []);
    byLibrary.get(lib).push(img);
  }
  return { byDoc, byLibrary, total: (Array.isArray(images) ? images : []).length };
}

/** Reference images attached to a parts-bank doc id ("A-101"). */
export function imagesForDoc(index, docId) {
  const id = String(docId || "").trim().toUpperCase();
  if (!id || !index || !(index.byDoc instanceof Map)) return [];
  return index.byDoc.get(id) || [];
}

/**
 * The token an operator drops into a build to cite an image. A standard
 * markdown image so it renders in feedback / notes / the LLM box, with the
 * revision in the alt text for traceability. Falls back to the data URL when
 * the source has no canonical web URL.
 *
 * @param {object} img a bank image (optionally with a resolved `url`)
 */
export function imageReferenceToken(img) {
  const it = img && typeof img === "object" ? img : {};
  const label = it.label || labelFromName(it.name) || "image";
  const rev = it.revisionTag ? ` ${it.revisionTag}` : "";
  const href = String(it.webUrl || it.url || "").trim() || "#";
  return `![${label}${rev}](${href})`;
}

/**
 * The structured chip emitted on the bus when an image is referenced into the
 * build, so any surface (LLM box, decision strip, timeline) can react.
 *
 * @param {object} img a bank image (optionally with a resolved `url`)
 */
export function imageReferenceChip(img) {
  const it = img && typeof img === "object" ? img : {};
  return {
    kind: "image",
    itemId: it.id || it.key || "",
    name: it.name || "",
    label: it.label || labelFromName(it.name) || "",
    revisionTag: it.revisionTag || "",
    docId: it.docId || "",
    webUrl: it.webUrl || "",
    url: it.url || "",
    token: imageReferenceToken(it),
  };
}

