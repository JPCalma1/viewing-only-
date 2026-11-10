/**
 * Sticky upload status — survives panel close and settings refresh so the
 * operator can always see "still uploading" vs "done".
 */

import {
  STORAGE_KEY_UPLOAD_STATUS,
  currentAuthEpoch,
  subscribeAuthSession,
} from "./credential_session.js";
import { tr } from "./i18n.js";
import { processNextPointer } from "./process_next_pointer.js";
import { pathwayButton } from "./pathway_button.js";
import { notifyComplete } from "./bid_upload_api.js";
import { isProcessableBidPrefix, normalizeBidPrefix } from "./bid_prefix.js";
import { setOrchestratorRunIdForPrefix } from "./gateway_settings.js";
import { setProcessWaiting } from "./state/stores.js";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { uploadCompletionViewModel } from "./upload_completion_cta.js";
import { followRegionDock } from "./layout/region_dock.js";
import { REQUEST_REPROCESS_LABEL } from "./process_vocabulary.js";
import {
  isPublishInFlightError,
  occupancyCompleteBody,
  uploadStickyNextPanel,
} from "./upload_inflight_ux.js";

export { uploadStickyNextPanel };

const BANNER_ID = "luxon_upload_status_banner";
const STYLE_ID = "luxon-upload-status-banner-styles";
const BANNER_SURFACE_ID = "upload_status_banner";

function followUploadBanner(doc, banner, wantOpen) {
  return followRegionDock(
    {
      region: "band",
      id: BANNER_SURFACE_ID,
      kind: "banner",
      bannerKind: "upload",
      el: banner,
      useHidden: false,
      openDatasetKey: "open",
      document: doc,
    },
    wantOpen,
    () => import("./layout/region_manager.js"),
  );
}

const CSS = `
  #${BANNER_ID} {
    position: fixed;
    left: 50%;
    bottom: 18px;
    transform: translateX(-50%);
    z-index: 2147481900;
    max-width: min(520px, calc(100vw - 24px));
    background: rgba(22, 25, 31, 0.96);
    color: #e8eaed;
    border: 1px solid #3a4250;
    border-radius: 8px;
    padding: 8px 12px;
    font-size: var(--lux-fs-xs, 0.8rem);
    box-shadow: 0 4px 16px rgba(0,0,0,0.45);
    display: none;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }
  #${BANNER_ID}[data-open="1"] { display: flex; }
  #${BANNER_ID}[data-kind="error"] { border-color: #a04848; }
  #${BANNER_ID}[data-kind="live"] { border-color: #3d6b4f; }
  #${BANNER_ID} .luxon-upload-banner-text { flex: 1 1 auto; min-width: 12rem; }
  #${BANNER_ID} .luxon-upload-banner-dismiss {
    background: transparent; border: 0; color: #9aa0a6; cursor: pointer; font-size: var(--lux-fs-md, 1rem); line-height: 1;
  }
  #${BANNER_ID} .luxon-upload-banner-process {
    background: var(--lux-surface-raised, #1b1e25);
    color: var(--lux-move-fg, #9ecbff);
    border: 1px solid var(--lux-move-border, #2e4a6b);
    border-radius: 6px;
    padding: 3px 10px;
    font-size: var(--lux-fs-xs, 0.8rem);
    cursor: pointer;
  }
`;

/**
 * @typedef {{
 *   text: string,
 *   kind?: string,
 *   uploading?: boolean,
 *   nextPanel?: string,
 *   nextCta?: string,
 *   keyPrefix?: string,
 *   at?: number,
 * }} UploadStatusPayload
 */

/** @param {UploadStatusPayload} payload */
export function rememberUploadStatus(payload) {
  try {
    const body = {
      text: String(payload?.text || "").trim(),
      kind: String(payload?.kind || "live"),
      uploading: Boolean(payload?.uploading),
      nextPanel: String(payload?.nextPanel || "").trim(),
      nextCta: String(payload?.nextCta || "").trim(),
      keyPrefix: String(payload?.keyPrefix || "").trim(),
      at: Date.now(),
    };
    if (!body.text) {
      sessionStorage.removeItem(STORAGE_KEY_UPLOAD_STATUS);
      return;
    }
    body.epoch = currentAuthEpoch();
    sessionStorage.setItem(STORAGE_KEY_UPLOAD_STATUS, JSON.stringify(body));
  } catch {
    /* privacy mode */
  }
}

