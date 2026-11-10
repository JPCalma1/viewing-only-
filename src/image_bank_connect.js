/**
 * Image Bank connect hint — workspace hooks missing (guest / unwired).
 * Named next move is Chat (IT token) + Help (who grants), not a toast-only yank.
 */

import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";

export const IMAGE_BANK_CONNECT_ADD = "Connect a workspace to add reference images.";
export const IMAGE_BANK_CONNECT_BROWSE =
  "Connect a workspace to browse reference images.";
export const IMAGE_BANK_EMPTY_LEAD =
  "No reference images yet. Pull renders, photos, mockups and detail sketches from the same workspace as your parts.";

/**
 * @param {HTMLElement|null|undefined} host
 */
export function appendImageBankConnectActions(host) {
  if (!host) return host;
  host.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
  host.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
  return host;
}

/**
 * Empty-bank CTA: picker when wired, Chat+Help when guest.
 * @param {HTMLElement} empty
 * @param {{
 *   doc: Document,
 *   createEl: (doc: Document, tag: string, opts?: object) => HTMLElement,
 *   wired: boolean,
 *   onAdd: () => void,
 * }} opts
 */
export function fillImageBankEmpty(empty, opts) {
  if (!empty) return;
  const doc = opts.doc;
  const el = opts.createEl;
  empty.innerHTML = "";
  empty.appendChild(el(doc, "div", { text: IMAGE_BANK_EMPTY_LEAD }));
  if (opts.wired) {
    // R6 calm: the toolbar already carries the filled Add button — the empty
    // state's copy links to the same action instead of filling twice.
    const cta = el(doc, "button", {
      cls: "image-bank-btn",
      text: "Add from SharePoint",
      attrs: { type: "button" },
    });
    cta.addEventListener("click", opts.onAdd);
    empty.appendChild(cta);
    return;
  }
  appendImageBankConnectActions(empty);
}

/**
 * Status + toast when Add / browse hooks are missing.
 * @param {HTMLElement|null|undefined} statusEl
 * @param {"add"|"browse"} kind
 * @param {(kind: string, msg: string, meta: object) => void} [notify]
 */
export function markImageBankUnwired(statusEl, kind, notify) {
  const msg = kind === "add" ? IMAGE_BANK_CONNECT_ADD : IMAGE_BANK_CONNECT_BROWSE;
  if (kind === "add" && typeof notify === "function") {
    try {
      notify("info", msg, { source: "image_bank" });
    } catch {
      /* toast is best-effort */
    }
  }
  if (!statusEl) return;
  statusEl.textContent = msg;
  appendImageBankConnectActions(statusEl);
}
