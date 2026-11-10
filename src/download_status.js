/**
 * Download phase copy — Preparing → Ready → Completed / fail / permission.
 * Shared by Outputs (and later Withdraw) so status is honest and pathway-backed.
 */

import { showNextStep } from "./next_steps/index.js";
import { tr } from "./i18n.js";

/**
 * @param {HTMLElement|null|undefined} el
 * @param {"preparing"|"ready"|"completed"|"failed"|"permission"|""} phase
 * @param {string} [detail]
 */
export function setDownloadStatus(el, phase, detail = "") {
  if (!el) return;
  el.replaceChildren();
  el.dataset.phase = phase || "";
  const d = String(detail || "").trim();

  if (phase === "permission") {
    showNextStep(el, {
      id: "operator_role_required",
      message: tr("Download blocked — sign in or ask an admin for access."),
    });
    el.dataset.phase = "permission";
    return;
  }
  if (phase === "failed") {
    const noBid = /no active bid/i.test(d);
    const http = /^HTTP\s+(\d+)$/.exec(d);
    showNextStep(el, {
      id: noBid ? "no_active_bid_for_download" : "download_failed",
    });
    if (http) el.appendChild(document.createTextNode(` (HTTP ${http[1]})`));
    el.dataset.phase = "failed";
    return;
  }

  let text = "";
  if (phase === "preparing") text = tr("Preparing file…");
  else if (phase === "ready") text = tr("Ready for download…");
  else if (phase === "completed") text = tr("Download completed");
  else text = d;
  if (text) el.appendChild(document.createTextNode(text));
}

/**
 * @param {Response} r
 * @returns {"permission"|"failed"}
 */
export function downloadFailurePhase(r) {
  const status = Number(r?.status || 0);
  if (status === 401 || status === 403) return "permission";
  return "failed";
}
