/**
 * ONM 401/403 — access, not IT. Help names who grants operator; Chat is the
 * connection check only (catalog `operator_role_required`).
 */
import { showNextStep } from "./next_steps/index.js";
import { tr } from "./i18n.js";

/** @param {HTMLElement|null} statusEl */
export function paintOnmOperatorRoleWait(statusEl) {
  if (!statusEl) return;
  showNextStep(statusEl, {
    id: "operator_role_required",
    message: tr(
      "Naming-list authoring needs operator access — sign in with an MDCC operator account.",
    ),
  });
  statusEl.dataset.kind = "warn";
}
