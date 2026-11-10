/**
 * Native PDF / image peek — blob URL, no new dependency (JB-7 native slice).
 * Peek before pull. DWG / DOCX / STEP stay honest: no preview.
 */

import { tr } from "../i18n.js";
import { pathwayButton } from "../pathway_button.js";

const IMAGE_EXT = new Set(["png", "jpg", "jpeg", "webp", "gif", "bmp"]);

/**
 * @param {string} name
 * @returns {"image"|"pdf"|"none"}
 */
export function classifyPeekKind(name) {
  const ext = String(name || "")
    .trim()
    .split(".")
    .pop()
    .toLowerCase();
  if (IMAGE_EXT.has(ext)) return "image";
  if (ext === "pdf") return "pdf";
  return "none";
}

/**
 * @param {{ name?: string, contentBlob?: Blob, file?: File, downloadUrl?: string }|null|undefined} item
 * @returns {{ kind: "image"|"pdf"|"none", blob: Blob|null, url: string }}
 */
export function peekSource(item) {
  const kind = classifyPeekKind(item?.name || item?.filename || item?.relPath);
  const blob =
    item?.contentBlob instanceof Blob
      ? item.contentBlob
      : item?.file instanceof File
        ? item.file
        : null;
  const url = String(item?.downloadUrl || "").trim();
  return { kind, blob, url };
}

/** @param {object|null|undefined} item */
export function canOfferPeek(item) {
  return peekSource(item).kind !== "none";
}

function closePeekOverlay(overlay, objectUrl) {
  try {
    overlay?.remove?.();
  } catch {
    /* ignore */
  }
  if (objectUrl && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
    try {
      URL.revokeObjectURL(objectUrl);
    } catch {
      /* ignore */
    }
  }
}

/**
 * Open a peek overlay. Blob / downloadUrl shows the file; missing bytes
 * name Pull → Files — never a fake preview.
 *
 * @param {object} item
 * @param {{ document?: Document, fetchImpl?: typeof fetch }} [opts]
 * @returns {Promise<{ ok: boolean, reason?: string }>}
 */
export async function openFilePeek(item, opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  if (!doc) return { ok: false, reason: "no document" };
  const src = peekSource(item);
  if (src.kind === "none") return { ok: false, reason: "no preview" };

  const overlay = doc.createElement("div");
  overlay.dataset.workspacePeekOverlay = "1";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-label", tr("Peek"));
  overlay.style.cssText =
    "position:fixed;inset:0;z-index:80;background:rgba(8,10,14,.78);display:flex;" +
    "flex-direction:column;align-items:stretch;padding:16px;";

  const bar = doc.createElement("div");
  bar.style.cssText = "display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;";
  const title = doc.createElement("div");
  title.style.cssText = "color:#e5e7eb;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;";
  title.textContent = String(item?.name || tr("Peek"));
  const closeBtn = doc.createElement("button");
  closeBtn.type = "button";
  closeBtn.textContent = tr("Close peek");
  closeBtn.className = "panel-quick-btn";
  bar.append(title, closeBtn);
  overlay.appendChild(bar);

  const body = doc.createElement("div");
  body.style.cssText =
    "flex:1;min-height:0;background:#111318;border:1px solid #30343c;border-radius:8px;" +
    "display:flex;align-items:center;justify-content:center;overflow:auto;";
  overlay.appendChild(body);
  doc.body.appendChild(overlay);

  let objectUrl = "";
  const dismiss = () => closePeekOverlay(overlay, objectUrl);
  closeBtn.addEventListener("click", dismiss);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) dismiss();
  });

  let blob = src.blob;
  if (!blob && src.url) {
    const doFetch = opts.fetchImpl || (typeof fetch !== "undefined" ? fetch : null);
    if (doFetch) {
      try {
        const r = await doFetch(src.url, { cache: "no-store" });
        if (r.ok) blob = await r.blob();
      } catch {
        /* fall through to honest empty */
      }
    }
  }

  if (!blob) {
    const empty = doc.createElement("div");
    empty.style.cssText = "color:#c5cad3;font-size:var(--lux-fs-xs, 0.8rem);padding:16px;text-align:center;";
    empty.textContent = tr(
      "No file bytes on this listing — Pull into the bid, then Preview in Files.",
    );
    empty.appendChild(doc.createElement("br"));
    empty.appendChild(pathwayButton(tr("Open Files →"), { id: "files" }));
    body.appendChild(empty);
    return { ok: false, reason: "no bytes" };
  }

  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    dismiss();
    return { ok: false, reason: "no object url" };
  }
  objectUrl = URL.createObjectURL(blob);
  if (src.kind === "image") {
    const img = doc.createElement("img");
    img.alt = String(item?.name || tr("Peek"));
    img.src = objectUrl;
    img.style.cssText = "max-width:100%;max-height:100%;object-fit:contain;";
    body.appendChild(img);
  } else {
    const frame = doc.createElement("iframe");
    frame.title = String(item?.name || tr("Peek"));
    frame.src = objectUrl;
    frame.style.cssText = "width:100%;height:100%;border:0;background:#fff;";
    body.appendChild(frame);
  }
  return { ok: true };
}

/**
 * Peek control on a picker row. Click does not toggle select.
 * @param {HTMLElement} row
 * @param {object} item
 * @param {{ document?: Document, fetchImpl?: typeof fetch }} [opts]
 * @returns {HTMLButtonElement|null}
 */
export function appendPeekControl(row, item, opts = {}) {
  if (!row || !canOfferPeek(item)) return null;
  const doc = opts.document || row.ownerDocument || document;
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "panel-quick-btn";
  btn.dataset.workspacePeek = "1";
  btn.textContent = tr("Peek");
  btn.title = tr("Peek PDF or image — not a pull");
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    void openFilePeek(item, opts);
  });
  row.appendChild(btn);
  return btn;
}

