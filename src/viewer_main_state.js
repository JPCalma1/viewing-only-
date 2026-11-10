/** Shared viewer boot state. main.js and the extracted helpers read the same bindings. */
import { noteFriction } from "./friction_evidence.js";
import { createSignedDownloadSigner } from "./signed_download.js";
import { isGuestModeRequested as _isGuestModeRequested } from "./guest_mode.js";
import { resolveDemoManifestUrl as _resolveDemoManifestUrl } from "./guest_mode.js";
import { resolveGatewayAuth } from "./gateway_settings.js";

export const S = {};
S.statusEl = document.getElementById("status");
S.pickEl = document.getElementById("pick");
S.helpPanel = document.getElementById("help_panel");
S.sidePanel = document.getElementById("side_panel");
S.chatPanel = document.getElementById("chat_panel");
S.ingestPanel = document.getElementById("ingest_panel");
S.bidPanel = document.getElementById("bid_panel");
S.docsPanel = document.getElementById("docs_panel");
S.archivePanel = document.getElementById("archive_panel");
S.versionsPanel = document.getElementById("versions_panel");
S.filesPanel = document.getElementById("files_panel");
S.componentsPanel = document.getElementById("components_panel");
S.reuseGalaxyPanel = document.getElementById("reuse_galaxy_panel");
S.eaPanel = document.getElementById("ea_panel");
S.stepDecisionsPanel = document.getElementById("step_decisions_panel");
S.vendorLinksPanel = document.getElementById("vendor_links_panel");
S.vendorCatalogPanel = document.getElementById("vendor_catalog_panel");
S.procurementPanel = document.getElementById("procurement_panel");
S.decisionSpacePanel = document.getElementById("decision_space_panel");
S.withdrawPanel = document.getElementById("withdraw_panel");
S.linksList = document.getElementById("links_list");
S.csvList = document.getElementById("csv_list");
S.boqTable = document.getElementById("boq_table");
S.boqHint = document.getElementById("boq_hint");
S.scopeTable = document.getElementById("scope_table");
S.scopeHint = document.getElementById("scope_hint");
S._shell = null;
S._drawer = null;
S._workspaceProvider = null;
S.COACH_NUDGE_DISMISS_KEY = "luxon.coach.nudgeDismissed.v1";
S._coachOverlay = null;
S._coachRunning = false;
S._stepPreview = null;
S._statusBridge = { status: { text: "", at: 0 }, pick: { text: "", at: 0 } };
S.params = new URLSearchParams(window.location.search);
S._guestMode = _isGuestModeRequested(window.location.href);
S._demoManifestUrl = S._guestMode
  ? _resolveDemoManifestUrl({
      href: window.location.href,
      env: import.meta.env || {},
      fallback: "",
    })
  : "";
S.rawManifest = S._guestMode
  ? S._demoManifestUrl || (S.params.get("manifest") || "").trim()
  : (S.params.get("manifest") || "").trim();
S.rawXkt = (S.params.get("xkt") || "").trim();
S.rawGltf = (S.params.get("gltf") || "").trim();
S.rawHighlight = (S.params.get("highlight") || "").trim();
S.rawBoq = (S.params.get("boq") || "").trim();
S.rawScope = (S.params.get("scope") || "").trim();
S.manifestPubkeyUrl = String(import.meta.env?.VITE_LUXON_MANIFEST_PUBKEY_URL || "").trim();
S.manifestData = null;
S.liveOrchestratorRun = null;
S.liveOrchestratorRunCacheKey = "";
S._orchestratorSse = {
  /** @type {AbortController | null} */
  controller: null,
  /** @type {string} */
  cacheKey: "",
  /** @type {boolean} */
  active: false,
};
S._dfmaKernel = null;
S.orchestratorPulse = null;
S.orchestratorRunTray = [];
S.orchestratorRunTrayScopeKey = "";
S.filesPanelHandle = null;
S.versionsPanelHandle = null;
S.eaPanelHandle = null;
S.stepDecisionsPanelHandle = null;
S.docsPanelHandle = null;
S.liveWorkspaceSession = null;
S.liveWorkspaceSessionCacheKey = "";
S.liveOrchestratorProfileMap = null;
S.viewerPrincipal = null;
S._gatewayConfigured = false;
S.withdrawPanelHandle = null;
S._ROLE_ORDER = ["viewer", "operator", "approver", "admin"];
S._resolvedShellCache = null;
S._signDownloadKey = createSignedDownloadSigner({
  resolveAuth: resolveGatewayAuth,
});
S.resolvedXktUrl = "";
S._sceneList = [];
S._activeScene = null;
S._sceneSortMode = "manifest";
S.pickedEntity = {
  id: "",
  name: "",
  globalId: "",
  controllingDrawing: "",
};
S._globalIdLookup = null;
S._boqPreviewRows = [];
S._scopePreviewRows = [];
S._IFC_GLOBAL_ID_RE = /^[0-9A-Za-z_$]{22}$/;
S._boqState = {
  summary: { totalLines: 0, linesWithIfcMatch: 0, linesWithoutIfcMatch: 0 },
  /** @type {Map<string, {revision: string, status: string}> | null} */
  docIndex: null,
  /** @type {Map<string, {method: string, confidence: string, suggestedRatePhp: string, sampleCount: string, lastSeenYear: string, sampleProjects: string}> | null} */
  costingIndex: null,
  /** Key under which costingIndex was built; invalidates on prefix change. */
  costingIndexKey: "",
  /** In-flight promise so concurrent callers don't both fetch. */
  costingIndexPromise: null,
  /** Summary of the costing-hint coverage, surfaced to the LLM envelope. */
  costingSummary: {
    totalBoqLines: 0,
    matchedLines: 0,
    coverage: 0,
    byMethod: {},
    topMaterialsWithHints: [],
    topMaterialsWithoutHints: [],
  },
};
S._runtimeTelemetry = {
  lastPollAttemptAt: undefined,
  lastSuccessfulPollAt: undefined,
  pollLatencyMs: undefined,
  lastPollOk: undefined,
  stale: false,
  staleReason: undefined,
  streamLive: false,
};
// One missed bid-events fallback tick (60 s) plus margin; a live quiet stream is not stale.
S.POLL_STALE_THRESHOLD_MS = 90_000;
S._scopeTableFilterRef = { current: "all" };
S.pickWiredOnce = false;
S._imageIndexPromise = null;
S._pullHooks = () => ({ notify: (...a) => S._shell?.host?.notify?.(...a), noteFriction });

S.AnnotationsPlugin = undefined;
S.Viewer = undefined;
S.XKTLoaderPlugin = undefined;
S.GLTFLoaderPlugin = undefined;

/** Bid prefix + workspace session id for resume-state persistence (S10-4). */
export function resumeStateCoords() {
  const bidPrefix = String(S.manifestData?.viewer?.spacesKeyPrefix || "")
    .replace(/\/+$/, "")
    .trim();
  const sessionId = String(
    S.manifestData?.viewer?.workspaceSession?.projectSessionId ||
      S.manifestData?.viewer?.workspaceSession?.sessionId ||
      S.liveOrchestratorRun?.workspace_session_id ||
      "",
  ).trim();
  return { bidPrefix, sessionId };
}
