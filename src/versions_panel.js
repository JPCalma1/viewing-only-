/**
 * Versions panel -- PRD §22 (Phase 3 multi-project navigation).
 *
 * Lets reviewers walk the full project / bid / publish-version tree without
 * having to know Spaces keys or run-ids. Data flows entirely through the
 * gateway:
 *
 *   GET /v1/projects                                  -> project picker
 *   GET /v1/projects/<p>/bids                         -> bid picker
 *   GET /v1/projects/<p>/bids/<b>/versions            -> version list
 *
 * Picking a version sets ``?manifest=<publicBase>/<manifestKey>`` in the URL
 * and reloads, so the rest of the viewer (scenes, BOQ, document control,
 * LLM context) re-derives from a single source of truth. Reloading the
 * page on a deep link still works because the URL alone is enough.
 *
 * Spaces is the single version authority. xeokit + Spaces + pgvector cover
 * the entire viewer and data-context surface; Speckle is no longer wired.
 *
 * Hard rules (paired with the gateway):
 *   1. No raw S3 / bucket listing on the client. Every list call goes
 *      through the bearer-protected gateway endpoints. A leaked viewer
 *      URL alone cannot enumerate Spaces.
 *   2. The bid prefix and manifest URL are derived from gateway responses,
 *      not user input. The panel does not free-text a Spaces key.
 *   3. The current project / bid are pre-selected from the loaded manifest
 *      (viewer.spacesKeyPrefix), so opening Versions defaults to "show me
 *      siblings of what I'm looking at right now".
 */

import {
  getGatewayConfig,
  onSettingsChange,
} from "./gateway_settings.js";
import { bidScopedFetch, noteOpenBid } from "./bid_scoped_fetch.js";
import { pathwayButton } from "./pathway_button.js";
import { prepareVersionsTable, labelVersionRow } from "./versions_review_layout.js";
import { attachClimbStrip } from "./climb_strip.js";
import { doThisPathwayLabel } from "./runtime_plain_labels.js";
import { getNextStep } from "./next_steps/index.js";
import { attachPanelCloseButton } from "./panel_dismiss.js";
import { mountPanelGuideLink } from "./panel_guide_link.js";
import { mountRunnerStampLine } from "./runner_stamp_line.js";
import { attachRunLedger } from "./versions_run_ledger.js";
import { buildSnapshotNavUrl, openSnapshotUrl } from "./navigate_snapshot.js";
import { tr } from "./i18n.js";
import { applyVersionsLoadFailure, versionsUnconfiguredMessage } from "./gateway_connect_reason.js";
import { VERSIONS_EMPTY_SNAPSHOTS } from "./versions_empty_face.js";
import { paintEmptyProcess } from "./versions_empty_process.js";
import { formatRecordSize } from "./versions_record_size.js";
import { hasOpenGeometry } from "./viewer_geometry_state.js";
import { getOpenManifest } from "./open_manifest_bridge.js";
import { mountBidPackageConfirm } from "./bid_package_confirm.js";
import { processWaiting, setProcessWaiting } from "./state/stores.js";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import {
  paintVersionsStatusAction,
  processWaitForListedBid,
  clearRunnerOccupied,
  DRY_ACCEPT_STATUS,
  dryAcceptStatusHeld,
  markRunnerOccupied,
  releaseDryAcceptStatus,
  shouldKeepDryAcceptStatus,
  newestOpenableManifestKey,
  versionsSelectionMatches,
} from "./versions_process_ux.js";
import { applyLegacyOpenTarget, finishedRunBeforeClear, paintVersionRunCell, paintVersionsReceipt, reprocessNewestAction } from "./versions_bid_row.js";
import {
  createVersionsProcessSession,
  makeSelectBidFromPrefix,
  readProcessWaitCeiling,
  refreshVersionsSelection,
} from "./versions_process_wait_api.js";
import {
  resolveVersionsListLoadState,
  shouldSkipVersionsPaint,
} from "./versions_list_paint.js";
import {
  LEGACY_FLAT_BID_SLUG,
  coerceBidSlugToAvailable,
  fetchVersionsBodyForBid,
  isEmptyVersionsError,
  isUnsafeProcessPrefix,
  parseBidPrefixForViewer,
  prefixForSelection,
  resolveEffectiveBidsForProject,
  resolveProcessPrefix,
} from "./versions_bid_helpers.js";
import {
  isOpenableViewerManifest,
  isCurrentVersionManifest,
  versionRowBadge,
  versionDisplayLabel,
  pickPackageConfirmVersion,
  versionsOpenableSignal,
} from "./versions_openable.js";
import { applyVersionsOpenableSignal } from "./versions_openable_probe.js";
import { activateDraftPrefix } from "./upload_completion_cta.js";
import { versionNavUrl } from "./review_preview_face.js";
import { createIntentReviewController } from "./intent_review_face.js";
import { pinnedIntentContext, paintPinnedReviewBanner } from "./compass_review_navigation.js";
import { bindVersionsOpenMatrix, normalizeVersionRow } from "./versions_open_matrix.js";
import { paintOpenableRowActions } from "./versions_open_row_actions.js";
import { readVersionsList } from "./versions_list_session.js";
import { followVersionsBidEvents, projectsReadFlight } from "./versions_bid_events.js";
import { applyVersionsSearch, fillVersionBidOptions, mountVersionsSearchFilter, syncBidOptionCount, versionBidValues as _bidOptions } from "./versions_search_filter.js";

