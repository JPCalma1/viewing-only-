/**
 * Thin verify-receipts strip for All-Ingest (Bring-in).
 *
 * Lets operators Open preview / Download a few uploaded artifacts without
 * leaving All-Ingest. Full upload log stays in Files; Document Control
 * lineage stays in Docs — not a twin.
 */

import {
  classifyUploadPreviewKind,
  openSignedPreview,
} from "./files_preview_action.js";
import { scheduleSignedPrefetch } from "./signed_download.js";
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";
import { formatBytes } from "./format.js";

export { formatBytes };
export const VERIFY_RECEIPT_CAP = 5;

/**
 * Pure: server rows with a Spaces key, capped for the strip.
 * @param {Array<Record<string, unknown>>|null|undefined} items
 * @param {number} [limit]
 * @returns {Array<Record<string, unknown>>}
 */
export function pickVerifyReceipts(items, limit = VERIFY_RECEIPT_CAP) {
  const cap = Math.max(0, Number(limit) || 0);
  const out = [];
  for (const row of Array.isArray(items) ? items : []) {
    if (!row || typeof row !== "object") continue;
    if (!String(row.key || "").trim()) continue;
    out.push(row);
    if (out.length >= cap) break;
  }
  return out;
}

/**
 * @param {Record<string, unknown>|null|undefined} row
 * @returns {"preview"|"download"|"versions"|"none"}
 */
export function ingestReceiptAction(row) {
  const kind = classifyUploadPreviewKind(row?.filename || row?.relPath);
  if (kind === "image" || kind === "pdf") return "preview";
  if (kind === "step") return "versions";
  if (String(row?.key || "").trim()) return "download";
  return "none";
}

/**
 * @param {{
 *   host: HTMLElement|null,
 *   onSignDownload?: ((spacesKey: string) => Promise<string>) & {
 *     prefetch?: (keys: Iterable<string>) => Promise<unknown>,
 *   },
 *   document?: Document,
 * }} opts
 * @returns {{ refresh: (items: Array<Record<string, unknown>>, meta?: { truncated?: boolean, total?: number }) => void, dispose: () => void }}
 */
