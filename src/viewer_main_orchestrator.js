import { S } from "./viewer_main_state.js";
import { hooks } from "./viewer_main_hooks.js";
import { noteFriction } from "./friction_evidence.js";
import { installIngestRouteChooser } from "./ingest_routes.js";
import { getGatewayConfig } from "./gateway_settings.js";
import { getOrchestratorRunIdForPrefix } from "./gateway_settings.js";
import { onSettingsChange } from "./gateway_settings.js";
import { isAuthEnabled } from "./auth.js";
import { loginWithMicrosoft } from "./auth.js";
import { mountEmailSignInModal } from "./email_signin.js";
import { softSignInDomain } from "./email_signin.js";
import { loadCatalogue } from "./workspace/catalogue_source.js";
import { getCachedCatalogue } from "./workspace/catalogue_source.js";
import { parseDelimited } from "./lib/csv.js";
import { listLegacyPanelElements } from "./legacy_panels.js";

export function getLLMContext() {
  const v = S.manifestData?.viewer || {};
  const o = v.outputArtifacts || {};
  const rawPrefix = String(v.spacesKeyPrefix || "");
  const prefixForApi = rawPrefix.replace(/\/+$/, "");
  const mm = v.multiModelStatus && typeof v.multiModelStatus === "object"
    ? v.multiModelStatus
    : {};
  const liveRun = S.liveOrchestratorRun && typeof S.liveOrchestratorRun === "object"
    ? S.liveOrchestratorRun
    : null;
  const liveLaneStates = liveRun?.lane_states && typeof liveRun.lane_states === "object"
    ? Object.entries(liveRun.lane_states).map(([laneId, lane]) => ({
        laneId,
        status: String(lane?.status || "warning"),
        summary: String(lane?.summary || ""),
      }))
    : [];
  const orchestratorSummary = {
    status: String(liveRun?.release_gate_status || mm.status || "warning"),
    waveGateStatus: String(mm.agentOrchestrationModelStatus || "warning"),
    releaseGateStatus: String(liveRun?.release_gate_status || mm.agentOrchestrationModelStatus || "warning"),
    humanOverrideRequired:
      Boolean(liveRun?.human_override_required) ||
      String(mm.agentOrchestrationModelStatus || "warning") === "warning",
    manufacturingRunId: String(liveRun?.run_id || ""),
    identityAccessModelStatus: String(mm.identityAccessModelStatus || "warning"),
    workspaceSessionModelStatus: String(mm.workspaceSessionModelStatus || "warning"),
    semanticIngestModelStatus: String(mm.semanticIngestModelStatus || "warning"),
    fabricationSceneModelStatus: String(mm.fabricationSceneModelStatus || "warning"),
    procurementIntelligenceModelStatus: String(mm.procurementIntelligenceModelStatus || "warning"),
    agentOrchestrationModelStatus: String(mm.agentOrchestrationModelStatus || "warning"),
    lanes: liveLaneStates,
    notes: "",
  };
  const projectRunTrayQuality = Array.isArray(S.orchestratorRunTray)
    ? S.orchestratorRunTray.slice(0, 8).map((run) => {
        const lanes = run?.lane_states && typeof run.lane_states === "object"
          ? run.lane_states
          : {};
        const stepLane = lanes.step_logic_generate || {};
        const stepMetrics = stepLane?.metrics && typeof stepLane.metrics === "object"
          ? stepLane.metrics
          : {};
        const shared = run?.shared_artifacts && typeof run.shared_artifacts === "object"
          ? run.shared_artifacts
          : {};
        return {
          runId: String(run?.run_id || ""),
          projectSlug: String(run?.project_slug || ""),
          bidSlug: String(run?.bid_slug || ""),
          workspaceSessionId: String(run?.workspace_session_id || ""),
          updatedAtUtc: String(run?.updated_at_utc || ""),
          releaseGateStatus: String(run?.release_gate_status || "warning"),
          humanOverrideRequired: Boolean(run?.human_override_required),
          stepLogicStatus: String(stepLane?.status || "queued"),
          stepLogicSummary: String(stepLane?.summary || ""),
          stepQualityHint: String(stepMetrics.step_quality_hint || ""),
          stepQualityPercent: String(
            stepMetrics.fabrication_ifc_rows_with_linked_step_percent ||
              stepMetrics.linked_step_percent ||
              "",
          ),
          stepArtifactsPending: String(stepMetrics.step_artifacts_pending || ""),
          stepArtifactKeys: Object.keys(shared)
            .filter((k) => String(k || "").toLowerCase().includes("step"))
            .slice(0, 8),
        };
      })
    : [];
  return {
    computeRunId: String(v.computeRunId || ""),
    spacesKeyPrefix: rawPrefix,
    spacesKeyPrefixForApi: prefixForApi,
    publishedAtUtc: String(v.publishedAtUtc || ""),
    xktUrl: S.resolvedXktUrl,
    viewingMode: "ifc_coordination_shell",
    activeSceneId: String(S._activeScene?.sceneId || ""),
    activeSceneLabel: String(S._activeScene?.sceneLabel || ""),
    pickedEntityId: S.pickedEntity.id,
    pickedEntityName: S.pickedEntity.name,
    pickedEntityGlobalId: S.pickedEntity.globalId,
    pickedControllingDrawing: S.pickedEntity.controllingDrawing,
    scenes: Array.isArray(v.scenes)
      ? v.scenes.map((s) => ({
          sceneId: String(s?.sceneId || ""),
          sceneLabel: String(s?.sceneLabel || ""),
        }))
      : [],
    commercialPackages: Array.isArray(v.commercialPackages)
      ? v.commercialPackages.map((p) => ({
          packageId: String(p?.packageId || ""),
          label: String(p?.label || ""),
          sceneIds: Array.isArray(p?.sceneIds) ? p.sceneIds.map(String) : [],
        }))
      : [],
    sceneContractSummary:
      v.sceneContract && typeof v.sceneContract === "object"
        ? {
            status: String(v.sceneContract.status || "warning"),
            expectedIfcCoordinationScenes: Number(
              v.sceneContract.expectedIfcCoordinationScenes || 0,
            ),
            sceneCoveragePercent: Number(v.sceneContract.sceneCoveragePercent || 0),
            supportGroupCoveragePercent: Number(
              v.sceneContract.supportGroupCoveragePercent || 0,
            ),
            notes: String(v.sceneContract.notes || ""),
          }
        : {
            status: "warning",
            expectedIfcCoordinationScenes: 0,
            sceneCoveragePercent: 0,
            supportGroupCoveragePercent: 0,
            notes: "",
          },
    workspaceSessionSummary:
      v.workspaceSession && typeof v.workspaceSession === "object"
        ? {
            mode: String(v.workspaceSession.mode || "single_project"),
            projectSessionId: String(v.workspaceSession.projectSessionId || ""),
            collaborationLanes: Array.isArray(v.workspaceSession.collaborationLanes)
              ? v.workspaceSession.collaborationLanes.map(String)
              : [],
            sourceProjects: Array.isArray(v.workspaceSession.sourceProjects)
              ? v.workspaceSession.sourceProjects.map(String)
              : [],
            inheritedScenesCount: Number(v.workspaceSession.inheritedScenesCount || 0),
            inheritedAssembliesCount: Number(
              v.workspaceSession.inheritedAssembliesCount || 0,
            ),
            inheritedProcurementHintsCount: Number(
              v.workspaceSession.inheritedProcurementHintsCount || 0,
            ),
            activeAgentThreads: Number(v.workspaceSession.activeAgentThreads || 0),
            participantsCount: Number(
              S.liveWorkspaceSession &&
                Array.isArray(S.liveWorkspaceSession.participant_subjects)
                ? S.liveWorkspaceSession.participant_subjects.length
                : 0,
            ),
            status: String(v.workspaceSession.status || "warning"),
            lifecycleStatus: String(v.workspaceSession.lifecycleStatus || "seed"),
          }
        : {
            mode: "single_project",
            projectSessionId: "",
            collaborationLanes: [],
            sourceProjects: [],
            inheritedScenesCount: 0,
            inheritedAssembliesCount: 0,
            inheritedProcurementHintsCount: 0,
            activeAgentThreads: 0,
            participantsCount: Number(
              S.liveWorkspaceSession &&
                Array.isArray(S.liveWorkspaceSession.participant_subjects)
                ? S.liveWorkspaceSession.participant_subjects.length
                : 0,
            ),
            status: "warning",
            lifecycleStatus: "seed",
          },
    orchestratorSummary,
    projectRunTrayQuality,
    readinessJsonUrl:
      typeof o.transformerReadinessReportJson === "string"
        ? o.transformerReadinessReportJson
        : "",
    pdfBoqProposalsUrl:
      typeof o.pdfBoqProposalsCsv === "string" ? o.pdfBoqProposalsCsv : "",
    scopeReviewQueueUrl:
      typeof o.scopeReviewQueueCsv === "string" ? o.scopeReviewQueueCsv : "",
    boqLinesCsvUrl: typeof o.boqLinesCsv === "string" ? o.boqLinesCsv : "",
    scopeMatrixCsvUrl: typeof o.scopeMatrixCsv === "string" ? o.scopeMatrixCsv : "",
    boqCostingHintsCsvUrl:
      typeof o.boqCostingHintsCsv === "string" ? o.boqCostingHintsCsv : "",
    boqSummary: hooks.getBoqSummary(),
    costingSummary: hooks.getCostingSummary(),
  };
}

