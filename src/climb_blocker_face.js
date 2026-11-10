/**
 * S9 / S4 — first-blocker face. The climb note already carries first_blocker;
 * the strip only spoke it. This paints the named panel click.
 * Existing payload only. Never a sixth SOS rung.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { COMMAND_SOS_RUNGS } from "./production_command_model.js";

/**
 * Panel for a SOS first-blocker / heat-cell first move.
 * `parts` → Versions (Process is the first move, not a library self-yank).
 * `production` from Manufacturing → none (no self-yank).
 *
 * @param {string} rungId
 * @param {{ currentPanelId?: string }} [opts]
 * @returns {string|null}
 */
export function blockerPanelId(rungId, opts = {}) {
  const id = String(rungId || "").trim();
  if (!id) return null;
  const current = String(opts.currentPanelId || "").trim();
  if (id === "parts") return current === "versions" ? null : "versions";
  const rung = COMMAND_SOS_RUNGS.find((r) => r.id === id);
  if (!rung) return null;
  if (rung.panelId && rung.panelId === current) return null;
  return rung.panelId || null;
}

/**
 * Heat-map cell click — only when the cell names a first move (not pass).
 * @param {string} rungId
 * @param {string} state
 * @returns {string|null}
 */
export function heatCellPathwayId(rungId, state) {
  if (String(state || "").toLowerCase() === "pass") return null;
  return blockerPanelId(rungId, { currentPanelId: "manufacturing" });
}

/**
 * @param {HTMLElement} host
 * @param {object|null|undefined} note
 * @param {{ currentPanelId?: string }} [opts]
 * @returns {HTMLElement|null}
 */
export function paintClimbBlockerFace(host, note, opts = {}) {
  if (!host) return null;
  host.querySelector("[data-climb-blocker]")?.remove();
  const blocker =
    note && note.first_blocker && typeof note.first_blocker === "object"
      ? note.first_blocker
      : null;
  const panelId = blockerPanelId(blocker?.rung_id, opts);
  if (!panelId) return null;
  const wrap = host.ownerDocument.createElement("div");
  wrap.dataset.climbBlocker = "1";
  wrap.style.cssText = "margin:2px 0 6px;";
  const rung = COMMAND_SOS_RUNGS.find((r) => r.id === blocker.rung_id);
  const label =
    panelId === "versions"
      ? tr("Request reprocess / Open →")
      : tr("Clear {rung} →").replace("{rung}", tr(rung?.label || String(blocker.rung_id)));
  wrap.appendChild(pathwayButton(label, { id: panelId }, { primary: true, next: true }));
  host.appendChild(wrap);
  return wrap;
}

export default { blockerPanelId, heatCellPathwayId, paintClimbBlockerFace };
