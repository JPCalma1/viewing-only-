/**
 * Chat leftover literacy — one Next highlight on first present, plus a
 * result sentence. Does not add a Chat transcript answer.
 */
import { mountChatContextMenu } from "./chat/context_menu.js";
import { tr } from "./i18n.js";

export const CHAT_NEXT_LABEL = "Next";
export const CHAT_Q4 = "You are being sent to the named bid.";

/**
 * @param {HTMLElement} panelEl
 * @param {HTMLButtonElement} sendBtn
 * @param {HTMLElement} result
 */
function paintChatLiteracy(panelEl, sendBtn, result) {
  for (const n of panelEl.querySelectorAll("[data-luxon-highlight]")) {
    n.removeAttribute("data-luxon-highlight");
  }
  sendBtn.setAttribute("data-luxon-highlight", "1");
  result.hidden = false;
  result.textContent = tr(CHAT_Q4);
}

/**
 * @param {{
 *   panelEl: HTMLElement,
 *   sendBtn: HTMLButtonElement,
 *   document?: Document,
 * }} opts
 */
export function wireChatLiteracy({ panelEl, sendBtn, document: doc }) {
  if (!panelEl || !sendBtn) return;
  const owner = doc || panelEl.ownerDocument || document;
  sendBtn.textContent = tr(CHAT_NEXT_LABEL);
  let result = panelEl.querySelector("[data-role='chat-q4']");
  if (!result) {
    result = owner.createElement("p");
    result.dataset.role = "chat-q4";
    sendBtn.insertAdjacentElement("afterend", result);
  }
  paintChatLiteracy(panelEl, sendBtn, result);
  sendBtn.addEventListener("click", () => {
    paintChatLiteracy(panelEl, sendBtn, result);
  });
  mountChatContextMenu({ panelEl, document: owner });
}

/** Chat paint only — chip / FACE constants stay. House nouns sit in ( ) after a plain meaning. */
export function glossChatHouseNouns(host) {
  if (!host) return;
  const pairs = [
    ["SOS walk", "mint-order walk (SOS)"],
    ["SOS", "mint order (SOS)"],
  ];
  const walk = host.ownerDocument.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walk.nextNode()) nodes.push(walk.currentNode);
  for (const n of nodes) {
    let s = n.nodeValue;
    if (!s || !/[A-Za-z]/.test(s)) continue;
    for (const [a, b] of pairs) {
      const re = new RegExp(`\\b${a}\\b`, "gi");
      let out = "";
      let i = 0;
      while (i < s.length) {
        if (s[i] === "(") {
          const j = s.indexOf(")", i);
          if (j < 0) {
            out += s.slice(i);
            break;
          }
          out += s.slice(i, j + 1);
          i = j + 1;
          continue;
        }
        let k = s.indexOf("(", i);
        if (k < 0) k = s.length;
        let c = s.slice(i, k);
        c = c.replace(re, b);
        out += c;
        i = k;
      }
      s = out;
    }
    n.nodeValue = s;
  }
}
