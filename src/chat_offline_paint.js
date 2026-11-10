/**
 * Offline / disconnected Chat turn paint — text plus a Connect click.
 * Kept out of llm_panel.js (frozen god-file).
 */

import { renderAssistantReply } from "./chat_actions.js";
import { lastGatewayCitations } from "./chat_gateway_client.js";
import { paintCompassNextClickPill, resolveCompassNextClickPanel } from "./chat_mcp_compass_ux.js";
import { connectPathwayButton } from "./pathway_button.js";

/**
 * @param {HTMLElement|null} body
 * @param {string} reply
 * @param {{ configured?: boolean, document?: Document, publish?: Function, storage?: Storage, autoSteer?: boolean }} [opts]
 */
export function paintChatReplyTurn(body, reply, opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  renderAssistantReply(body, reply, {
    document: doc,
    publish: opts.publish,
  });
  if (!body || !doc) return;
  if (opts.configured) {
    for (const cite of lastGatewayCitations()) {
      const nextClick = String(cite?.next_click || "").trim();
      if (!nextClick) continue;
      const panel = resolveCompassNextClickPanel(nextClick, cite?.kind);
      if (!panel || body.querySelector?.(`[data-mcp-compass-cite="${panel}"]`)) continue;
      paintCompassNextClickPill(body, nextClick, {
        kind: cite?.kind,
        document: doc,
        publish: opts.publish,
        storage: opts.storage,
        autoSteer: opts.autoSteer,
      });
    }
    return;
  }
  const row = doc.createElement("div");
  row.setAttribute("data-offline-connect", "1");
  row.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-top:8px";
  row.appendChild(connectPathwayButton({ document: doc }));
  body.appendChild(row);
}

export default { paintChatReplyTurn };
