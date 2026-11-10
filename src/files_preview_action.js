/**
 * Bring-In Files row actions — what Open does per extension.
 *
 * UAT (direct): testers expect PDF/PNG/STEP preview in Bring In; the upload
 * log only had names. PDF/PNG can open via signed download; STEP/3D needs
 * Process → Versions → Open (not invent a STEP viewer in the log).
 *
 * Object keys: when upload carried ``source_type``, mint_batch stores the file
 * at ``{prefix}/_uploads/{source_type}/{rel_path}`` while the Files API still
 * returns the bare ``relPath``. Preview must rebuild that lane or sign 404s.
 */

import { normalizeBidPrefix } from "./bid_prefix.js";

/**
 * @param {string} relPath
 * @returns {"image"|"pdf"|"step"|"other"}
 */
export function classifyUploadPreviewKind(relPath) {
  const name = String(relPath || "").trim();
  const ext = (name.split(".").pop() || "").toLowerCase();
  if (["png", "jpg", "jpeg", "webp", "gif", "bmp"].includes(ext)) return "image";
  if (ext === "pdf") return "pdf";
  if (["step", "stp", "stpz", "ifc", "xkt"].includes(ext)) return "step";
  return "other";
}

/**
 * Rel path under the bid prefix (applies ``_uploads/<sourceType>/`` lane).
 * @param {string} relPath
 * @param {string} [sourceType]
 * @returns {string}
 */
export function uploadObjectRelPath(relPath, sourceType = "") {
  let rel = String(relPath || "").replace(/^\/+/, "");
  if (!rel) return "";
  if (rel.startsWith("_uploads/")) return rel;
  const st = String(sourceType || "")
    .trim()
    .toLowerCase();
  if (st) return `_uploads/${st}/${rel}`;
  return rel;
}

/**
 * Spaces object key for an upload-log row under project/bid.
 * Prefer server-authored ``spacesKey`` / ``keyPrefix`` (flat MDCC aggregates
 * nested bids; rebuilding from the selected ``_legacy`` bid yields NoSuchKey).
 * @param {string} project
 * @param {string} bid
 * @param {string} relPath
 * @param {{ root?: string, flatProject?: string, sourceType?: string, keyPrefix?: string, spacesKey?: string }} [opts]
 * @returns {string}
 */
export function spacesKeyForUploadRow(project, bid, relPath, opts = {}) {
  const absolute = String(opts.spacesKey || "")
    .trim()
    .replace(/^\/+/, "");
  if (absolute) return absolute;

  const rel = uploadObjectRelPath(relPath, opts.sourceType);
  const rowPrefix = String(opts.keyPrefix || "")
    .trim()
    .replace(/^\/+|\/+$/g, "");
  if (rowPrefix && rel) return `${rowPrefix}/${rel}`;

  const proj = String(project || "").trim();
  const bidSlug = String(bid || "").trim();
  // Require both segments — normalizeBidPrefix alone would flatten a lone
  // bid into luxon/mdcc/<bid> and hide a missing project selection.
  if (!proj || !bidSlug || !rel) return "";
  const prefix = normalizeBidPrefix(`${proj}/${bidSlug}`, {
    ...opts,
    flatProject: opts.flatProject || proj,
  });
  if (!prefix) return "";
  return `${prefix}/${rel}`;
}

/**
 * @param {{ relPath?: string }|null|undefined} row
 * @returns {{ canOpen: boolean, kind: string, buttonLabel: string, title: string }}
 */
function _rowStatus(row) {
  return String(row?.status || "").trim().toLowerCase();
}

function _needsProcessCad(row, kind) {
  if (kind === "step") return true;
  const source = String(row?.sourceType || "").trim().toLowerCase();
  if (source === "cad" && kind === "other") return true;
  return false;
}

export function uploadRowOpenAffordance(row) {
  const kind = classifyUploadPreviewKind(row?.relPath || row?.filename);
  const status = _rowStatus(row);
  if (["error", "failed"].includes(status)) {
    return {
      canOpen: false,
      kind: "error",
      pathwayId: "bid_upload",
      buttonLabel: "Add files →",
      title: "Upload error — retry in Add Files",
    };
  }
  if (["pending", "uploading", "queued"].includes(status)) {
    return {
      canOpen: false,
      kind: "pending",
      pathwayId: "bid_upload",
      buttonLabel: "Add files →",
      title: "Not registered yet — finish Add Files, then Request reprocess",
    };
  }
  if (kind === "image" || kind === "pdf") {
    return {
      canOpen: true,
      kind,
      buttonLabel: "Preview file",
      title: "Preview only. Open the version on Versions.",
    };
  }
  if (_needsProcessCad(row, kind)) {
    return {
      canOpen: false,
      kind: kind === "step" ? "step" : "cad",
      pathwayId: "versions",
      buttonLabel: "Request reprocess",
      title:
        "A 3D preview is not in this list. Next: Request reprocess, then Open the version.",
    };
  }
  return {
    canOpen: false,
    kind,
    buttonLabel: "—",
    title: "No inline preview for this file type in the upload log",
  };
}

/**
 * Open a Spaces object via signed GET in a new tab.
 * Opens the blank tab synchronously so popup blockers do not fire after await.
 *
 * @param {(spacesKey: string) => Promise<string>} onSignDownload
 * @param {string} spacesKey
 * @param {{ windowObj?: Window }} [opts]
 * @returns {Promise<{ ok: boolean, error?: string }>}
 */
/**
 * Sign a Spaces object for peek — no tab. Files peek uses this, then
 * `openFilePeek`. Tab open stays the CORS fallback.
 * @param {(spacesKey: string) => Promise<string>} onSignDownload
 * @param {string} spacesKey
 * @returns {Promise<{ ok: boolean, url?: string, error?: string }>}
 */
export async function signUploadPreviewUrl(onSignDownload, spacesKey) {
  const key = String(spacesKey || "")
    .trim()
    .replace(/^\/+/, "");
  if (!key) return { ok: false, error: "empty key" };
  if (typeof onSignDownload !== "function") {
    return { ok: false, error: "sign not wired" };
  }
  try {
    const url = await onSignDownload(key);
    if (!url) throw new Error("empty signed url");
    return { ok: true, url };
  } catch (e) {
    return { ok: false, error: String(e?.message || e || "sign failed") };
  }
}

export async function openSignedPreview(onSignDownload, spacesKey, opts = {}) {
  const key = String(spacesKey || "")
    .trim()
    .replace(/^\/+/, "");
  if (!key) return { ok: false, error: "empty key" };
  if (typeof onSignDownload !== "function") {
    return { ok: false, error: "sign not wired" };
  }
  const win = opts.windowObj || (typeof window !== "undefined" ? window : null);
  if (!win) return { ok: false, error: "no window" };
  const previewWin = win.open("about:blank", "_blank");
  try {
    const url = await onSignDownload(key);
    if (!url) throw new Error("empty signed url");
    if (previewWin && !previewWin.closed) {
      previewWin.location.href = url;
    } else {
      win.open(url, "_blank", "noopener,noreferrer");
    }
    return { ok: true };
  } catch (e) {
    try {
      previewWin?.close?.();
    } catch {
      /* ignore */
    }
    return { ok: false, error: String(e?.message || e || "sign failed") };
  }
}
