/**
 * Return diff face — beside the Return button: what this pack carries that the
 * last Return did not (RECONCILIATION_LOOP.md §2 Return leg; FABLE_3_0 C2).
 * Reads GET /v1/deliverables/{id}/sharepoint-return/diff. Counts, never a
 * percent; first Return says so; a failed read paints nothing (never a fake).
 */

import { tr } from "./i18n.js";

/**
 * @param {(path: string) => Promise<any>} gatewayFetchJson
 * @param {{ prefix: string, deliverableId: string }} p
 * @returns {Promise<{ line: string, first: boolean, new: string[], changed: string[], dropped: string[] }|null>}
 */
export async function fetchReturnDiff(gatewayFetchJson, { prefix, deliverableId }) {
  const id = String(deliverableId || "").trim();
  const pfx = String(prefix || "").trim();
  if (!id || !pfx || typeof gatewayFetchJson !== "function") return null;
  try {
    const data = await gatewayFetchJson(
      `/v1/deliverables/${encodeURIComponent(id)}/sharepoint-return/diff?prefix=${encodeURIComponent(pfx)}`,
    );
    if (!data || typeof data !== "object" || !String(data.line || "").trim()) return null;
    return {
      line: String(data.line).trim(),
      first: Boolean(data.first),
      new: Array.isArray(data.new) ? data.new : [],
      changed: Array.isArray(data.changed) ? data.changed : [],
      dropped: Array.isArray(data.dropped) ? data.dropped : [],
    };
  } catch {
    return null;
  }
}

/**
 * One muted line under the Return button; the title lists the names.
 * @param {HTMLElement} actionsEl
 * @param {Document} doc
 * @param {ReturnType<typeof fetchReturnDiff> extends Promise<infer T> ? T : never} diff
 */
export function paintReturnDiff(actionsEl, doc, diff) {
  if (!actionsEl || !diff) return null;
  let note = actionsEl.querySelector("[data-return-diff]");
  if (!note) {
    note = doc.createElement("div");
    note.dataset.returnDiff = "1";
    note.style.cssText = "font-size:var(--lux-fs-sm, 0.875rem);color:var(--lux-text-muted, #9aa1ad);margin-top:4px";
    actionsEl.appendChild(note);
  }
  note.textContent = `${tr("This Return")} · ${diff.line}`;
  const names = [
    diff.new.length ? `${tr("New")}: ${diff.new.join(", ")}` : "",
    diff.changed.length ? `${tr("Changed")}: ${diff.changed.join(", ")}` : "",
    diff.dropped.length ? `${tr("No longer included")}: ${diff.dropped.join(", ")}` : "",
  ].filter(Boolean);
  note.title = names.join("\n") || tr("Compared by file name and checksum against the last successful Return.");
  return note;
}

/**
 * Fetch + paint. Best-effort: nothing painted when the read fails or the host is gone.
 * @param {{ actionsEl: HTMLElement, document: Document, gatewayFetchJson: Function, prefix: string, deliverableId: string }} p
 */
export async function mountReturnDiff({ actionsEl, document: doc, gatewayFetchJson, prefix, deliverableId }) {
  const diff = await fetchReturnDiff(gatewayFetchJson, { prefix, deliverableId });
  if (!diff || actionsEl?.isConnected === false) return null;
  return paintReturnDiff(actionsEl, doc, diff);
}

export default { fetchReturnDiff, mountReturnDiff, paintReturnDiff };