/** @returns {UploadStatusPayload|null} */
export function loadUploadStatus() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY_UPLOAD_STATUS);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.text) return null;
    if (Number(parsed.epoch || 0) !== currentAuthEpoch()) {
      sessionStorage.removeItem(STORAGE_KEY_UPLOAD_STATUS);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearUploadStatus() {
  try {
    sessionStorage.removeItem(STORAGE_KEY_UPLOAD_STATUS);
  } catch {
    /* ignore */
  }
}

/**
 * Paint / refresh the sticky banner from the last remembered status.
 * @param {Document} [doc]
 */
export function syncUploadStatusBanner(doc = document) {
  if (!doc.getElementById(STYLE_ID)) {
    const styleEl = doc.createElement("style");
    styleEl.id = STYLE_ID;
    styleEl.textContent = CSS;
    doc.head.appendChild(styleEl);
  }
  let banner = doc.getElementById(BANNER_ID);
  if (!banner) {
    banner = doc.createElement("div");
    banner.id = BANNER_ID;
    banner.setAttribute("role", "status");
    banner.setAttribute("aria-live", "polite");
    doc.body.appendChild(banner);
  }
  let payload = loadUploadStatus();
  if (!payload?.text) {
    banner.dataset.open = "0";
    banner.replaceChildren();
    followUploadBanner(doc, banner, false);
    return;
  }
  // After a full refresh the in-memory queue is gone — "still uploading"
  // is dishonest. Age the sticky state into a Files pathway (Feedback 4.0).
  const ageMs = Date.now() - Number(payload.at || 0);
  if (payload.uploading && ageMs > 45_000) {
    rememberUploadStatus({
      text: tr(
        "Upload interrupted by refresh — check Files for what registered. Re-upload only if missing.",
      ),
      kind: "mock",
      uploading: false,
      nextPanel: "files",
      nextCta: "open_files",
      keyPrefix: payload.keyPrefix,
    });
    payload = loadUploadStatus() || payload;
  }
  banner.dataset.open = "1";
  banner.dataset.kind = payload.kind || (payload.uploading ? "mock" : "live");
  banner.replaceChildren();
  const text = doc.createElement("div");
  text.className = "luxon-upload-banner-text";
  text.textContent = payload.nextCta === "open_platform_command"
    ? tr("Files are saved. Read the check status in Versions.")
    : payload.text;
  banner.appendChild(text);
  if (!payload.uploading) {
    if (payload.nextCta === "process_now" && payload.keyPrefix) {
      const processBtn = doc.createElement("button");
      processBtn.type = "button";
      processBtn.className = "luxon-upload-banner-process";
      processBtn.textContent = tr(REQUEST_REPROCESS_LABEL);
      processBtn.addEventListener("click", async () => {
        processBtn.disabled = true;
        const keyPrefix =
          normalizeBidPrefix(payload.keyPrefix) || String(payload.keyPrefix || "").trim();
        if (!isProcessableBidPrefix(keyPrefix)) {
          processBtn.disabled = false;
          rememberUploadStatus({
            text: tr(
              "Process needs a bid-specific folder (luxon/mdcc/<bid>). Re-upload via Live Bid Package with a short bid name like pilot-1.",
            ),
            kind: "error",
            uploading: false,
            nextPanel: "bid_upload",
            nextCta: "process_now",
            keyPrefix: payload.keyPrefix,
          });
          syncUploadStatusBanner(doc);
          return;
        }
        try {
          const body = await notifyComplete(keyPrefix, [], true);
          const runId = String(body?.orchestrator?.run_id || "").trim();
          if (runId) setOrchestratorRunIdForPrefix(keyPrefix, runId);
          if (body?.publish_dispatched === false) {
            processBtn.disabled = false;
            const model = uploadCompletionViewModel({
              publishChecked: true,
              publishDispatched: false,
              runId,
              publishDetail: body?.publish?.detail,
              publishStatus: body?.publish?.status,
            });
            const ctaId = model.cta?.id || "process_now";
            rememberUploadStatus({
              text: tr(model.text),
              kind: model.kind,
              uploading: false,
              nextPanel: uploadStickyNextPanel(ctaId),
              nextCta: ctaId,
              keyPrefix,
            });
            syncUploadStatusBanner(doc);
            return;
          }
          setProcessWaiting(true);
          rememberUploadStatus({
            text: tr(
              "Process started — Open Versions; the list updates when the snapshot is ready.",
            ),
            kind: "live",
            uploading: false,
            nextPanel: "versions",
            nextCta: "open_versions",
            keyPrefix,
          });
          syncUploadStatusBanner(doc);
          try {
            eventBus.publish("request:set_stage", {
              stage: "bring_in",
              source: "upload_banner",
            });
            eventBus.publish("request:open_panel", {
              id: "versions",
              source: "upload_banner",
            });
            eventBus.publish(TOPICS.VERSIONS_START_WAITING_POLL, {
              source: "upload_banner",
              keyPrefix,
              runId,
            });
          } catch {
            /* open is best-effort */
          }
        } catch (err) {
          processBtn.disabled = false;
          if (isPublishInFlightError(err)) {
            const model = uploadCompletionViewModel({
              publishChecked: true,
              publishDispatched: false,
              publishDetail: occupancyCompleteBody({}).publish.detail,
            });
            rememberUploadStatus({
              text: tr(model.text),
              kind: model.kind,
              uploading: false,
              nextPanel: uploadStickyNextPanel(model.cta?.id),
              nextCta: model.cta?.id || "open_versions",
              keyPrefix,
            });
            syncUploadStatusBanner(doc);
            return;
          }
          rememberUploadStatus({
            text: `${tr("Could not start Process")}: ${err?.message || err}`,
            kind: "error",
            uploading: false,
            nextPanel: "bid_upload",
            nextCta: "process_now",
            keyPrefix,
          });
          syncUploadStatusBanner(doc);
        }
      });
      banner.appendChild(processBtn);
    } else {
      const next =
        payload.nextPanel === "manufacturing" || payload.nextCta === "open_platform_command"
          ? { id: "versions", label: tr(processNextPointer("versions", "running").button) }
          : payload.nextPanel === "versions"
            ? { id: "versions", label: tr("Open Versions →") }
            : payload.nextPanel === "files"
              ? { id: "files", label: tr("Open Files →") }
              : payload.nextPanel === "bid_upload"
                ? { id: "bid_upload", label: tr("Open Live Bid Package →") }
                : String(payload.text || "").toLowerCase().includes("platform command")
                  ? { id: "versions", label: tr(processNextPointer("versions", "running").button) }
                  : String(payload.text || "").toLowerCase().includes("version")
                    ? { id: "versions", label: tr("Open Versions →") }
                    : String(payload.text || "").toLowerCase().includes("file")
                      ? { id: "files", label: tr("Open Files →") }
                      : { id: "bid_upload", label: tr("Open Live Bid Package →") };
      banner.appendChild(pathwayButton(next.label, { id: next.id }));
    }
  }
  const dismiss = doc.createElement("button");
  dismiss.type = "button";
  dismiss.className = "luxon-upload-banner-dismiss";
  dismiss.setAttribute("aria-label", tr("Dismiss"));
  dismiss.textContent = "×";
  dismiss.addEventListener("click", () => {
    clearUploadStatus();
    syncUploadStatusBanner(doc);
  });
  banner.appendChild(dismiss);
  const placed = followUploadBanner(doc, banner, true);
  if (placed && placed.shown !== true) {
    banner.dataset.open = "0";
    banner.replaceChildren();
  }
  return banner;
}

subscribeAuthSession((detail) => {
  if (detail?.type !== "logout") return;
  clearUploadStatus();
  try {
    if (typeof document !== "undefined") syncUploadStatusBanner(document);
  } catch {
    /* banner hide is best-effort */
  }
});