export function mountAllIngestReceipts({ host, onSignDownload, document: docRef } = {}) {
  const doc = docRef || host?.ownerDocument || document;
  if (!host) {
    return { refresh() {}, dispose() {} };
  }

  host.classList.add("all-ingest-receipts");
  host.dataset.allIngestReceipts = "1";

  /**
   * @param {Array<Record<string, unknown>>} items
   * @param {{ truncated?: boolean, total?: number }} [meta]
   */
  function refresh(items, meta = {}) {
    host.replaceChildren();
    const total = Number(meta.total) >= 0 ? Number(meta.total) : (Array.isArray(items) ? items.length : 0);
    const rows = pickVerifyReceipts(items, VERIFY_RECEIPT_CAP);
    const truncated = Boolean(meta.truncated);

    const head = doc.createElement("div");
    head.className = "all-ingest-receipts-head";
    head.style.cssText =
      "display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:8px 0 6px;" +
      "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text,#e5e7eb)";

    const summary = doc.createElement("span");
    if (total <= 0) {
      summary.textContent = tr("No server files yet — upload, then verify here before Process.");
    } else {
      summary.textContent = tr("{n} file(s) in this bid — verify before Process").replace(
        "{n}",
        String(total),
      );
    }
    head.appendChild(summary);
    head.appendChild(
      pathwayButton(tr("Open upload log →"), { id: "files" }, { document: doc }),
    );
    head.appendChild(
      pathwayButton(tr("Document Control (lineage) →"), { id: "docs" }, {
        document: doc,
        quiet: true,
      }),
    );
    if (truncated) {
      const note = doc.createElement("span");
      note.style.color = "var(--lux-text-muted,#9aa1ad)";
      note.textContent = tr("List truncated — open a specific bid in Versions for the full set.");
      head.appendChild(note);
    }
    host.appendChild(head);

    if (!rows.length) {
      if (total > 0) {
        const miss = doc.createElement("div");
        miss.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#9aa1ad);margin:0 0 8px";
        miss.textContent = tr(
          "Files are listed above but have no download key yet — use Open upload log, or Refresh after upload completes.",
        );
        host.appendChild(miss);
      }
      return;
    }

    const list = doc.createElement("ul");
    list.className = "all-ingest-receipts-list";
    list.style.cssText =
      "list-style:none;margin:0 0 10px;padding:0;border:1px solid var(--lux-border,#30343c);" +
      "border-radius:6px;background:var(--lux-bg-1,#16181d)";

    for (const row of rows) {
      const li = doc.createElement("li");
      li.style.cssText =
        "display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 10px;" +
        "border-bottom:1px solid var(--lux-border,#30343c);font-size:var(--lux-fs-xs, 0.8rem)";
      li.dataset.receiptKey = String(row.key || "");

      const name = doc.createElement("span");
      name.style.cssText = "flex:1 1 160px;min-width:120px;font-weight:600";
      name.textContent = String(row.filename || row.key || "—");
      name.title = String(row.key || "");

      const metaEl = doc.createElement("span");
      metaEl.style.cssText = "color:var(--lux-text-muted,#9aa1ad);font-size:var(--lux-fs-xs, 0.8rem)";
      const kind = String(row.sourceKind || "—");
      metaEl.textContent = `${kind} · ${formatBytes(row.sizeBytes)}`;

      const actions = doc.createElement("span");
      actions.style.cssText = "display:inline-flex;flex-wrap:wrap;gap:6px;align-items:center";
      const action = ingestReceiptAction(row);

      if (action === "preview" || action === "download") {
        const btn = doc.createElement("button");
        btn.type = "button";
        btn.className = "panel-quick-btn";
        btn.textContent = tr(action === "preview" ? "Preview file" : "Download");
        btn.title = tr(
          action === "preview"
            ? "Preview only (signed, new tab) — not the climb Open"
            : "Download via signed URL",
        );
        btn.addEventListener("click", () => {
          void (async () => {
            btn.disabled = true;
            const result = await openSignedPreview(onSignDownload, String(row.key || ""));
            btn.disabled = false;
            if (!result.ok) {
              btn.title = `${tr("Could not open preview")}: ${result.error || ""}`;
            }
          })();
        });
        actions.appendChild(btn);
      } else if (action === "versions") {
        const stepBtn = pathwayButton(tr("Open in Versions →"), { id: "versions" }, {
          document: doc,
        });
        stepBtn.title = tr(
          "STEP/3D preview is not inline — Process, then Versions → Open the snapshot.",
        );
        actions.appendChild(stepBtn);
      } else {
        const dash = doc.createElement("span");
        dash.textContent = "—";
        actions.appendChild(dash);
      }

      li.appendChild(name);
      li.appendChild(metaEl);
      li.appendChild(actions);
      list.appendChild(li);
    }
    // Drop last border via style on last child
    const last = list.lastElementChild;
    if (last) last.style.borderBottom = "none";
    host.appendChild(list);

    // Warm signed URLs for PDF/PNG so Open preview skips gateway+HEAD next click.
    scheduleSignedPrefetch(
      onSignDownload,
      rows
        .filter((r) => ingestReceiptAction(r) === "preview")
        .map((r) => String(r.key || "")),
    );

    if (total > rows.length) {
      const more = doc.createElement("div");
      more.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#9aa1ad);margin:-4px 0 8px";
      more.textContent = tr("Showing {shown} of {total} — Open upload log for the rest.")
        .replace("{shown}", String(rows.length))
        .replace("{total}", String(total));
      host.appendChild(more);
    }
  }

  return {
    refresh,
    dispose() {
      host.replaceChildren();
    },
  };
}