export function _detectLegacyFleetDrift(legacyFleet, profileMap) {
  if (!legacyFleet || typeof legacyFleet !== "object") return "";
  const legacyModels = new Set();
  const sources = Array.isArray(legacyFleet) ? legacyFleet : Object.values(legacyFleet);
  for (const cfg of sources) {
    if (!cfg || typeof cfg !== "object") continue;
    const name = String(cfg.model_name || cfg.modelName || cfg.model || "").trim();
    if (name) legacyModels.add(name);
  }
  if (!legacyModels.size) return "";
  const lanesCfg = profileMap?.lanes && typeof profileMap.lanes === "object" ? profileMap.lanes : {};
  const liveModels = new Set();
  for (const cfg of Object.values(lanesCfg)) {
    const name = String(cfg?.model_name || "").trim();
    if (name) liveModels.add(name);
  }
  if (!liveModels.size) return "";
  const onlyLegacy = [...legacyModels].filter((m) => !liveModels.has(m));
  const onlyLive = [...liveModels].filter((m) => !legacyModels.has(m));
  if (!onlyLegacy.length && !onlyLive.length) return "";
  const bits = [];
  if (onlyLegacy.length) bits.push(`legacy-only: ${onlyLegacy.join(", ")}`);
  if (onlyLive.length) bits.push(`live-only: ${onlyLive.join(", ")}`);
  return `manifest viewer.multiModelFleet disagrees with live profile-map (${bits.join(" · ")})`;
}

