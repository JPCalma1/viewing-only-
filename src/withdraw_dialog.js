/**
 * Issue dialogs (Return consent, Approve, revoke) paint on the document.
 * The Issue column is too narrow to hold them. The dialog names the bid
 * it was opened for so a late paint cannot be read as another bid.
 */

import { hostWithdrawModal } from "./withdraw_modal_host.js";
import { parseBidPrefixForViewer } from "./versions_bid_helpers.js";

/**
 * @param {{
 *   modalRoot: HTMLElement,
 *   modalCard: HTMLElement,
 *   el: (tag: string, opts?: object, children?: unknown[]) => HTMLElement,
 *   title: string,
 *   contentNodes?: unknown[],
 *   footerNodes?: unknown[],
 *   prefix?: string,
 *   styleInline?: (node: HTMLElement, css: string) => void,
 * }} opts
 */
export function presentWithdrawDialog(opts) {
  const modalRoot = opts.modalRoot;
  const modalCard = opts.modalCard;
  const el = opts.el;
  const doc = modalRoot?.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!modalRoot || !modalCard || typeof el !== "function" || !doc) return false;
  hostWithdrawModal(modalRoot, doc);
  const prefix = String(opts.prefix || "").trim();
  const parsed = parseBidPrefixForViewer(prefix);
  modalRoot.setAttribute("role", "dialog");
  modalRoot.setAttribute("aria-modal", "true");
  modalRoot.dataset.bidPrefix = prefix;
  modalRoot.dataset.bidProject = String(parsed?.project || "");
  modalRoot.dataset.bid = String(parsed?.bid || "");
  const labelId = "luxon-withdraw-dialog-title";
  modalRoot.setAttribute("aria-labelledby", labelId);
  modalCard.innerHTML = "";
  const title = el("div", { text: String(opts.title || "") });
  title.id = labelId;
  if (typeof opts.styleInline === "function") {
    opts.styleInline(title, "font-weight:600;font-size:var(--lux-fs-sm, 0.875rem);margin-bottom:8px;color:#d2d6dc");
  }
  modalCard.appendChild(title);
  const body = el("div");
  for (const node of opts.contentNodes || []) {
    if (node == null) continue;
    body.appendChild(typeof node === "string" ? doc.createTextNode(node) : node);
  }
  modalCard.appendChild(body);
  const footer = el("div", { cls: "panel-quick-actions" });
  if (typeof opts.styleInline === "function") {
    opts.styleInline(footer, "margin-top:10px;display:flex;flex-wrap:wrap;gap:8px");
  }
  const close = el("button", { cls: "panel-quick-btn", text: "Close" });
  close.setAttribute("type", "button");
  close.addEventListener("click", () => {
    modalRoot.style.display = "none";
  });
  for (const node of opts.footerNodes || []) {
    if (node != null) footer.appendChild(node);
  }
  footer.appendChild(close);
  modalCard.appendChild(footer);
  modalRoot.style.display = "flex";
  return true;
}
