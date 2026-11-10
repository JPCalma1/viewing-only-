/**
 * Withdraw paints the written factory-pack issued schedule.
 *
 * Sign / list / view dump the overlay from the deliverable APIs.
 * Missing block stays unread. Current unread identity opens RCD.
 * Never invents shop completion.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { scheduleNeedsIdentity } from "./production_command_schedule_contract.js";
import { issuedPackLine } from "./withdraw_issued_contract_face.js";

/** Parts that failed to attach to this pack, said on the pack (OPERATIONS_CORE rule 4). "" when none.
 * @param {Record<string, unknown>|null|undefined} payload
 */
export function notAttachedLine(payload) {
  const rows = Array.isArray(payload?.not_attached) ? payload.not_attached : [];
  const parts = rows
    .filter((row) => row && typeof row.part === "string" && row.part)
    .map((row) => `${tr(row.part)} (${String(row.code || "unread")})`);
  if (!parts.length) return "";
  return tr("Not attached: {parts}. Create a new draft to try again.").replace("{parts}", parts.join(", "));
}

export function paintIssuedPackContract(payload) {
  const node = document.createElement("div");
  node.className = "withdraw-issued-pack";
  node.setAttribute("data-issued-pack", "1");
  const missing = notAttachedLine(payload);
  if (missing) {
    const warn = document.createElement("div");
    warn.setAttribute("data-not-attached", "1");
    warn.textContent = missing;
    node.appendChild(warn);
  }
  const line = issuedPackLine(payload);
  const block = payload && typeof payload === "object" ? payload.issued_schedule : null;
  const rows = block && typeof block === "object" && Array.isArray(block.rows) ? block.rows : [];
  const row = rows[0];
  const needsRcd = scheduleNeedsIdentity({
    native_id: row?.current_native_id,
    identity_why: row?.current_identity_why,
  });
  if (!needsRcd) {
    if (!missing) {
      node.textContent = line;
      return node;
    }
    const text = document.createElement("div");
    text.textContent = line;
    node.appendChild(text);
    return node;
  }
  const text = document.createElement("div");
  text.textContent = line;
  node.appendChild(text);
  node.appendChild(pathwayButton(tr("Open RCD (Design Intent) →"), { id: "rcd" }));
  return node;
}

export default { notAttachedLine, paintIssuedPackContract };