export function getOrchestratorSnapshot() {
  const v = S.manifestData?.viewer || {};
  const activeRunId = getOrchestratorRunIdForPrefix(
    String(v.spacesKeyPrefix || "").replace(/\/+$/, ""),
  );
  const mm = v.multiModelStatus && typeof v.multiModelStatus === "object"
    ? v.multiModelStatus
    : {};
  const liveRun = S.liveOrchestratorRun && typeof S.liveOrchestratorRun === "object"
    ? S.liveOrchestratorRun
    : null;
  const liveSharedArtifacts =
    liveRun?.shared_artifacts && typeof liveRun.shared_artifacts === "object"
      ? liveRun.shared_artifacts
      : {};
  const laneStates = {};
  if (liveRun?.lane_states && typeof liveRun.lane_states === "object") {
    for (const [laneId, lane] of Object.entries(liveRun.lane_states)) {
      const laneShared =
        lane?.shared_artifacts && typeof lane.shared_artifacts === "object"
          ? lane.shared_artifacts
          : {};
      laneStates[laneId] = {
        role: String(lane?.role || ""),
        model_profile: String(lane?.model_profile || ""),
        model_name: String(lane?.model_name || ""),
        model_family: String(lane?.model_family || ""),
        planned_agent_count: Number(lane?.planned_agent_count || 1),
        status: String(lane?.status || "warning"),
        summary: String(lane?.summary || ""),
        metrics: lane?.metrics && typeof lane.metrics === "object" ? lane.metrics : {},
        shared_artifacts:
          Object.keys(laneShared).length ? laneShared : { ...liveSharedArtifacts },
      };
    }
  }
  const legacyFleet =
    v.multiModelFleet && typeof v.multiModelFleet === "object" ? v.multiModelFleet : null;
  const driftWarning = _detectLegacyFleetDrift(legacyFleet, S.liveOrchestratorProfileMap);
  return {
    source: liveRun ? "live+manifest" : "manifest",
    active_run_id: String(activeRunId || ""),
    run_id: String(liveRun?.run_id || ""),
    workspace_session_id: String(hooks._resolveWorkspaceSessionId() || ""),
    workspace_session_detail: S.liveWorkspaceSession && typeof S.liveWorkspaceSession === "object"
      ? S.liveWorkspaceSession
      : null,
    release_gate_status: String(
      liveRun?.release_gate_status || mm.agentOrchestrationModelStatus || "warning",
    ),
    human_override_required:
      Boolean(liveRun?.human_override_required) ||
      String(mm.agentOrchestrationModelStatus || "warning") === "warning",
    lane_states: laneStates,
    profile_map: S.liveOrchestratorProfileMap && typeof S.liveOrchestratorProfileMap === "object"
      ? S.liveOrchestratorProfileMap
      : null,
    legacy_six_model_fleet: legacyFleet,
    _drift_warning: driftWarning,
    run_tray: Array.isArray(S.orchestratorRunTray) ? S.orchestratorRunTray : [],
    multi_model_status: {
      status: String(liveRun?.release_gate_status || mm.status || "warning"),
      identity: String(mm.identityAccessModelStatus || "warning"),
      workspace: String(mm.workspaceSessionModelStatus || "warning"),
      semantic: String(mm.semanticIngestModelStatus || "warning"),
      fabrication: String(mm.fabricationSceneModelStatus || "warning"),
      procurement: String(mm.procurementIntelligenceModelStatus || "warning"),
      orchestration: String(mm.agentOrchestrationModelStatus || "warning"),
    },
  };
}

