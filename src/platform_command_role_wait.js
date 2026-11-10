/**
 * Platform Command / My projects 401/403 — access, not IT.
 * Help names who grants viewer; Chat is the connection check only.
 */
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";

/** @param {HTMLElement|null} host */
export function appendViewerRoleWait(host) {
  if (!host) return;
  host.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
  host.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
}

/**
 * @param {HTMLElement|null} host
 * @param {string} [message]
 */
export function paintViewerRoleWait(host, message) {
  if (!host) return;
  if (message) {
    const why = document.createElement("div");
    why.className = "vlink-why";
    why.textContent = message;
    host.appendChild(why);
  }
  appendViewerRoleWait(host);
}
