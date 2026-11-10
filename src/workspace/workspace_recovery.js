/**
 * SharePoint recovery click — disease / practice / empty faces carry a button
 * that closes the picker and opens Add Files on the named source segment.
 * workspace_truth.js stays DOM-free; this helper owns the list-face paint.
 */

import { pathwayButton } from "../pathway_button.js";
import { tr } from "../i18n.js";
import { noteFriction } from "../friction_evidence.js";
import {
  classifyWorkspaceFailure,
  noteWorkspaceTruth,
} from "./workspace_truth.js";

/**
 * @param {HTMLElement} host
 * @param {{
 *   label?: string,
 *   pathwayId?: string,
 *   route?: string,
 *   onClose?: () => void,
 *   document?: Document,
 *   next?: boolean,
 *   source?: string,
 * }} [opts]
 * @returns {HTMLButtonElement|null}
 */
export function appendWorkspaceRecovery(host, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  const id = String(opts.pathwayId || "bid_upload").trim() || "bid_upload";
  const route = String(
    opts.route || (id === "bid_upload" ? "computer" : ""),
  ).trim();
  const payload = route ? { id, route } : { id };
  const btn = pathwayButton(opts.label || "From my computer →", payload, {
    document: doc,
    next: opts.next !== false,
    onClick: () => {
      try {
        opts.onClose?.();
      } catch {
        /* close is best-effort */
      }
      try {
        window.eventBus?.publish?.("request:open_panel", {
          ...payload,
          source: opts.source || "workspace_recovery",
        });
      } catch {
        /* pathway is best-effort */
      }
    },
  });
  host.appendChild(btn);
  return btn;
}

export function paintPullClassRefuse(el, opts = {}) {
  if (!el) return null;
  el.textContent = String(opts.detail || "").trim();
  el.dataset.workspacePullStatus = "fail";
  el.dataset.pullClassRefuse = "1";
  return appendWorkspaceRecovery(el, {
    label: tr("From SharePoint →"),
    pathwayId: "bid_upload",
    route: "sharepoint",
    onClose: opts.onClose,
  });
}

/**
 * Practice / disease / empty list faces. Pins paint between practice and halt.
 * @param {{
 *   listEl: HTMLElement,
 *   pickerCopy: { live?: boolean, practiceBanner?: string },
 *   loadError?: unknown,
 *   items?: unknown[],
 *   document?: Document,
 *   onClose?: () => void,
 *   providerSource?: string,
 *   afterPractice?: () => void,
 * }} opts
 * @returns {boolean} true when renderList should stop (error or empty folder)
 */
export function paintWorkspaceListFaces(opts = {}) {
  const listEl = opts.listEl;
  if (!listEl) return true;
  const doc = opts.document || listEl.ownerDocument || document;
  const pickerCopy = opts.pickerCopy || {};
  const close = typeof opts.onClose === "function" ? opts.onClose : () => {};
  const providerSource = opts.providerSource || "";
  const items = Array.isArray(opts.items) ? opts.items : [];

  if (!pickerCopy.live) {
    const practice = doc.createElement("div");
    practice.className = "luxon-wsp-sync-note";
    practice.setAttribute("data-workspace-practice", "1");
    practice.textContent = tr(pickerCopy.practiceBanner);
    appendWorkspaceRecovery(practice, {
      label: tr("From my computer →"),
      pathwayId: "bid_upload",
      route: "computer",
      onClose: close,
      document: doc,
      source: "workspace_practice",
    });
    listEl.appendChild(practice);
  }
  try {
    opts.afterPractice?.();
  } catch {
    /* pins chrome is best-effort */
  }
  if (opts.loadError) {
    const truth = classifyWorkspaceFailure(opts.loadError, opts.failureCtx || {});
    noteWorkspaceTruth({
      lane: pickerCopy.live ? providerSource : "practice",
      ok: false,
      failure: truth,
    });
    try {
      noteFriction(
        `integration_fail:sharepoint_browse_${truth.id}`,
        "workspace_picker",
      );
    } catch {
      /* friction is a best-effort side hook — never blocks the face */
    }
    const empty = doc.createElement("div");
    empty.className = "luxon-wsp-empty";
    empty.setAttribute("data-workspace-error", "1");
    empty.setAttribute("data-workspace-error-kind", truth.id);
    empty.textContent = tr(truth.face);
    empty.title = truth.detail;
    appendWorkspaceRecovery(empty, {
      label: tr(truth.pathwayLabel),
      pathwayId: truth.pathwayId,
      route: truth.pathwayRoute || (truth.pathwayId === "bid_upload" ? "computer" : ""),
      onClose: close,
      document: doc,
      source: "workspace_disease",
    });
    if (typeof opts.onRetry === "function") {
      const retry = doc.createElement("button");
      retry.type = "button";
      retry.className = "luxon-wsp-btn luxon-wsp-btn--tiny";
      retry.setAttribute("data-workspace-retry", "1");
      retry.textContent = tr("Retry folder list →");
      retry.addEventListener("click", (event) => {
        event.stopPropagation();
        try {
          opts.onRetry();
        } catch {
          /* retry is best-effort */
        }
      });
      empty.appendChild(retry);
    }
    listEl.appendChild(empty);
    return true;
  }
  noteWorkspaceTruth({
    lane: pickerCopy.live ? providerSource : "practice",
    ok: true,
    failure: null,
  });
  if (!items.length) {
    const empty = doc.createElement("div");
    empty.className = "luxon-wsp-empty";
    empty.textContent = tr("This folder is empty.");
    appendWorkspaceRecovery(empty, {
      label: tr("From my computer →"),
      pathwayId: "bid_upload",
      route: "computer",
      onClose: close,
      document: doc,
      source: "workspace_empty",
    });
    listEl.appendChild(empty);
    return true;
  }
  return false;
}