export function setActiveScene(activeSceneId) {
  const root = document.getElementById("scene_picker");
  if (!root) return;
  for (const btn of root.querySelectorAll("button.scene-tab")) {
    btn.setAttribute(
      "aria-selected",
      btn.dataset.sceneId === activeSceneId ? "true" : "false",
    );
  }
}

export function _legacyPanelForToggleId(toggleId) {
  const stem = String(toggleId || "").replace(/^toggle_/, "");
  if (!stem) return null;
  const panelIdByToggle = {
    data: "side_panel",
    bid_upload: "bid_panel",
  };
  const panelId = panelIdByToggle[stem] || `${stem}_panel`;
  return document.getElementById(panelId);
}

export function installLegacyPanelTabBehavior() {
  const flyout = document.querySelector(".luxon-drawer-flyout");
  if (!flyout) return;
  flyout.addEventListener(
    "click",
    (ev) => {
      const target = /** @type {HTMLElement} */ (ev.target);
      const clickedBtn = target?.closest?.("button[data-drawer-toggle]");
      if (!clickedBtn) return;
      const toggleId = clickedBtn.id;
      const targetPanel = _legacyPanelForToggleId(toggleId);
      for (const p of listLegacyPanelElements()) {
        if (p !== targetPanel) p.classList.remove("visible");
      }
    },
    true,
  );
}

