/**
 * Versions table — the action cell of an openable row (Open · Open in new tab · review note ·
 * Request reprocess · pre-split Reprocess). Extracted from versions_panel.js (NS-115 split, no behavior change).
 */
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";
import { notifyComplete } from "./bid_upload_api.js";
import { setOrchestratorRunIdForPrefix } from "./gateway_settings.js";
import { hasOpenGeometry } from "./viewer_geometry_state.js";
import { isPreSplitOwnerGltf } from "./primary_gltf_open.js";
import { getOpenManifest } from "./open_manifest_bridge.js";
import { openSnapshotUrl } from "./navigate_snapshot.js";
import { runVersionsProcessClick } from "./versions_inflight_ux.js";
import { reprocessWaitGate, withReprocessFlight } from "./versions_reprocess_guard.js";
import { noteOpenAttempt, reprocessInPanelAction } from "./versions_bid_row.js";
import { isReviewPreviewRow } from "./versions_openable.js";
import { reviewNavUrl } from "./review_preview_face.js";
import { evidenceSnapshotNavUrl } from "./compass_review_navigation.js";
import { paintVersionSheetUnread } from "./pdf_reconstruction_open.js";
import { currentVersionActionLabel, manifestPublicUrl } from "./versions_row_labels.js";

export function paintOpenableRowActions(tdAct, {
  v,
  isCurrent,
  bid,
  selectionPrefix,
  selectionEpoch,
  processWait,
  processWaitApi,
  setProcessWaiting,
  waitingPoll,
  loadVersions,
  setStatus,
  setNextStepStatus,
}) {
  const geo = hasOpenGeometry();
  const review = isReviewPreviewRow(v);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "versions-load-btn";
  if (isCurrent) btn.dataset.versionsCurrentOpen = "1";
  btn.textContent =
    review && !(isCurrent && geo)
      ? tr("Open unapproved review")
      : currentVersionActionLabel({
          isCurrent,
          hasGeometry: geo,
        });
  // URL match alone is not "Loaded" — keep Open enabled when canvas is empty.
  btn.disabled = isCurrent && geo;
  if (isCurrent || v.partial) paintVersionSheetUnread(tdAct, isCurrent ? getOpenManifest() : null, v);
  btn.dataset.versionsOpenBid = v.manifestKey;
  btn.dataset.versionsPrimaryOpen = "1";
  btn.addEventListener("click", () => {
    void noteOpenAttempt(String(v.keyPrefix || ""), v.manifestKey);
    const runId = String(v.runId || "").trim();
    setStatus(
      runId
        ? tr("Loading version {id}…").replace("{id}", runId)
        : tr("Loading version…"),
      "versions-status-ok",
    );
    const nav = evidenceSnapshotNavUrl(manifestPublicUrl(v.manifestKey), v);
    openSnapshotUrl(review ? reviewNavUrl(nav, v) : nav);
  });
  const newTabBtn = document.createElement("button");
  newTabBtn.type = "button";
  newTabBtn.className = "versions-load-btn";
  newTabBtn.textContent = tr("Open in new tab");
  newTabBtn.title = tr(
    "Opens this version in another window and leaves this bid here. Next: work in the new window. Basis: same published version, not a second Process.",
  );
  newTabBtn.dataset.versionsOpenBid = v.manifestKey;
  newTabBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    void noteOpenAttempt(String(v.keyPrefix || ""), v.manifestKey);
    const nav = evidenceSnapshotNavUrl(manifestPublicUrl(v.manifestKey), v);
    openSnapshotUrl(review ? reviewNavUrl(nav, v) : nav, {
      newTab: true,
    });
  });
  const acts = document.createElement("div");
  acts.className = "versions-actions";
  acts.append(btn, newTabBtn);
  tdAct.appendChild(acts);
  if (review) {
    const note = document.createElement("p");
    note.dataset.reviewNote = "unapproved";
    note.textContent = tr(
      "Unapproved review. Inspect this check. Approval, issue, and Return stay closed.",
    );
    tdAct.appendChild(note);
  }
  if (!review && isCurrent && !geo) {
    // Phase 5: inside this panel "…in Versions →" is a self-loop —
    // repoint it at the newest enabled row action.
    tdAct.appendChild(
      pathwayButton(tr("Request reprocess in Versions →"), { id: "versions" }, { onClick: reprocessInPanelAction(tdAct) }),
    );
  }
  // Pre-split snapshot (published before leaf-mint): openable rows had no
  // Process button, so "Re-Process this bid" from STEP library dead-ended
  // here. Give the current row a real Re-Process action.
  if (!review && isCurrent && isPreSplitOwnerGltf(getOpenManifest())) {
    const reBtn = document.createElement("button");
    reBtn.type = "button";
    reBtn.className = "versions-load-btn versions-load-btn--primary";
    reBtn.dataset.versionsReprocessPreSplit = "1";
    reBtn.textContent = tr("Reprocess (write parts)");
    reBtn.title = tr(
      "This version is missing part types. Next: wait for the new version, then Open. Basis: uploaded files stay; Process writes a new version.",
    );
    reBtn.addEventListener("click", async () => {
      const prefix = selectionPrefix();
      if (!prefix) {
        setNextStepStatus("not_connected");
        return;
      }
      if (reprocessWaitGate({ processWait, prefix, bid, setStatus, setProcessWaiting, waitingPoll }) === "blocked") return;
      reBtn.disabled = true;
      reBtn.setAttribute("aria-busy", "true");
      const epochAtClick = selectionEpoch();
      await withReprocessFlight(prefix, () => runVersionsProcessClick({
        prefix,
        stillViewing: () => selectionEpoch() === epochAtClick,
        arm: (armOpts) => processWaitApi.arm(prefix, armOpts),
        notifyComplete,
        setRunId: setOrchestratorRunIdForPrefix,
        loadVersions,
        setStatus,
        tr,
        processBtn: reBtn,
        processWait,
        setProcessWaiting,
        waitingPoll,
        queuedStatus: tr("Reprocess queued — starting."),
        runningStatus: tr(
          "Re-Process running — timing depends on file size. Next: Open the new version when it appears.",
        ),
      }));
    });
    tdAct.appendChild(reBtn);
  }
}