export {
  LEGACY_FLAT_BID_SLUG,
  coerceBidSlugToAvailable,
  isEmptyVersionsError,
  isUnsafeProcessPrefix,
  parseBidPrefixForViewer,
  prefixForSelection,
  processPrefixFromManifestKey,
  resolveProcessPrefix,
} from "./versions_bid_helpers.js";

export { currentVersionActionLabel } from "./versions_row_labels.js";
import { currentVersionActionLabel, manifestPublicUrl } from "./versions_row_labels.js";

/**
 * @param {{
 *   panelEl: HTMLElement,
 *   toggleBtn: HTMLElement,
 *   getCurrentPrefix: () => string,
 *   onOpenSettings?: () => void,
 *   onOpenAddFiles?: () => void,
 * }} opts
 */
export function mountVersionsPanel({
  panelEl,
  toggleBtn,
  getCurrentPrefix,
  onOpenSettings,
  onOpenAddFiles,
}) {
  if (!panelEl || !toggleBtn || typeof getCurrentPrefix !== "function") {
    return { dispose: () => {} };
  }

  const reviewBanner = () => paintPinnedReviewBanner(panelEl);

  panelEl.innerHTML =
    '<div class="versions-header-row" data-versions-header style="display:flex;align-items:center;gap:8px"><h4>Published bids</h4><button type="button" data-versions-refresh class="versions-refresh-btn">Refresh</button></div>' +
    "<p data-review-banner hidden></p><div data-intent-review hidden></div>" +
    '<div class="versions-status" data-versions-status>—</div><div class="panel-quick-actions" data-versions-actions></div>' +
    '<label class="versions-field"><span>Project</span><select data-versions-project></select></label>' +
    '<label class="versions-field"><span>Bid</span><select data-versions-bid></select></label>' +
    '<div class="bid-package-ask-host" data-versions-package-confirm></div>' +
    '<div class="versions-list-wrap"><h5>Versions for this bid (newest first)</h5><table class="versions-table" data-versions-table><thead><tr><th>Version</th><th>Published</th><th>Size</th><th></th></tr></thead><tbody></tbody></table></div>';
  prepareVersionsTable(panelEl.querySelector("[data-versions-table]"));
  reviewBanner();

  const statusEl = /** @type {HTMLElement} */ (
    panelEl.querySelector("[data-versions-status]")
  );
  // Harness map S2: the selected bid's climb note beside the snapshots.
  const selectedPrefix = () =>
    prefixForSelection(
      getCurrentPrefix,
      panelEl.querySelector("[data-versions-project]")?.value || "",
      panelEl.querySelector("[data-versions-bid]")?.value || "",
    );
  const climbStrip = attachClimbStrip({ host: panelEl, getPrefix: selectedPrefix });
  const packageHost = /** @type {HTMLElement} */ (
    panelEl.querySelector("[data-versions-package-confirm]")
  );
  const projectSel = /** @type {HTMLSelectElement} */ (
    panelEl.querySelector("[data-versions-project]")
  );
  const bidSel = /** @type {HTMLSelectElement} */ (
    panelEl.querySelector("[data-versions-bid]")
  );
  const tableBody = /** @type {HTMLElement} */ (
    panelEl.querySelector("[data-versions-table] tbody")
  );
  let paintedVersions = [];
  let lastVersionsReadOk = false;
  const filterRows = () => applyVersionsSearch({ query: search.query(), bidSel, tableBody, rows: paintedVersions });
  const search = mountVersionsSearchFilter({ hostEl: panelEl, onFilterChange: filterRows, tr });
  const openMatrix = bindVersionsOpenMatrix({
    tableBody,
    getRows: () => paintedVersions,
  });
  const refreshBtn = /** @type {HTMLButtonElement} */ (
    panelEl.querySelector("[data-versions-refresh]")
  );
  const actionsEl = /** @type {HTMLElement} */ (
    panelEl.querySelector("[data-versions-actions]")
  );
  attachPanelCloseButton(
    panelEl,
    panelEl.querySelector("[data-versions-header]"),
    { onClose: () => panelEl.classList.remove("visible") },
  );
  mountPanelGuideLink(panelEl.querySelector("[data-versions-header]"), "versions");
  // Runner honesty — one muted line before Process (fail-open, never blocks).
  const runHost = statusEl?.parentElement || panelEl;
  void mountRunnerStampLine(runHost);
  const runLedger = attachRunLedger(runHost, { getPrefix: selectedPrefix });

  function renderActions(mode) {
    if (!actionsEl) return;
    actionsEl.innerHTML = "";
    const mk = (label, cb) => {
      if (typeof cb !== "function") return;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "panel-quick-btn";
      b.textContent = label;
      b.addEventListener("click", cb);
      actionsEl.appendChild(b);
    };
    if (mode === "disconnected") {
      mk("Open Settings", onOpenSettings);
      return;
    }
    if (mode === "retry") return;
    mk("Add Files", onOpenAddFiles);
  }

  function setStatus(text, cls = "", pathwayId = "", actionLabel = "", nextTone = false, onAction = null) {
    statusEl.textContent = text;
    statusEl.className =
      "versions-status" +
      (cls ? " " + cls : "") +
      (nextTone ? " luxon-next-step versions-status--next" : "");
    const label = actionLabel || (pathwayId ? doThisPathwayLabel(pathwayId) : "");
    paintVersionsStatusAction(statusEl, {
      pathwayId: typeof onAction === "function" ? "" : pathwayId,
      actionLabel: label,
      nextTone,
      onAction,
      pathwayButton,
      tr,
    });
  }

  /** @param {string} stepId @param {string} [cls] @param {string} [messageOverride] */
  function setNextStepStatus(stepId, cls = "versions-status-error", messageOverride = "") {
    const step = getNextStep(stepId);
    if (!step) {
      setStatus(messageOverride || stepId, cls);
      return;
    }
    setStatus(
      tr(messageOverride || step.message),
      cls,
      step.panelId,
      step.button,
      true,
    );
  }

  /** Pre-governance package check — file names + version, not a PDF viewer. */
  async function refreshPackageConfirm(project, bid, versionLabel = "", snapshotRunId = "", keyPrefix = "") {
    if (!packageHost) return;
    const p = String(project || "").trim();
    const b = String(bid || "").trim();
    if (!p || !b) {
      packageHost.replaceChildren();
      return;
    }
    await mountBidPackageConfirm({
      parent: packageHost,
      project: p,
      bid: b,
      versionLabel,
      snapshotRunId,
      keyPrefix,
    });
  }

  function formatLastModified(iso) {
    if (!iso) return "—";
    try {
      const d = new Date(iso);
      return d.toISOString().replace("T", " ").replace(/\.\d+Z$/, "Z");
    } catch {
      return iso;
    }
  }

  async function gatewayGet(path, signal) {
    noteOpenBid(getCurrentPrefix);
    const resp = await bidScopedFetch(path, { method: "GET", signal }, getCurrentPrefix, {
      unconfigured: versionsUnconfiguredMessage(),
    });
    if (!resp.ok) {
      let detail = "";
      try {
        const j = await resp.json();
        detail = j?.detail || "";
      } catch {
        /* ignore */
      }
      throw new Error(`HTTP ${resp.status}${detail ? ": " + detail : ""}`);
    }
    return resp.json();
  }

  const intentReview = createIntentReviewController({
    host: panelEl.querySelector("[data-intent-review]"),
    getPinned: () => pinnedIntentContext(typeof location !== "undefined" ? location.href : ""),
    listedPrefix: () =>
      prefixForSelection(
        getCurrentPrefix,
        projectSel?.value || "",
        bidSel?.value || "",
      ),
    fetchReading: (project, bid, run) =>
      gatewayGet(
        `/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(bid)}/intent-review?run=${encodeURIComponent(run)}`,
      ),
  });

  const readProjectList = projectsReadFlight((signal) => gatewayGet("/v1/projects", signal), getCurrentPrefix);
  async function loadProjects(preselect) {
    const epoch = ++projectsLoadEpoch; // Phase 6: a newer read (bid switch) owns the panel
    setStatus("Loading projects…");
    projectSel.innerHTML = "";
    bidSel.innerHTML = "";
    tableBody.innerHTML = "";
    let body;
    try {
      body = await readProjectList();
    } catch (e) {
      if (epoch !== projectsLoadEpoch) return;
      applyVersionsLoadFailure(e, "projects", {
        setStatus,
        setNextStepStatus,
        renderActions,
        statusEl,
        retry: () => loadProjects(preselect),
      });
      return;
    }
    if (epoch !== projectsLoadEpoch) return;
    const projects = Array.isArray(body?.projects) ? body.projects : [];
    if (!projects.length) {
      setStatus(
        "No projects published yet. Upload a Live Bid Package via Add Files first.",
        "versions-status-empty",
        "bid_upload",
      );
      renderActions("loaded");
      return;
    }
    renderActions("loaded");
    for (const p of projects) {
      const opt = document.createElement("option");
      opt.value = p.projectSlug;
      opt.textContent = p.isLegacyFlat
        ? `${p.projectSlug} (older bids)`
        : p.projectSlug;
      projectSel.appendChild(opt);
    }
    if (preselect && projects.some((p) => p.projectSlug === preselect)) {
      projectSel.value = preselect;
    }
    setStatus(
      `${projects.length} project${projects.length === 1 ? "" : "s"} loaded.`,
      "versions-status-ok",
    );
    const wantedBid = parseBidPrefixForViewer(getCurrentPrefix())?.bid;
    await loadBids(projectSel.value, wantedBid);
  }

  async function loadBids(project, preselectBid) {
    paintedVersions = [];
    bidSel.innerHTML = "";
    tableBody.innerHTML = "";
    if (!project) return;
    let body;
    try {
      body = await gatewayGet(
        `/v1/projects/${encodeURIComponent(project)}/bids`,
      );
    } catch (e) {
      applyVersionsLoadFailure(e, "bids", {
        setStatus,
        setNextStepStatus,
        statusEl,
        retry: () => loadBids(project, preselectBid),
      });
      return;
    }
    const rawBids = Array.isArray(body?.bids) ? body.bids : [];
    if (!rawBids.length) {
      setStatus(`No bids yet for ${project}.`, "versions-status-empty", "bid_upload");
      renderActions("loaded");
      return;
    }
    const wantedBid = preselectBid || parseBidPrefixForViewer(getCurrentPrefix())?.bid || "";
    const bids = await resolveEffectiveBidsForProject(gatewayGet, project, rawBids, wantedBid);
    fillVersionBidOptions(bidSel, bids, wantedBid, tr);
    await loadVersions(project, bidSel.value);
    climbStrip.refresh();
  }

  let selectionEpoch = 0;
  let versionsLoadEpoch = 0;
  let projectsLoadEpoch = 0;
  const {
    processWait,
    waitingPoll,
    processWaitApi,
    noteOpenableIds,
  } = createVersionsProcessSession({
    projectSel,
    bidSel,
    loadVersions: (p, b, opts) => loadVersions(p, b, opts),
    setNextStepStatus,
    setProcessWaiting,
    eventBus,
    topic: TOPICS.VERSIONS_START_WAITING_POLL,
    refresh: () => refresh(),
    selectBidFromPrefix: makeSelectBidFromPrefix({
      projectSel,
      bidSel,
      loadProjects,
      parseBidPrefixForViewer,
      coerceBidSlugToAvailable,
      bidOptions: _bidOptions,
      selectionEpoch: () => selectionEpoch,
    }),
  });

  /** @type {string} */
  let lastVersionsPaintKey = "";
  /** @type {string} last "project|bid" this panel painted rows for. */
  let lastVersionsListSelection = "";

  /**
   * @param {string} project
   * @param {string} bid
   * @param {{ quiet?: boolean }} [opts] quiet = Process poll (no Loading… flash / no DOM wipe if unchanged)
   * @returns {Promise<boolean>} true when at least one openable snapshot is listed
   */
  async function loadVersions(project, bid, opts = {}) {
    const quiet = Boolean(opts.quiet);
    if (!project || !bid) return false;
    if (!versionsSelectionMatches(projectSel.value, bidSel.value, project, bid)) return false;
    const selectionKey = `${project}|${bid}`;
    if (selectionKey !== lastVersionsListSelection) {
      // Phase 5: a different bid can never reuse the previous paint key —
      // a stale count banner or Package check must not survive a bid switch.
      lastVersionsListSelection = selectionKey;
      lastVersionsPaintKey = "";
      packageHost?.replaceChildren();
    }
    const loadEpoch = ++versionsLoadEpoch;
    try {
      runLedger.refresh();
    } catch {
      /* run ledger is additive */
    }
    const remembered = !quiet && !tableBody.rows.length ? readVersionsList(project, bid) : null;
    if (!quiet && !remembered) {
      paintedVersions = [];
      tableBody.innerHTML = "";
      filterRows();
      lastVersionsPaintKey = "";
      if (!dryAcceptStatusHeld()) {
        setStatus(`Loading snapshots for ${project}/${bid}…`);
      }
    }
    let body;
    try {
      body = await fetchVersionsBodyForBid(gatewayGet, project, bid, remembered, { quiet });
    } catch (e) {
      if (!versionsSelectionMatches(projectSel.value, bidSel.value, project, bid)) return false;
      if (quiet && tableBody.rows.length) return false;
      if (!isEmptyVersionsError(e)) {
        applyVersionsLoadFailure(e, "versions", {
          setStatus,
          setNextStepStatus,
          statusEl,
          retry: () => loadVersions(project, bid),
        });
        lastVersionsReadOk = false;
        return false;
      }
      // 404 "no manifests found" = empty list, not a scary HTTP error.
      body = { versions: [] };
    }
    lastVersionsReadOk = true;
    if (loadEpoch !== versionsLoadEpoch) return false;
    if (remembered) queueMicrotask(() => { void loadVersions(project, bid, { quiet: true }); });
    if (!versionsSelectionMatches(projectSel.value, bidSel.value, project, bid)) return false;
    const versions = (Array.isArray(body?.versions) ? body.versions : []).map(normalizeVersionRow);
    const listedPrefix = prefixForSelection(getCurrentPrefix, project, bid);
    const listedWait = processWaitForListedBid(processWait, listedPrefix);
    const ownsWait = listedWait === processWait;
    if (!versions.length) {
      paintedVersions = []; filterRows(); syncBidOptionCount(bidSel, bid, { openableCount: 0, receiptCount: 0 }, tr);
      // Clear durable signals so Recommended next cannot stale-Open a prior bid
      // (an empty list is a known answer: nothing published yet).
      applyVersionsOpenableSignal([], parseBidPrefixForViewer(listedPrefix)?.bid);
      lastVersionsPaintKey = "";
      if (quiet) tableBody.innerHTML = "";
      if (shouldKeepDryAcceptStatus({ phase: "idle" }, listedPrefix)) {
        setStatus(tr(DRY_ACCEPT_STATUS), "versions-status-ok");
      } else {
        releaseDryAcceptStatus();
        setStatus(
          tr(VERSIONS_EMPTY_SNAPSHOTS),
          "versions-status-empty",
          "bid_upload",
        );
      }
      renderActions("loaded");
      paintEmptyProcess(actionsEl, { prefix: listedPrefix, bid, selectionEpoch: () => selectionEpoch, processWaitApi, processWait, loadVersions: () => loadVersions(project, bid), setStatus, setProcessWaiting, waitingPoll, isUnsafe: isUnsafeProcessPrefix });
      if (!processWait.isActive()) waitingPoll.stop();
      void intentReview.refresh();
      return false;
    }
    // Resolve Process wait *before* painting rows — otherwise waitDone clears
    // processWaiting after receipt buttons already rendered as Processing…
    const currentManifestUrl =
      new URLSearchParams(window.location.search).get("manifest") || "";
    const loaded = resolveVersionsListLoadState({
      versions,
      atomWaiting: processWaiting.get() && ownsWait,
      processWait: listedWait,
      noteOpenableIds: (ids) => {
        if (!ownsWait) return;
        noteOpenableIds(ids);
      },
      currentManifestUrl,
      hasGeometry: hasOpenGeometry(),
    });
    const { paint, st, showWaiting, hasOpenable, needsProcess, paintKey } = loaded;
    syncBidOptionCount(bidSel, bid, loaded.signal, tr);
    const finished = finishedRunBeforeClear(processWait, paint, ownsWait);
    if (paint.stopWait && ownsWait) {
      if (paint.waitDone) clearRunnerOccupied(listedPrefix);
      processWait.clear();
      waitingPoll.stop();
    }
    applyVersionsOpenableSignal(versions, parseBidPrefixForViewer(listedPrefix)?.bid);
    if (
      shouldSkipVersionsPaint({
        quiet,
        paintKey,
        lastPaintKey: lastVersionsPaintKey,
        rowCount: tableBody.childElementCount,
      })
    ) {
      return hasOpenable;
    }
    lastVersionsPaintKey = paintKey;
    if (quiet) tableBody.innerHTML = "";
    if (paint.timedOut && ownsWait && processWait.claimCeiling?.()) {
      releaseDryAcceptStatus();
      markRunnerOccupied(listedPrefix);
      const ceilingPrefix = processWait.prefix?.() || listedPrefix;
      const ceilingRun = processWait.expectRunId?.() || "";
      void readProcessWaitCeiling({
        processWait,
        prefix: ceilingPrefix,
        runId: ceilingRun,
        stillViewing: () => versionsSelectionMatches(projectSel.value, bidSel.value, project, bid),
        setServerPhase: (phase) => processWait.setServerPhase?.(phase),
        setNextStepStatus,
        afterRead: () => {
          processWait.clear();
          waitingPoll.stop();
        },
      });
    } else if (shouldKeepDryAcceptStatus(st, listedPrefix)) {
      setStatus(tr(DRY_ACCEPT_STATUS), "versions-status-ok");
    } else {
      releaseDryAcceptStatus();
      const target = applyLegacyOpenTarget(
        versions,
        st,
        isOpenableViewerManifest,
        finished.runId || listedWait?.expectRunId?.() || "",
        finished.prefix,
        { bid },
      );
      const onOpen = target.openKey ? () => { setStatus(tr("Loading version…"), "versions-status-ok"); openSnapshotUrl(versionNavUrl(buildSnapshotNavUrl(manifestPublicUrl(target.openKey)), versions, target.openKey)); } : null;
      if (paint.waitDone && onOpen && !hasOpenGeometry() && !currentManifestUrl && !getOpenManifest()) onOpen();
      setStatus(target.mixed ? tr("Each bid opens its own version. Use Open on that row.") : tr(st.text), st.cls, target.mixed ? "" : st.pathwayId, target.mixed ? "" : st.actionLabel, false, onOpen || reprocessNewestAction(st, tableBody));
    }

    // Mark whichever *openable* version matches the loaded manifest as
    // "Active". Newest is the list head when it is not that Active row (D2e).
    versions.forEach((v, idx) => {
      const openable = isOpenableViewerManifest(v.manifestKey, v);
      const isCurrent = isCurrentVersionManifest(v.manifestKey, currentManifestUrl);
      const isNewest = idx === 0;
      const badgeKind = versionRowBadge({ isCurrent, isNewest, openable });
      const row = document.createElement("tr");
      if (badgeKind === "active") row.classList.add("versions-row-current");
      else if (badgeKind === "newest") row.classList.add("versions-row-newest");

      const tdRun = document.createElement("td");
      const runLabel = paintVersionRunCell(tdRun, versionDisplayLabel(v), badgeKind);
      tdRun.title = [
        v.manifestKey,
        "Process writes a new version. Your uploaded file names stay as they are.",
      ]
        .filter(Boolean)
        .join("\n");
      row.appendChild(tdRun);

      const tdLm = document.createElement("td");
      tdLm.textContent = formatLastModified(v.lastModified);
      row.appendChild(tdLm);

      const tdSize = document.createElement("td");
      tdSize.textContent = formatRecordSize(v);
      row.appendChild(tdSize);

      const tdAct = document.createElement("td");
      if (!openable) {
        paintVersionsReceipt(tdAct, {
          row: v,
          idx,
          showWaiting,
          processWait,
          currentManifestUrl,
          fallbackPrefix: prefixForSelection(getCurrentPrefix, project, bid),
          bid,
          selectionEpoch: () => selectionEpoch,
          processWaitApi,
          loadVersions: () => loadVersions(project, bid),
          versionsReadOk: () => lastVersionsReadOk,
          setStatus,
          runLabel,
          statusEl,
          setNextStepStatus,
          setProcessWaiting,
          waitingPoll,
          isUnsafe: isUnsafeProcessPrefix,
          onOpenSnapshot: (key) => {
            setStatus(tr("Loading version…"), "versions-status-ok");
            openSnapshotUrl(versionNavUrl(buildSnapshotNavUrl(manifestPublicUrl(key)), versions, key));
          },
          // U5: resolve a finished check's published manifest from the latest
          // painted list (a pull row's own manifestKey is never the version).
          resolveOpenableKey: (runId, pfx, notBefore) => {
            // A published manifest carries its own compute run id, never the
            // dry run's — so an unmatched runId may only fall back to a version
            // published at/after the check, never an older one.
            const exact = newestOpenableManifestKey(paintedVersions, isOpenableViewerManifest, runId, pfx);
            if (exact) {
              const row = (paintedVersions || []).find((r) => r && r.manifestKey === exact);
              if (String(row?.runId || "") === String(runId || "")) return exact;
            }
            const floor = Date.parse(String(notBefore || ""));
            if (!Number.isFinite(floor)) return "";
            const fresh = (paintedVersions || []).filter(
              (r) => r && (Date.parse(String(r.lastModified || "")) || 0) >= floor,
            );
            return newestOpenableManifestKey(fresh, isOpenableViewerManifest, "", pfx);
          },
        });
      } else {
        paintOpenableRowActions(tdAct, {
          v,
          isCurrent,
          bid,
          selectionPrefix: () => prefixForSelection(getCurrentPrefix, project, bid),
          selectionEpoch: () => selectionEpoch,
          processWait,
          processWaitApi,
          setProcessWaiting,
          waitingPoll,
          loadVersions: () => loadVersions(project, bid),
          setStatus,
          setNextStepStatus,
        });
      }
      row.appendChild(tdAct);
      labelVersionRow(row, panelEl.querySelector("[data-versions-table]"));
      tableBody.appendChild(row);
    });
    paintedVersions = versions;
    filterRows();
    openMatrix.sync();
    const packageRow = pickPackageConfirmVersion(versions, currentManifestUrl);
    const packageIsActive =
      packageRow &&
      isCurrentVersionManifest(packageRow.manifestKey, currentManifestUrl) &&
      isOpenableViewerManifest(packageRow.manifestKey, packageRow);
    const versionLabel = packageRow
      ? `${packageRow.runId || ""}${packageIsActive ? " · Active" : ""} · ${formatLastModified(packageRow.lastModified)}`
      : "";
    panelEl.dataset.versionsRunReceipt = packageRow
      ? `${String(packageRow.runId || "").trim()} · ${packageIsActive ? currentVersionActionLabel({ isCurrent: true, hasGeometry: hasOpenGeometry() }) : tr("Open")}`
      : "";
    void refreshPackageConfirm(
      project,
      bid,
      versionLabel,
      String(packageRow?.runId || "").trim(),
      resolveProcessPrefix(packageRow, prefixForSelection(getCurrentPrefix, project, bid)),
    );
    void intentReview.refresh();
    return hasOpenable;
  }

  projectSel.addEventListener("change", (ev) => {
    if (ev.isTrusted) selectionEpoch += 1;
    loadBids(projectSel.value);
  });
  bidSel.addEventListener("change", (ev) => {
    if (ev.isTrusted) selectionEpoch += 1;
    if (bidSel.value && bidSel.value !== LEGACY_FLAT_BID_SLUG) {
      // A person's switch (PHASE_40 §4 rule 2): away from an open snapshot it reloads onto the picked bid.
      activateDraftPrefix(prefixForSelection(getCurrentPrefix, projectSel.value, bidSel.value), null, { switch: true });
    }
    loadVersions(projectSel.value, bidSel.value);
    climbStrip.refresh();
  });

  refreshBtn.addEventListener("click", () => {
    const parsed = parseBidPrefixForViewer(getCurrentPrefix());
    loadProjects(parsed?.project || projectSel.value).then(() => {
      const bid = coerceBidSlugToAvailable(parsed?.bid, _bidOptions(bidSel));
      if (bidSel.value !== bid) {
        bidSel.value = bid;
        loadVersions(projectSel.value || parsed?.project, bid);
      }
    });
  });

  let wantedProject = ""; // request:open_panel {id:"versions", project} — open ON that project
  function open() {
    panelEl.classList.add("visible");
    const parsed = parseBidPrefixForViewer(getCurrentPrefix()), want = wantedProject;
    wantedProject = "";
    if (want && want !== projectSel.value) return loadProjects(want);
    // Field 2026-10-14: back from another tab with no bid opened yet, keep the chosen bid (not the first).
    if (!parsed?.bid && projectSel.value && bidSel.value) return loadVersions(projectSel.value, bidSel.value);
    // FE-014: back to Open Bid with this bid already listed — keep the list, refresh it quietly.
    const shown = parsed?.bid ? coerceBidSlugToAvailable(parsed.bid, _bidOptions(bidSel)) : "";
    if (shown && tableBody.rows.length && versionsSelectionMatches(projectSel.value, bidSel.value, parsed.project || projectSel.value, shown)) {
      return loadVersions(projectSel.value, bidSel.value, { quiet: true });
    }
    return loadProjects(parsed?.project).then(() => {
      const bid = coerceBidSlugToAvailable(parsed?.bid, _bidOptions(bidSel));
      if (bidSel.value !== bid) {
        bidSel.value = bid;
        return loadVersions(projectSel.value || parsed?.project, bid);
      }
    });
  }
  function close() {
    // Keep waitingPoll running while Process finishes — stop only on openable
    // snapshot, maxTicks, or dispose.
    panelEl.classList.remove("visible");
  }
  toggleBtn.addEventListener("click", () => {
    if (panelEl.classList.contains("visible")) close();
    else open();
  });

  const unsub = onSettingsChange(() => {
    if (panelEl.classList.contains("visible")) {
      void refreshVersionsSelection({ projectSel, bidSel, loadProjects, loadVersions, selectionEpoch: () => selectionEpoch });
    }
  });

  projectSel.__luxonLoadProjects = loadProjects;
  const unsubBidEvents = followVersionsBidEvents({ panelEl, projectSel, bidSel, getCurrentPrefix, loadVersions });

  async function refresh() {
    const project = projectSel.value;
    const bid = bidSel.value;
    if (!project || !bid) {
      const parsed = parseBidPrefixForViewer(getCurrentPrefix());
      await loadProjects(parsed?.project);
      return false;
    }
    return loadVersions(project, bid);
  }

  return {
    open,
    wantProject: (project) => { wantedProject = String(project || "").trim(); },
    refresh,
    startWaitingPoll: processWaitApi.startWaitingPoll,
    dispose: () => {
      search.dispose();
      waitingPoll.stop();
      processWaitApi.disposeWait();
      unsub();
      unsubBidEvents();
      openMatrix.dispose();
      close();
    },
  };
}