export function buildPlaceholderPanel({ id, title, kind, summary }) {
  return {
    id,
    title,
    mount({ container }) {
      const wrap = document.createElement("div");
      wrap.dataset.placeholder = kind;
      wrap.style.cssText =
        "display:flex;flex-direction:column;gap:0.35rem;color:#cfd2d9;";
      const head = document.createElement("p");
      head.style.cssText =
        "margin:0;font-size:var(--lux-fs-xs, 0.8rem);color:#f0f4f8;font-weight:600;";
      head.textContent = title;
      const sub = document.createElement("p");
      sub.style.cssText =
        "margin:0;font-size:var(--lux-fs-xs, 0.8rem);color:#9aa0a6;line-height:1.4;";
      sub.textContent = summary;
      const tag = document.createElement("span");
      tag.style.cssText =
        "align-self:flex-start;font-size:var(--lux-fs-xs, 0.8rem);text-transform:uppercase;letter-spacing:0.06em;color:#f6c177;border:1px solid #5a4524;border-radius:3px;padding:0.05rem 0.35rem;";
      tag.textContent = "Placeholder — composer lane pending";
      wrap.appendChild(head);
      wrap.appendChild(sub);
      wrap.appendChild(tag);
      container.appendChild(wrap);
      return {
        unmount() {
          wrap.remove();
        },
        // Composers can probe the placeholder to confirm the shell
        // mounted it correctly during integration:
        isPlaceholder: true,
        kind,
      };
    },
  };
}

export function installLegacyIngestConnectStrip() {
  installIngestRouteChooser({ getGatewayConfig, onSettingsChange });
}

export function openSoftSignIn() {
  try {
    mountEmailSignInModal({
      host: document.body,
      requiredDomain: softSignInDomain(import.meta.env || {}),
      onSignIn: () => {
        try {
          const url = new URL(window.location.href);
          url.searchParams.delete("demo");
          if ((url.searchParams.get("manifest") || "").toLowerCase() === "demo") {
            url.searchParams.delete("manifest");
          }
          window.location.assign(url.toString());
        } catch {
          window.location.reload();
        }
      },
    });
  } catch {
    /* sign-in is advisory; never break the viewer */
  }
}

export function wireSignInRequest() {
  if (window.__luxonSignInWired) return;
  window.__luxonSignInWired = true;
  window.addEventListener("luxon:request-sign-in", () => {
    try {
      if (isAuthEnabled()) {
        void loginWithMicrosoft();
        return;
      }
    } catch {
      /* fall through to soft sign-in */
    }
    openSoftSignIn();
  });
}

export async function _getWorkspaceProvider() {
  if (S._workspaceProvider) return S._workspaceProvider;
  const { selectWorkspaceProvider } = await import(
    "./workspace/workspace_provider_select.js"
  );
  S._workspaceProvider = await selectWorkspaceProvider({
    search: window.location.search,
    loadDelegated: () => import("./workspace/delegated_graph_provider.js"),
    loadGateway: () => import("./workspace/graph_sharepoint_provider.js"),
    loadMock: () => import("./workspace/mock_sharepoint_provider.js"),
    notify: (kind, msg) =>
      S._shell?.host?.notify?.(kind, msg, { source: "workspace_provider" }),
  });
  return S._workspaceProvider;
}

export async function _discoverWorkspaceImages() {
  try {
    const [provider, { isImage }] = await Promise.all([
      _getWorkspaceProvider(),
      import("./workspace/workspace_provider.js"),
    ]);
    const libs = await provider.listLibraries();
    const out = [];
    const seen = new Set();
    const queue = (Array.isArray(libs) ? libs : []).map((l) => l.id);
    let budget = 250; // guard against pathological / cyclic trees
    while (queue.length && budget-- > 0) {
      const folderId = queue.shift();
      if (seen.has(folderId)) continue;
      seen.add(folderId);
      let children = [];
      try {
        children = await provider.listFolder(folderId);
      } catch {
        children = [];
      }
      for (const it of children) {
        if (it && it.kind === "folder") queue.push(it.id);
        else if (isImage(it)) out.push(it);
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function _invalidateImageIndex() {
  S._imageIndexPromise = null;
}

export function _workspaceImageIndex() {
  if (!S._imageIndexPromise) {
    S._imageIndexPromise = (async () => {
      try {
        const [items, { buildImageBank, indexImages }] = await Promise.all([
          _discoverWorkspaceImages(),
          import("./workspace/image_bank.js"),
        ]);
        return indexImages(buildImageBank(items));
      } catch {
        return null;
      }
    })();
  }
  return S._imageIndexPromise;
}

export async function _imagesForWorkspaceDoc(docId) {
  const id = String(docId || "").trim();
  if (!id) return [];
  try {
    const [index, { imagesForDoc }] = await Promise.all([
      _workspaceImageIndex(),
      import("./workspace/image_bank.js"),
    ]);
    if (!index) return [];
    return imagesForDoc(index, id);
  } catch {
    return [];
  }
}

export async function _resolveWorkspaceImageThumb(itemId) {
  try {
    const [provider, { resolveImageUrl }] = await Promise.all([
      _getWorkspaceProvider(),
      import("./workspace/image_cache.js"),
    ]);
    return await resolveImageUrl(provider, itemId);
  } catch {
    return "";
  }
}

export function _openImagePicker(onPull) {
  void _openWorkspacePicker(async (items) => {
    // JB-2: the type filter says what it skipped — never a silent discard.
    const bank = await import("./workspace/image_bank.js");
    const images = bank.filterImagePullWithHonesty(items, S._pullHooks());
    if (typeof onPull === "function") onPull(images);
  });
}

export function _useImageInBuild(chip) {
  if (!chip || typeof chip !== "object") return;
  const name = String(chip.name || chip.label || "image");
  try {
    eventBus.publish("ingest:row_added", {
      source: "image",
      sourceType: "image",
      rowId: `img:${chip.itemId || name}`,
      filename: name,
      ingestUtc: new Date().toISOString(),
      provenance: {
        source: "sharepoint",
        itemId: String(chip.itemId || ""),
        name,
        webUrl: String(chip.webUrl || ""),
        revision: String(chip.revisionTag || ""),
        docId: String(chip.docId || ""),
        kind: "image",
      },
    });
  } catch {
    /* bus is best-effort */
  }
}

export async function _openWorkspacePicker(onPull, pullHooks = {}) {
  // E1 (FABLE_3_0 ∞): the wiring lives in workspace/workspace_picker_host.js; this god-file only lends its closures.
  const { openWorkspacePickerHost } = await import("./workspace/workspace_picker_host.js");
  return openWorkspacePickerHost(onPull, {
    getProvider: _getWorkspaceProvider,
    getSession: () => hooks._openWorkspaceSession(),
    publish: (type, payload) => eventBus.publish(type, payload),
    pullHooks: S._pullHooks,
    getPrefix: pullHooks.getPrefix,
    loadCatalogue: () => _loadPartsBankCatalogue(),
    keyPrefix: () => String(S.manifestData?.viewer?.spacesKeyPrefix || "").replace(/\/+$/, ""),
    notify: (...args) => S._shell?.host?.notify?.(...args),
    noteFriction,
  });
}

export async function _sendBackToWorkspace(artifact) {
  const { sendBackToWorkspace } = await import("./workspace/send_back.js");
  return sendBackToWorkspace(artifact, {
    getProvider: _getWorkspaceProvider,
    notify: (...a) => S._shell?.host?.notify?.(...a),
    publish: (type, payload) => eventBus.publish(type, payload),
  });
}

export function _applyStepServingJoin(rows, auditText) {
  if (!Array.isArray(rows) || !rows.length || !auditText) return;
  const byRelPath = new Map();
  for (const a of parseDelimited(auditText).rows) {
    const rel = String(a.step_artifact_rel_path || "").trim();
    const pub = String(a.public_url || "").trim();
    if (rel && pub && hooks.artifactInBid(pub) && !byRelPath.has(rel)) byRelPath.set(rel, pub);
  }
  if (!byRelPath.size) return;
  for (const row of rows) {
    const rel = String(row.step_artifact_rel_path || "").trim();
    if (rel && byRelPath.has(rel)) row.step_public_url = byRelPath.get(rel);
  }
}

export async function _loadPartsBankCatalogue() {
  const stampedComponents = hooks.reviewArtifactUrl
    ? hooks.reviewArtifactUrl("componentsCsv")
    : hooks.artifactInBid(S.manifestData?.viewer?.outputArtifacts?.componentsCsv);
  const url = stampedComponents || hooks.artifactInBid(
    S.manifestData?.viewer?.outputArtifacts?.reuseCatalogueCsv || "",
  );
  if (!url) {
    return (await import("./workspace/parts_bank.js")).reuseCatalogueFallback(!!S.manifestData);
  }
  const auditUrl = hooks.artifactInBid(S.manifestData?.viewer?.outputArtifacts?.stepServingAuditCsv);
  // Cold path: kick off the STEP-audit fetch IN PARALLEL with the catalogue
  // fetch — these were sequential — two round-trips. Warm path (already cached
  // and joined): skip the audit fetch entirely so re-opening costs nothing.
  const cached = getCachedCatalogue(url);
  const alreadyJoined = Boolean(cached && cached.rows && cached.rows.__stepJoined);
  const auditTextP =
    auditUrl && !alreadyJoined ? hooks._fetchTextSafe(auditUrl) : Promise.resolve("");
  let entry;
  try {
    entry = cached || (await loadCatalogue(url));
  } catch {
    return (await import("./workspace/parts_bank.js")).reuseCatalogueFallback(!!S.manifestData);
  }
  const rows = entry.rows;
  if (entry.truncated) {
    console.warn(
      `AEP AI parts bank: catalogue has ${entry.total} rows; the viewer shows ` +
        `the first ${rows.length}. Raise the parse cap or paginate the publish ` +
        `so tail parts keep their reuse/STEP hints.`,
    );
  }
  if (!rows.__stepJoined) {
    _applyStepServingJoin(rows, await auditTextP);
    // Non-enumerable so the join flag never leaks into row iteration / columns.
    Object.defineProperty(rows, "__stepJoined", {
      value: true,
      enumerable: false,
      configurable: true,
    });
  }
  return rows;
}

hooks.getLLMContext = getLLMContext;
hooks._detectLegacyFleetDrift = _detectLegacyFleetDrift;
hooks.getOrchestratorSnapshot = getOrchestratorSnapshot;
hooks.setActiveScene = setActiveScene;
hooks._legacyPanelForToggleId = _legacyPanelForToggleId;
hooks.installLegacyPanelTabBehavior = installLegacyPanelTabBehavior;
hooks.buildPlaceholderPanel = buildPlaceholderPanel;
hooks.installLegacyIngestConnectStrip = installLegacyIngestConnectStrip;
hooks.openSoftSignIn = openSoftSignIn;
hooks.wireSignInRequest = wireSignInRequest;
hooks._getWorkspaceProvider = _getWorkspaceProvider;
hooks._discoverWorkspaceImages = _discoverWorkspaceImages;
hooks._invalidateImageIndex = _invalidateImageIndex;
hooks._workspaceImageIndex = _workspaceImageIndex;
hooks._imagesForWorkspaceDoc = _imagesForWorkspaceDoc;
hooks._resolveWorkspaceImageThumb = _resolveWorkspaceImageThumb;
hooks._openImagePicker = _openImagePicker;
hooks._useImageInBuild = _useImageInBuild;
hooks._openWorkspacePicker = _openWorkspacePicker;
hooks._sendBackToWorkspace = _sendBackToWorkspace;
hooks._applyStepServingJoin = _applyStepServingJoin;
hooks._loadPartsBankCatalogue = _loadPartsBankCatalogue;
