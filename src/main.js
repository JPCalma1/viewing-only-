import { S, resumeStateCoords as _resumeStateCoords } from "./viewer_main_state.js";
import { hooks } from "./viewer_main_hooks.js";

// Lazy xeokit SDK. The engine (~1.7 MB) loads via dynamic import() so the
// shell paints immediately and Vite emits xeokit as its own cached chunk.
// The four symbols are `let`s assigned once _loadXeokitSdk() resolves; all
// readers run post-load, so they see the assigned binding, never the hoist.
let AnnotationsPlugin;
let Viewer;
let XKTLoaderPlugin;
let GLTFLoaderPlugin;
let _xeokitSdkPromise = null;
function _loadXeokitSdk() {
  if (!_xeokitSdkPromise) {
    _xeokitSdkPromise = import("@xeokit/xeokit-sdk").then((sdk) => {
      AnnotationsPlugin = sdk.AnnotationsPlugin;
      Viewer = sdk.Viewer;
      XKTLoaderPlugin = sdk.XKTLoaderPlugin;
      GLTFLoaderPlugin = sdk.GLTFLoaderPlugin;
      S.AnnotationsPlugin = AnnotationsPlugin;
      S.Viewer = Viewer;
      S.XKTLoaderPlugin = XKTLoaderPlugin;
      S.GLTFLoaderPlugin = GLTFLoaderPlugin;
      return sdk;
    });
  }
  return _xeokitSdkPromise;
}

// Lazy landing object: it statically imports xeokit geometry classes, so a
// static import here would drag the engine back into the entry chunk. Loaded
// only when a Viewer already exists (a scene URL was requested).
let _mountLandingObjectFn = null;

import { hideBootLoading as _hideBootLoading } from "./boot_loading.js";
import { geometryUrlInScope, manifestScopePrefix, scopedArtifactUrl } from "./geometry_scope.js";
import { noteFriction } from "./friction_evidence.js";
import { highlightBoqRowsForPickedIfc, wireBoqRowHighlightViaScope } from "./boq_highlight.js";
import { paintBoqCostMatch, paintBoqProvenanceStatus } from "./boq_strip_pills.js";
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { setDataEmptyHint } from "./data_empty_hints.js";
import {
  mountScopeTableFilters,
  scopeRowMatchesFilter,
} from "./scope_table_filters.js";
import { formatSceneSizeBadge } from "./scene_badge.js";
import { loadFederatedSceneIfEnabled, mountSceneLoadAsk, openingSceneUrl, planSceneOpen } from "./scene/scene_open.js";
import { mountShell } from "./viewer_shell.js";
import { hostCurrentBid, seedHostCurrentBid } from "./bid_prefix.js";
import { mountDrawer } from "./drawer.js";
import { watchPanelsForClose } from "./panel_close_watch.js";
import { mountTextScaleControl } from "./text_scale.js";
import { mountLanguageToggle, installLiveTranslation } from "./i18n.js";
import { makeButton } from "./ui/buttons.js";
import {
  resolveShellChoice,
  SHELL_SPINE,
  SHELL_CLASSIC,
  SHELL_STORAGE_KEY,
  SHELL_COHORT_KEY,
} from "./shell_pref.js";
import { createSignedDownloadSigner } from "./signed_download.js";
import {
  buildOverlayPlan as _buildRoutingOverlayPlan,
  parseRoutingCsv as _parseRoutingCsv,
} from "./panels/routing_overlay.js";
import {
  createXeokitPinRenderer as _createXeokitPinRenderer,
  makeViewerEntityCentroidResolver as _makeViewerEntityCentroidResolver,
  routingOverlayEnabledFromUrl as _routingOverlayEnabledFromUrl,
} from "./panels/routing_overlay_xeokit.js";
import {
  applyViewModeToScene as _applyViewModeToScene,
  getViewMode as _getViewMode,
  listViewModes as _listViewModes,
  recommendViewModeForIfcType as _recommendViewModeForIfcType,
  recommendViewModeForMeta as _recommendViewModeForMeta,
} from "./view_modes.js";
import {
  CAMERA_PRESETS as _CAMERA_PRESETS,
  applyCameraPose as _applyCameraPose,
  getCameraPreset as _getCameraPreset,
  tuneCameraControl as _tuneCameraControl,
  getCameraProjection as _getCameraProjection,
  toggleCameraProjection as _toggleCameraProjection,
  projectionLabel as _projectionLabel,
} from "./camera_presets.js";
import {
  buildViewerSseHandlers as _buildViewerSseHandlers,
  createSseDispatcher as _createSseDispatcher,
} from "./sse_dispatcher.js";
import {
  buildGuestRoleGates as _buildGuestRoleGates,
  isGuestModeRequested as _isGuestModeRequested,
  mountGuestBanner as _mountGuestBanner,
  resolveDemoManifestUrl as _resolveDemoManifestUrl,
} from "./guest_mode.js";
import {
  runGuestTour as _runGuestTour,
  scheduleGuestTour as _scheduleGuestTour,
} from "./guest_tour_schedule.js";
import {
  DEFAULT_DEMO_TOUR as _DEFAULT_DEMO_TOUR,
  parseTourScript as _parseTourScript,
  runTour as _runTour,
} from "./tour.js";
// Pure first-run-checklist helpers. Already in the entry chunk transitively
// (drawer → help_panel → first_run_guide), so importing them here is free; the
// coach writes the SAME doneIds store the Help checklist reads.
import {
  computeGuideProgress as _computeGuideProgress,
  loadDoneIds as _loadDoneIds,
  saveDoneIds as _saveDoneIds,
  toggleDoneId as _toggleDoneId,
} from "./first_run_guide.js";
import {
  applyResumeState as _applyResumeState,
  loadResumeState as _loadResumeState,
  loadMirroredResumeState as _loadMirroredResumeState,
  mountWorkspaceSessionPill as _mountWorkspaceSessionPill,
  saveResumeState as _saveResumeState,
  summarizeWorkspaceSession as _summarizeWorkspaceSession,
} from "./workspace_session.js";
// Boxes A–G mount contract — see app/docs/audits/mount_contract.md
// + the sprint charter at app/docs/BOXES_A_TO_G_SPRINT.md §"Opus O".
import { mountParameterBox } from "./parameter_box.js";
import { installAdvancedPanelToggle } from "./advanced_panel.js";
import { wireAllIngestPanel } from "./wire_all_ingest.js";
import { installIngestRouteChooser } from "./ingest_routes.js";
import { mountLLMBox } from "./llm_box.js";
import { mountDecisionStrip } from "./decision_strip.js";
import { mountIdentityHeader } from "./identity_header.js";
import { mountSceneBox } from "./scene_box.js";
import { mountWelcomeCard, rememberLastProject } from "./welcome_card.js";
import { openSnapshotWithoutXkt } from "./open_snapshot_without_xkt.js";
import { maybeAutoResumeWfhSession } from "./wfh_session_bridge.js";
import { createRuntimeToolbarTools } from "./toolbar_tools.js";
import { showSceneLoadError, clearSceneLoadError } from "./scene_load_error.js";
import { markGeometryReady } from "./viewer_geometry_state.js";
import { friendlyErrorLine } from "./error_messages.js";
import { mountOrchestrationTimeline } from "./orchestration_timeline.js";
import * as eventBus from "./event_bus.js";
// Track A (app/docs/UI_SDK_ADOPTION_PLAN.md): the toast bridge parser is a
// tiny pure module (it imports only the event bus). The Shoelace-bearing
// `./ui/sl.js` is loaded lazily, behind the ?toasts=1 flag, so it never
// enters the entry chunk — guard G2 in the adoption plan.
import {
  mountToastBridge as _mountToastBridge,
  toastsEnabledFromUrl as _toastsEnabledFromUrl,
} from "./ui/toast_bridge.js";
// Track B (app/docs/UI_SDK_ADOPTION_PLAN.md): nanostores is a ~300-byte
// read model fed by the event bus. It's small enough for the entry chunk
// (guard G2), so the bridge is wired always-on; the lit-html pill that
// consumes it stays behind ?litpill=1 + a dynamic import so lit never
// enters the entry chunk.
import {
  bridgeEventBusToStores as _bridgeEventBusToStores,
  bidContext as _bidContextStore,
  bidLabel as _bidLabelStore,
  dfmaState as _dfmaStateStore,
  setActiveStage as _setActiveStage,
  setRcd as _setRcd,
  setPublishedNextActions as _setPublishedNextActions,
  reuseRatio as _reuseRatioStore,
} from "./state/stores.js";
import { setOpenManifest } from "./open_manifest_bridge.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { parseSpacesPrefix } from "./lib/spaces_prefix.js";
import {
  openDrawerWithSpineStage as _openDrawerWithSpineStage,
  spineStageForDrawerTarget as _spineStageForDrawerTarget,
  isSpineShellActive as _isSpineShellActive,
} from "./spine_drawer_nav.js";
import { createDfmaKernel } from "./dfma_coordination_kernel.js";
import { exposeKernelForDev } from "./dfma_kernel_expose.js";
import { mountDfmaBadges } from "./dfma_badges.js";
// S11-6 retirement: the runtime_telemetry strip and dfma_health_tray
// were unmounted from the shell and their modules + specs have now
// been deleted outright. Tier/staleness surfaces on the DFMA badges;
// deeper health numbers live in the Governance panel's Metrics lane.
import { mountWorkflowEfficiency } from "./workflow_efficiency.js";

// Dev/MCP hook: expose the event bus on window so the Playwright MCP and
// browser devtools can drive cross-box wiring scenarios (publish/subscribe
// to bid:context_changed, params:saved, etc.). Safe to leave on in prod —
// the bus has no privileged ops, just synchronous pub/sub.
if (typeof window !== "undefined") {
  window.eventBus = eventBus;
}
import {
  getGatewayConfig,
  getOrchestratorRunIdForPrefix,
  getSpacesPublicBase,
  onSettingsChange,
  resolveGatewayAuth,
  setOrchestratorRunIdForPrefix,
} from "./gateway_settings.js";
import { assertAllowedAssetUrl, parseHostList } from "./url_allowlist.js";
import {
  getActiveAccount,
  isAuthEnabled,
  loginWithMicrosoft,
} from "./auth.js";
import { startViewerColdBoot } from "./viewer_cold_boot.js";
import { mountAuthIndicator } from "./auth_indicator.js";
import { bootstrapOnboarding } from "./onboarding_bootstrap.js";
import {
  mountEmailSignInModal,
  softSignInDomain,
  readSoftIdentity,
} from "./email_signin.js";
import { fromSoftIdentity, fromEntraAccount } from "./workspace/integration_session.js";
import { openWorkspaceSession } from "./workspace_session_hold.js";
import {
  loadCatalogue,

  getCachedCatalogue,
  clearCatalogueCache,
} from "./workspace/catalogue_source.js";
import { fetchArtifactText, clearArtifactCache } from "./workspace/artifact_source.js";
import { parseDelimited } from "./lib/csv.js";
import { showBootError } from "./boot_error.js";

// DOM handles for chrome that survives the toolbar-to-shell migration.
// All toggle_* button refs and ingest-home button refs are gone — the
// drawer (see ./drawer.js) creates those buttons at runtime with the
// same IDs so any code that needs to find them (e.g. RBAC hide/show)
// can `document.getElementById('toggle_withdraw')` at call time.
// S11-6 retirement: the legacy `#status` and `#pick` text bins were
// off-screen relics from the pre-shell layout. Per the UI surface
// inventory §3 they are now retired. We keep `setStatus`/`setPick` as
// console-only sinks so the (many) call sites continue to compile
// and still produce a trace in DevTools without painting any DOM.
// A future refactor sprint inlines these into structured telemetry
// emit(); for now this is the safe, low-risk first step.
if (S.statusEl) S.statusEl.style.display = "none";
if (S.pickEl) S.pickEl.style.display = "none";

// Shell + drawer instances populated by main() so panel-RBAC helpers
// and orchestrator callbacks can find them. Both are null until main()
// runs.

// Integration workspace session (Workspace journey). An identity-bound handle
// (subject UPN + a derived, stable workspace id) opened from the soft MDCC
// sign-in once per page-session; the connect/picker, file provenance, and the
// functionality scorecard all key off it. Module-scoped so the boot path and
// any later trigger share one source of truth.
// Workspace session hold lives in workspace_session_hold.js so logout
// drops the UPN without growing this god-file.
// Lazily-created WorkspaceFileProvider (mock SharePoint this sprint). Kept off
// the entry chunk: imported only when the operator opens the picker.

// First-run coach (guided run): a visible-by-default, non-blocking interactive
// walkthrough. The low-key landing nudge remembers its dismissal so it never
// nags a returning operator.
// Singleton state for the guided run. Module-scoped (not inside main()) so the
// welcome-card / nudge click handlers — wired up before main()'s async init
// finishes — can never read these through a temporal dead zone.
/** STEP->glTF preview controller (AE-F2). Built once the scene + manifest land. */

// S12 c8 — the retired #status/#pick DOM is no longer painted, but routine
// load/pick lines should not vanish into console.debug either (a silent hole
// vs the RDFMAOT "OS shell" thesis). Forward DISTINCT lines to the
// notification center at info level; throttle identical repeats so the log
// stays quiet (the panel's level chips + S11-8 suppression do the rest).








async function verifyManifestSignature() {
  const sig = S.manifestData?.manifest_signature;
  if (!sig || !S.manifestPubkeyUrl || !window.crypto?.subtle) return;
  try {
    const pubResp = await fetchWithDeadline(hooks.validateHttpUrl(S.manifestPubkeyUrl), {
      mode: "cors",
      cache: "no-store",
    });
    if (!pubResp.ok) throw new Error(`pubkey HTTP ${pubResp.status}`);
    const key = await window.crypto.subtle.importKey(
      "spki",
      hooks._pemToSpkiBytes(await pubResp.text()),
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    const ok = await window.crypto.subtle.verify(
      { name: "Ed25519" },
      key,
      hooks._b64ToBytes(sig.signature),
      new TextEncoder().encode(hooks._canonicalManifestPayload(S.manifestData)),
    );
    hooks._mountSignatureBadge(ok ? "ok" : "bad", sig.signer_key_id || "");
  } catch {
    hooks._mountSignatureBadge("bad", "");
  }
}

// S10-1 — guest mode. When the URL signals demo (?demo=1 or
// ?manifest=demo) we resolve a curated public manifest URL so the
// viewer renders something useful for first-time visitors without
// requiring sign-in. The `_guestMode` flag is also passed to the
// drawer so mutation UI (proposal accept/reject, upload, etc.)
// stays hidden until the user signs in.

/** @type {object | null} */
/** @type {object | null} */
/** @type {string} */
/**
 * AE-D8: state for the EA → Run Governance SSE subscription.
 *
 * `controller` is the AbortController for the in-flight fetch — so we
 * can cancel cleanly when the active run changes); `cacheKey` mirrors
 * `liveOrchestratorRunCacheKey` so we know when to (re)open the
 * stream; `active` is set while a stream is being read so callers can
 * short-circuit the long-poll fast-path without racing with a stream
 * already pushing snapshots.
 */

/** @type {ReturnType<typeof createDfmaKernel> | null} */
/** @type {number | null} */
/** @type {Array<object>} */
/** @type {string} */
/** @type {{refresh?: () => void} | null} */
/** @type {{open?: () => void} | null} */
/** @type {{refreshOrchestratorIfOpen?: () => void} | null} */
/** @type {{refresh?: () => void} | null} */
/** @type {object | null} */
/** @type {string} */
/** @type {object | null} */
/** @type {{subject: string, subject_hash?: string, email: string, roles_global: string[], project_access: Array<{slug: string, roles: string[]}>, acl_configured: boolean, auth_mode: string} | null} */
// Whether a usable gateway auth (manual token or Entra SSO) is currently
// resolvable. Refreshed wherever auth is resolved (principal fetch + each
// poll cycle). The DFMA tier badge reads this so a genuinely connected
// operator stops seeing the permanent "Tier-1 (mocked)" label, which used to
// hinge on `window.__LUXON_GATEWAY_CONFIGURED` — a global nothing ever set.
/** @type {{open?: () => void, refresh?: () => void, addToTray?: (req: object) => Promise<any>} | null} */




/**
 * Check whether the current bearer has at least the given role for the
 * active project. When ACL is not configured (back-compat mode) or the
 * principal has not loaded yet, return true so existing flows still
 * work for the shared-bearer deployment.
 */

async function _fetchPrincipal() {
  const auth = await resolveGatewayAuth();
  S._gatewayConfigured = !!auth.configured;
  if (!auth.configured) {
    S.viewerPrincipal = null;
    return null;
  }
  const url = auth.gatewayUrl.replace(/\/+$/, "") + "/v1/me";
  try {
    const r = await fetchWithDeadline(url, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!r.ok) {
      S.viewerPrincipal = null;
      return null;
    }
    const body = await r.json();
    S.viewerPrincipal = body && typeof body === "object" ? body : null;
    try {
      const { syncRoleFromPrincipal } = await import("./role_detection.js");
      syncRoleFromPrincipal(S.viewerPrincipal);
    } catch {
      /* coaching sync is best-effort */
    }
    return S.viewerPrincipal;
  } catch {
    return S.viewerPrincipal;
  }
}

/**
 * Resolve which shell to mount for the DFMA decide-loop spine's gradual
 * rollout: explicit `?shell=` wins (and is persisted so the choice sticks),
 * else a previously stored preference, else the cohort-bucketed rollout
 * percentage (see shell_pref.js — the single knob to ramp the promotion).
 *
 * Cached for the page lifetime so the drawer provider (EA tab collapse) and
 * the mount branch always agree, and a stable per-browser cohort id keeps the
 * rollout deterministic across reloads. Defensive: any storage failure
 * degrades to the classic shell.
 * @returns {{ shell: "spine"|"classic", source: string }}
 */

/**
 * Whether the spine shell should mount. Used both to collapse EA's tabs
 * (drawer provider) and to mount the spine chrome.
 * @returns {boolean}
 */

/**
 * Persist the classic shell and reload without the `?shell=` param so a spine
 * user can leave the new layout (the reversible escape hatch the gradual
 * rollout relies on). Best-effort; navigation is the source of truth.
 */


async function _orchestratorExecuteLanes(laneIds) {
  const prefix = String(S.manifestData?.viewer?.spacesKeyPrefix || "").replace(/\/+$/, "");
  const runId = getOrchestratorRunIdForPrefix(prefix);
  if (!runId) throw new Error("No active run; pick one from the Recent runs tray first.");
  const auth = await resolveGatewayAuth();
  if (!auth.configured) throw new Error("Gateway not configured.");
  const url =
    auth.gatewayUrl.replace(/\/+$/, "") +
    "/v1/orchestrator/runs/" +
    encodeURIComponent(runId) +
    "/execute?prefix=" +
    encodeURIComponent(prefix);
  const r = await fetchWithDeadline(url, {
    method: "POST",
    mode: "cors",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: auth.authorization,
    },
    body: JSON.stringify({ lanes: Array.isArray(laneIds) ? laneIds : [] }),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`execute HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  const body = await r.json().catch(() => ({}));
  await Promise.all([_fetchLiveOrchestratorRun(), _fetchOrchestratorProfileMap()]);
  return body;
}


/** Open preview / download sign — TTL-cached; batch prefetch from Files/receipts. */

/** @type {string} */
/** @type {Array<{sceneId: string, sceneLabel: string, xktUrl: string}>} */
/** @type {{sceneId: string, sceneLabel: string, xktUrl: string} | null} */
/** @type {"manifest" | "alpha"} */

/** Latest picked entity, kept fresh by setupSectionAndPick. Read by the LLM panel. */

/** @type {{ gidToEntity: Map<string, string>, entityToGid: Map<string, string> } | null} */
/** @type {Array<Record<string, string>>} */
/** @type {Array<Record<string, string>>} */












// Build the per-request allowlist for attacker-controllable URL params
// (?manifest=, ?xkt=). Same-origin, the configured Spaces public base, the
// configured gateway, and any VITE_ALLOWED_ASSET_HOSTS are always trusted on
// top of the static suffix list (digitaloceanspaces.com / mdcc.online).

async function probeDownloadable(url) {
  try {
    const r = await fetchWithDeadline(url, { method: "HEAD", mode: "cors", cache: "no-store" });
    if (r.status === 403 || r.status === 401) {
      return `HTTP ${r.status}: forbidden (signed URL or bucket ACL?)`;
    }
    if (!r.ok && r.status !== 405) {
      return `HTTP ${r.status} for HEAD ${url}`;
    }
    return "";
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (
      msg.includes("Failed to fetch") ||
      msg.includes("NetworkError") ||
      msg.includes("CORS")
    ) {
      return "HEAD blocked (CORS or network): configure Spaces CORS for this origin or use a proxy.";
    }
    return "";
  }
}

/**
 * Read the list of available scenes from the manifest. PRD §5.2 + §9.1:
 * the v1.2+ manifest carries an explicit `viewer.scenes[]` array; older
 * manifests only have `viewer.primaryXktUrls[]`, which we shim into a
 * scenes-shaped list so the rest of the viewer never has to branch.
 *
 * @returns {Array<{sceneId: string, sceneLabel: string, xktUrl: string, ifcUrl?: string}>}
 */




async function resolveXktAndManifest() {
  if (S.rawManifest) {
    hooks.setStatus(`Fetching manifest… ${S.rawManifest.slice(0, 72)}…`);
    // ?manifest= / ?demo_manifest= are attacker-controllable, so gate them
    // against the host allowlist before fetching. URLs *inside* the manifest
    // (scenes[].xktUrl) are resolved from a now-trusted source.
    const u = assertAllowedAssetUrl(hooks.validateHttpUrl(S.rawManifest), hooks.assetHostOpts());
    const r = await fetchWithDeadline(u, { mode: "cors", cache: "no-store" });
    if (!r.ok) {
      throw new Error(`manifest HTTP ${r.status}`);
    }
    S.manifestData = await r.json();
    // Re-running the SAME bid keeps the catalogue URL but changes its content,
    // so invalidate the shared parts-bank/Components cache on every manifest
    // (re)load. Consumers detect the refresh via row-array identity, so the
    // Components panel re-renders too — the runtime-iteration flow never serves
    // last run's parts.
    clearCatalogueCache();
    try {
      setOpenManifest(S.manifestData);
    } catch {
      /* STEP Library bridge is best-effort */
    }
    // Same boundary for the shared artifact text cache (BOQ / scope / readiness
    // / proposals): bid-scoped URLs are reused across runs, so a manifest
    // (re)load must drop last run's bytes.
    clearArtifactCache();
    void verifyManifestSignature();
    const scenes = hooks.readScenesFromManifest(S.manifestData);
    if (scenes.length) {
      return hooks.validateHttpUrl(openingSceneUrl(scenes, window.location.search));
    }
    const arts = S.manifestData?.xeokit?.artifacts;
    if (Array.isArray(arts)) {
      const first = arts.find((a) => a && a.primaryAssetUrl);
      if (first) {
        return hooks.validateHttpUrl(String(first.primaryAssetUrl));
      }
    }
    return null; // soft-open: hydrate Data/BOQ without 3D (UAT July 27)
  }
  if (!S.rawXkt) {
    // No model URL provided. Keep the toolbar status terse - the procedural
    // landing object (mountLandingObject in main()) carries its own caption.
    hooks.setStatus("No snapshot open. Click Versions to open a published bid, or Add Files to upload a new one.");
    hooks.setPick("");
    return null;
  }
  // ?xkt= is attacker-controllable too — gate it against the host allowlist.
  return assertAllowedAssetUrl(hooks.validateHttpUrl(S.rawXkt), hooks.assetHostOpts());
}




// `#side_panel` (BOQ / scope tables) is now reached through the
// drawer entry registered in `drawer.js`. The drawer creates a
// `#toggle_data` button at runtime that toggles the panel's
// `.visible` class — same behaviour as the pre-shell toolbar button.

/** Simple CSV (no escaped commas); ok for typical BOQ exports. */

/** @param {HTMLTableElement | null} tableEl @param {HTMLElement | null} hintEl */
async function loadCsvTablePreview(href, tableEl, hintEl, label, maxCols, maxRows) {
  if (!href || !tableEl || !hintEl) {
    return { headers: [], rows: [] };
  }
  try {
    hintEl.textContent = `${label} source: ${href.slice(0, 120)}${href.length > 120 ? "…" : ""}`;
    const r = await fetchWithDeadline(href, { mode: "cors", cache: "no-store" });
    if (!r.ok) {
      hintEl.textContent = `${label}: ${friendlyErrorLine(`HTTP ${r.status}`, { short: true })}`;
      return { headers: [], rows: [] };
    }
    const text = await r.text();
    const { headers, rows } = hooks.parseCsvPreview(text, maxRows);
    tableEl.innerHTML = "";
    const thead = document.createElement("thead");
    const thr = document.createElement("tr");
    for (const h of headers.slice(0, maxCols)) {
      const th = document.createElement("th");
      th.textContent = h;
      thr.appendChild(th);
    }
    thead.appendChild(thr);
    tableEl.appendChild(thead);
    const tbody = document.createElement("tbody");
    for (const row of rows) {
      const tr = document.createElement("tr");
      for (const h of headers.slice(0, maxCols)) {
        const td = document.createElement("td");
        const v = row[h] ?? "";
        td.textContent = v.length > 80 ? `${v.slice(0, 80)}…` : v;
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    tableEl.appendChild(tbody);
    return { headers, rows };
  } catch (e) {
    hintEl.textContent = `${label}: ${friendlyErrorLine(e, { short: true })}`;
    return { headers: [], rows: [] };
  }
}

/**
 * Wire row clicks on a CSV table to xeokit highlight. Reads ``viewer.scene``
 * each click so the highlight resolves against the *currently active*
 * sceneModel -- callers can pass null/undefined for the sceneModel arg.
 *
 * @param {import("@xeokit/xeokit-sdk").Viewer} viewer
 * @param {unknown} _sceneModel kept for backward compat with v1 callers
 * @param {HTMLTableElement | null} tableEl
 */

// BOQ provenance state (PRD §10.4 D-7). The BOQ summary is also fed into
// the LLM context envelope so chat can answer Q5 ("BOQ with no IFC match")
// and Q2 ("BOQ -> superseded drawing") without re-parsing the CSV.




async function _fetchDocControlIndex() {
  if (S._boqState.docIndex) return S._boqState.docIndex;
  const auth = await resolveGatewayAuth();
  const prefix = String(S.manifestData?.viewer?.spacesKeyPrefix || "").replace(/\/+$/, "");
  if (!auth.configured || !prefix) return null;
  const url =
    auth.gatewayUrl.replace(/\/+$/, "") +
    "/v1/document-control?prefix=" +
    encodeURIComponent(prefix);
  try {
    const r = await fetchWithDeadline(url, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!r.ok) return null;
    const data = await r.json();
    const idx = new Map();
    for (const row of data.rows || []) {
      const id = String(row.doc_id || "").trim();
      if (!id) continue;
      idx.set(id, {
        revision: String(row.revision_label || "").trim(),
        status: String(row.supersede_status || "").trim().toLowerCase(),
      });
    }
    S._boqState.docIndex = idx;
    return idx;
  } catch {
    return null;
  }
}

async function _fetchLiveOrchestratorRun() {
  const prefix = String(S.manifestData?.viewer?.spacesKeyPrefix || "").replace(/\/+$/, "");
  const runId = getOrchestratorRunIdForPrefix(prefix);
  if (!runId) {
    S.liveOrchestratorRun = null;
    S.liveOrchestratorRunCacheKey = "";
    return null;
  }
  const cacheKey = `${prefix}\n${runId}`;
  if (S.liveOrchestratorRunCacheKey !== cacheKey) {
    S.liveOrchestratorRun = null;
    S.liveOrchestratorRunCacheKey = cacheKey;
  }
  const auth = await resolveGatewayAuth();
  if (!auth.configured) return S.liveOrchestratorRun;
  const url =
    auth.gatewayUrl.replace(/\/+$/, "") +
    "/v1/orchestrator/runs/" +
    encodeURIComponent(runId) +
    "?prefix=" +
    encodeURIComponent(prefix);
  try {
    const r = await fetchWithDeadline(url, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (r.status === 404) {
      S.liveOrchestratorRun = null;
      S.liveOrchestratorRunCacheKey = "";
      setOrchestratorRunIdForPrefix(prefix, "");
      return null;
    }
    if (!r.ok) return S.liveOrchestratorRun;
    const body = await r.json();
    if (S.liveOrchestratorRunCacheKey !== cacheKey) {
      return S.liveOrchestratorRun;
    }
    S.liveOrchestratorRun = body;
    return S.liveOrchestratorRun;
  } catch {
    return S.liveOrchestratorRun;
  }
}

/**
 * AE-D8: best-effort SSE subscription for the active orchestrator run.
 *
 * Browser ``EventSource`` does not support custom headers, so we use
 * fetch streaming + a manual SSE-frame parser. That keeps the existing
 * bearer header path unchanged. Behaviour:
 *
 * * No-op if no auth, no active run, or a stream is already open for
 *   this (prefix, runId) pair.
 * * On non-200 / non-SSE response, silently fall back — the existing
 *   15s long-poll cycle keeps the panel fresh.
 * * On each ``data: {...}`` JSON frame containing a ``run`` body, swap
 *   ``liveOrchestratorRun`` and trigger an EA-panel refresh so the
 *   user sees the new lane state within sub-second latency instead of
 *   the long-poll's 15s.
 * * On ``event: close``, reset state so the next poll cycle can re-open
 *   the stream (e.g. when a new run becomes active).
 */
async function _ensureOrchestratorSseSubscription() {
  const prefix = String(S.manifestData?.viewer?.spacesKeyPrefix || "").replace(/\/+$/, "");
  const runId = getOrchestratorRunIdForPrefix(prefix);
  if (!runId) {
    if (S._orchestratorSse.controller) {
      try { S._orchestratorSse.controller.abort(); } catch { /* ignore */ }
    }
    S._orchestratorSse.controller = null;
    S._orchestratorSse.cacheKey = "";
    S._orchestratorSse.active = false;
    return;
  }
  const cacheKey = `${prefix}\n${runId}`;
  if (S._orchestratorSse.cacheKey === cacheKey && S._orchestratorSse.active) {
    return;
  }
  if (S._orchestratorSse.controller) {
    try { S._orchestratorSse.controller.abort(); } catch { /* ignore */ }
    S._orchestratorSse.controller = null;
  }
  const auth = await resolveGatewayAuth();
  if (!auth.configured) return;
  const url =
    auth.gatewayUrl.replace(/\/+$/, "") +
    "/v1/orchestrator/runs/" +
    encodeURIComponent(runId) +
    "/events?prefix=" +
    encodeURIComponent(prefix);
  const controller = new AbortController();
  S._orchestratorSse.controller = controller;
  S._orchestratorSse.cacheKey = cacheKey;
  S._orchestratorSse.active = true;
  try {
    const r = await fetchWithDeadline(url, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization, Accept: "text/event-stream" },
      signal: controller.signal,
    });
    if (!r.ok || !r.body) {
      S._orchestratorSse.active = false;
      return;
    }
    const contentType = String(r.headers.get("content-type") || "").toLowerCase();
    if (!contentType.startsWith("text/event-stream")) {
      S._orchestratorSse.active = false;
      return;
    }
    const reader = r.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf("\n\n")) !== -1) {
        const frame = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        hooks._consumeSseFrame(frame, cacheKey);
      }
    }
  } catch {
    /* fall-through — fetch aborted or network blip */
  } finally {
    S._orchestratorSse.active = false;
    if (S._orchestratorSse.controller === controller) {
      S._orchestratorSse.controller = null;
    }
  }
}

/**
 * S8-A4: Parse one SSE frame and dispatch to the right handler.
 *
 * Delegates to the pure ``sse_dispatcher`` module so the parse logic
 * + handler fan-out can be unit-tested without the rest of main.js.
 * Behaviour for ``orchestrator_run`` and ``close`` is preserved
 * byte-for-byte from the AE-D8 implementation; new event kinds are
 * opt-in stubs that refresh the EA panel + surface a notification
 * toast. Gateway-side emission of these new kinds is a separate
 * sprint (S9 / parametric proposer).
 */
/**
 * Build the notification meta for an SSE-sourced toast so the S11-8
 * suppression policy can recognise it. The policy requires
 * `meta.source === "sse"` and a `meta.kind` in its suppressible set, and
 * suppresses self-echoes by matching `actor_subject_hash` (carried on the
 * event) against `principal_subject_hash` (the current viewer). Previously
 * the handlers set `source: "sse.<kind>"` with no `kind` and no principal
 * hash, so an operator's own decision/parameter change toasted twice.
 */


async function _fetchOrchestratorProfileMap() {
  const auth = await resolveGatewayAuth();
  S._gatewayConfigured = !!auth.configured;
  if (!auth.configured) return S.liveOrchestratorProfileMap;
  const url = auth.gatewayUrl.replace(/\/+$/, "") + "/v1/orchestrator/profile-map";
  try {
    const r = await fetchWithDeadline(url, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!r.ok) return S.liveOrchestratorProfileMap;
    const body = await r.json();
    S.liveOrchestratorProfileMap = body && typeof body === "object" ? body : S.liveOrchestratorProfileMap;
    return S.liveOrchestratorProfileMap;
  } catch {
    return S.liveOrchestratorProfileMap;
  }
}

/**
 * Runtime telemetry tracked by the orchestrator polling cycle.
 *
 * The DFMA Coordination Kernel and the DFMA badge Tier/staleness chips
 * both consume these values. We track them on the
 * polling cycle itself (not inside `_refreshDfmaKernel`) so the kernel can
 * report "last poll succeeded N seconds ago" reliably even when a refresh
 * happens for non-poll reasons (manifest load, manual refresh, etc.).
 *
 * Semantics:
 *   - lastPollAttemptAt   — every time the orchestrator polling cycle ran
 *   - lastSuccessfulPollAt — only on a cycle that completed without throwing
 *   - pollLatencyMs       — wall clock duration of the most recent poll cycle
 *   - lastPollOk          — outcome of the most recent cycle
 *   - stale + staleReason — derived flags surfaced to the chrome chips
 */



/**
 * One pass of the orchestrator polling cycle. Wrapped so we can track real
 * telemetry (latency, last successful poll, ok flag) for Production Readiness.
 *
 * The four fetches are resilient — each one already returns the previous
 * cached value on failure rather than throwing. We still wrap in try/catch
 * so any unexpected throw flips `lastPollOk` to false and surfaces a stale
 * reason instead of silently corrupting telemetry.
 */


/** Keep Boxes A–G in sync when manifest / scene context changes. */

/**
 * Resolve the current runtime tier without relying on a global side-effect.
 * `window.__LUXON_TIER_2_ACTIVE` is the explicit override used by tests and
 * staging shims; otherwise we treat the gateway flag as still-Tier-1
 * (real Tier-2 requires both signals).
 */

/** Refresh the DFMA Coordination Kernel (the 10× single source of truth). */

async function _fetchOrchestratorRunTray() {
  const { project, bid } = hooks._prefixProjectBid();
  const wsId = String(S.manifestData?.viewer?.workspaceSession?.projectSessionId || "").trim();
  if (!project && !wsId) {
    S.orchestratorRunTray = [];
    S.orchestratorRunTrayScopeKey = "";
    return [];
  }
  const scopeKey = `${project}\n${bid}\n${wsId}`;
  if (S.orchestratorRunTrayScopeKey !== scopeKey) {
    S.orchestratorRunTray = [];
    S.orchestratorRunTrayScopeKey = scopeKey;
  }
  const auth = await resolveGatewayAuth();
  if (!auth.configured) return S.orchestratorRunTray;
  const q = new URLSearchParams();
  if (project) q.set("project", project);
  if (bid) q.set("bid", bid);
  if (wsId) q.set("session", wsId);
  const url = auth.gatewayUrl.replace(/\/+$/, "") + "/v1/orchestrator/runs?" + q.toString();
  try {
    const r = await fetchWithDeadline(url, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!r.ok) return S.orchestratorRunTray;
    const body = await r.json();
    if (S.orchestratorRunTrayScopeKey !== scopeKey) {
      return S.orchestratorRunTray;
    }
    const runs = Array.isArray(body?.runs) ? body.runs : [];
    S.orchestratorRunTray = runs.slice(0, 8);
    return S.orchestratorRunTray;
  } catch {
    return S.orchestratorRunTray;
  }
}



async function _fetchWorkspaceSession() {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) return S.liveWorkspaceSession;
  const sid = hooks._resolveWorkspaceSessionId();
  const { project, bid } = hooks._prefixProjectBid();
  const cacheKey = `${sid}\n${project}\n${bid}`;
  if (S.liveWorkspaceSessionCacheKey !== cacheKey) {
    S.liveWorkspaceSession = null;
    S.liveWorkspaceSessionCacheKey = cacheKey;
  }
  try {
    if (sid) {
      const byId = await fetchWithDeadline(
        auth.gatewayUrl.replace(/\/+$/, "") + "/v1/workspace-sessions/" + encodeURIComponent(sid),
        {
          mode: "cors",
          cache: "no-store",
          headers: { Authorization: auth.authorization },
        },
      );
      if (byId.ok) {
        const row = await byId.json();
        if (S.liveWorkspaceSessionCacheKey === cacheKey) {
          S.liveWorkspaceSession = row && typeof row === "object" ? row : null;
        }
        return S.liveWorkspaceSession;
      }
      if (byId.status !== 404) return S.liveWorkspaceSession;
    }
    if (!project) return S.liveWorkspaceSession;
    const q = new URLSearchParams();
    q.set("project", project);
    if (bid) q.set("bid", bid);
    const listResp = await fetchWithDeadline(
      auth.gatewayUrl.replace(/\/+$/, "") + "/v1/workspace-sessions?" + q.toString(),
      {
        mode: "cors",
        cache: "no-store",
        headers: { Authorization: auth.authorization },
      },
    );
    if (!listResp.ok) return S.liveWorkspaceSession;
    const body = await listResp.json();
    const sessions = Array.isArray(body?.sessions) ? body.sessions : [];
    if (S.liveWorkspaceSessionCacheKey === cacheKey) {
      S.liveWorkspaceSession = sessions.length ? sessions[0] : null;
    }
    return S.liveWorkspaceSession;
  } catch {
    return S.liveWorkspaceSession;
  }
}


/**
 * Fetch boq_costing_hints.csv (PRD §21.5 C-3 / C-4 / C-5) and build a
 * Map<boq_line_id, hint>. Returns null when the manifest doesn't
 * advertise the file or the fetch fails -- the viewer renders the
 * BOQ table unchanged in that case (graceful degradation).
 *
 * The summary is stashed in _boqState.costingSummary so the LLM
 * envelope (buildLuxonContextEnvelope in llm_panel.js) can quote it.
 */
async function _fetchCostingHintsIndex(boqRows) {
  const u = scopedArtifactUrl(S.manifestData?.viewer?.outputArtifacts?.boqCostingHintsCsv, S.manifestData);
  if (!u) return null;
  // Cache key MUST be the resolved URL, not just "loaded yes/no". If the
  // user switches to a different version via the Versions panel and the
  // viewer ever stops doing a hard reload, this prevents stale hints
  // from leaking across publishes.
  const cacheKey = u;
  if (S._boqState.costingIndex && S._boqState.costingIndexKey === cacheKey) {
    return S._boqState.costingIndex;
  }
  // Race-condition guard: fold concurrent callers onto one promise.
  if (S._boqState.costingIndexPromise && S._boqState.costingIndexKey === cacheKey) {
    return S._boqState.costingIndexPromise;
  }
  S._boqState.costingIndexKey = cacheKey;
  S._boqState.costingIndexPromise = (async () => {
    let href;
    try {
      href = hooks.validateHttpUrl(u);
    } catch {
      return null;
    }
    let parsed;
    try {
      const r = await fetchWithDeadline(href, { mode: "cors", cache: "no-store" });
      if (!r.ok) {
        // 404 is the "feature flag off" path; bail without surfacing a UI error.
        return null;
      }
      const text = await r.text();
      // Cap at 10k rows so a misconfigured publish can't OOM the browser
      // tab. Real MDCC bids are well below this (~hundreds of lines).
      parsed = hooks.parseCsvPreview(text, 10000);
    } catch {
      return null;
    }
    const idx = new Map();
    for (const row of parsed.rows || []) {
      const id = String(row.boq_line_id || "").trim();
      if (!id) continue;
      idx.set(id, {
        method: String(row.match_method || "none").trim().toLowerCase(),
        confidence: String(row.match_confidence || "0").trim(),
        suggestedRatePhp: String(row.suggested_rate_php || "").trim(),
        rateMedianPhp: String(row.rate_median_php || "").trim(),
        rateMinPhp: String(row.rate_min_php || "").trim(),
        rateMaxPhp: String(row.rate_max_php || "").trim(),
        sampleCount: String(row.sample_count || "0").trim(),
        lastSeenYear: String(row.last_seen_year || "").trim(),
        sampleProjects: String(row.sample_projects || "").trim(),
        materialSlug: String(row.material_slug || "").trim(),
        notes: String(row.match_notes || "").trim(),
      });
    }
    S._boqState.costingIndex = idx;
    hooks._computeCostingSummary(parsed.rows || [], boqRows.length);
    return idx;
  })();
  try {
    return await S._boqState.costingIndexPromise;
  } finally {
    S._boqState.costingIndexPromise = null;
  }
}




/**
 * Render BOQ preview + provenance badges in one pass.
 *
 * PRD §10.4 acceptance:
 *   [S-1] columns plus controlling_drawing_doc_id + revision_at_publish
 *   [S-3] superseded controlling drawing -> yellow badge
 *   [S-4] no IFC match -> grey badge
 *
 * Boq summary is stashed in _boqState for getLLMContext (the chat panel's
 * envelope builder reads it, see PRD §11.2 Q5 + Q2).
 */

/** @type {{ current: import("./scope_table_filters.js").ScopeTableFilter }} */




/**
 * One-time setup: wires the canvas click-to-pick listener — it selects the
 * clicked entity, highlights matching BOQ/scope rows, and drives the STEP
 * preview. Safe to call multiple times; only the first call has effect.
 */


/**
 * Snapshot of the current run/manifest used by the LLM panel as prompt context.
 * Returns plain strings; never tokens. Invoked on every chat send.
 *
 * Fields added in v1.2 (PRD §9.3 luxon_context envelope inputs):
 *   publishedAtUtc          ISO timestamp the LLM cites in its footer
 *   scenes                  [{ sceneId, sceneLabel }, ...]
 *   commercialPackages      [{ packageId, label, sceneIds[] }, ...]
 *   spacesKeyPrefixForApi   normalised prefix (no trailing slash) the
 *                           gateway expects on /v1/document-control etc.
 */



/**
 * Mount the multi-scene picker. Hidden when scenes.length <= 1 (PRD D-5).
 * Selecting a scene calls `onSelect(scene)` which is wired in main() to
 * unload + reload xeokit.
 *
 * @param {Array<{sceneId:string,sceneLabel:string,xktUrl:string}>} scenes
 * @param {string} activeSceneId
 * @param {(scene: object) => void} onSelect
 */
function mountScenePicker(scenes, activeSceneId, onSelect) {
  const existing = document.getElementById("scene_picker");
  if (existing) existing.remove();
  if (!scenes || scenes.length <= 1) return;

  let currentActiveSceneId = activeSceneId;
  const root = document.createElement("div");
  root.id = "scene_picker";
  root.setAttribute("role", "tablist");
  root.setAttribute("aria-label", "3D scenes — select one to load");
  const sortWrap = document.createElement("label");
  sortWrap.className = "scene-sort-label";
  sortWrap.textContent = "Scene order";
  const sortSelect = document.createElement("select");
  sortSelect.className = "scene-sort-select";
  sortSelect.setAttribute("aria-label", "Scene order");
  for (const [val, txt] of [
    ["manifest", "Publish order"],
    ["alpha", "A-Z by label"],
  ]) {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = txt;
    sortSelect.appendChild(opt);
  }
  sortSelect.value = S._sceneSortMode;
  sortWrap.appendChild(sortSelect);
  root.appendChild(sortWrap);
  const sortHint = document.createElement("span");
  sortHint.className = "scene-sort-hint";
  root.appendChild(sortHint);
  const tabsHost = document.createElement("div");
  tabsHost.className = "scene-tabs";
  root.appendChild(tabsHost);

  const renderTabs = () => {
    tabsHost.innerHTML = "";
    const sorted = hooks.sortScenesForPicker(scenes, S._sceneSortMode);
    sortHint.textContent =
      S._sceneSortMode === "alpha"
        ? "Sorted by scene label A-Z"
        : "Sorted by publish order";
    sorted.forEach((scene, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "scene-tab";
      btn.dataset.sceneId = scene.sceneId;
      btn.setAttribute("role", "tab");
      btn.setAttribute(
        "aria-selected",
        scene.sceneId === currentActiveSceneId ? "true" : "false",
      );
      btn.textContent = scene.sceneLabel || scene.sceneId;
      const badgeText = formatSceneSizeBadge(scene);
      if (badgeText) {
        const badge = document.createElement("span");
        badge.className = "scene-tab-size";
        badge.textContent = badgeText;
        btn.appendChild(badge);
      }
      btn.title =
        `Scene ${scene.sceneId} · ${idx + 1}/${sorted.length}` +
        (badgeText ? ` · ${badgeText}` : "") +
        `\n${scene.xktUrl}`;
      btn.addEventListener("click", () => {
        currentActiveSceneId = scene.sceneId;
        onSelect(scene);
      });
      tabsHost.appendChild(btn);
    });
  };
  sortSelect.addEventListener("change", () => {
    S._sceneSortMode = sortSelect.value === "alpha" ? "alpha" : "manifest";
    renderTabs();
    hooks.setActiveScene(currentActiveSceneId);
    hooks._updateSceneContextBar(S._activeScene, S._sceneList);
  });
  renderTabs();
  document.body.appendChild(root);
}


/**
 * Resolve a drawer toggle button id to its legacy panel element.
 * Most panels follow `toggle_foo` → `#foo_panel`; a few ids differ.
 */

/** Hide every open legacy flyout panel (drawer menu must stay clickable). */
import {
  dismissVisibleLegacyPanels,
  listLegacyPanelElements,
} from "./legacy_panels.js";
export { dismissVisibleLegacyPanels };

/**
 * Tab-style behaviour for the drawer-mounted legacy panels: at most
 * one legacy panel is visible at a time. Query ``#luxon_legacy_panels``
 * so new panels (vendor_self_register, factories, …) are never omitted.
 */

/**
 * Build the three placeholder panels that occupy `param` / `ingest` /
 * `llm` regions until the composer lanes (C1/C2/C3) ship the real
 * boxes. Each placeholder returns the exact `{ id, title, mount }`
 * shape composers will produce, so swapping them out is a drop-in
 * replacement that requires zero changes here.
 */

/**
 * Add Files route chooser — wiring lives in ingest_routes.js so main.js
 * stays under its frozen ceiling.
 */

/**
 * Open the passwordless MDCC-email soft sign-in modal. On success the modal
 * persists the soft identity; we then reload into the real app (dropping any
 * demo params) so every panel re-reads it via the identity header. Advisory:
 * a failure here never blocks the viewer.
 */

/**
 * Register the `luxon:request-sign-in` handler exactly once. The guest banner
 * and the identity header both dispatch this event. With Entra configured we
 * hand off to MSAL (real auth); otherwise we open the soft MDCC-email sign-in.
 * Registered unconditionally (not just in demo mode) so the cold landing can
 * sign in too.
 */

/**
 * Open the per-user workspace session. Prefer the Microsoft account
 * (delegated SharePoint); else the soft MDCC email. No identity → no
 * session. Idempotent; advisory — never throws into boot.
 *
 * @returns {object|null} the active workspace session
 */

/**
 * Lazily build the workspace file provider. Founder design: per-employee
 * first — a signed-in Microsoft account browses ITS OWN OneDrive/SharePoint
 * via delegated Graph. Fallbacks (gateway proxy, then practice tenant) and
 * the `?workspace=` debug override live in `workspace_provider_select.js`;
 * every provider is imported on demand so none enters the entry chunk (G2).
 */

/**
 * Image Bank discovery: crawl the connected workspace and collect reference
 * imagery (metadata only — no pixels), so the Image Bank lists instantly and
 * resolves thumbnails lazily. Bounded breadth-first walk with a visited guard.
 * The SAME provider feeds the parts-bank reuse bridge — one workspace, two banks.
 *
 * @returns {Promise<object[]>}
 */

// Shared workspace image index: discover the bank's imagery once and index it
// by controlling drawing, so any surface can ask "is there reference imagery
// for A-101?" without its own crawl. The doc-control reuse hint uses this; it's
// the same crawl + model the Image Bank tab uses. Invalidated when the
// workspace changes so a fresh connect / pull re-discovers.

/** Reference images paired with a controlling drawing id (e.g. "A-101"). */

try {
  // The set of workspace images can change when a different workspace is
  // connected or new files are pulled — drop the memo so the next ask re-walks.
  eventBus.subscribe?.("workspace:connected", hooks._invalidateImageIndex);
  eventBus.subscribe?.("workspace:files_pulled", hooks._invalidateImageIndex);
} catch {
  /* bus is best-effort */
}

/** Resolve (and memoise) a renderable thumbnail URL for a workspace image. */

/** Honesty hooks shared by the pull lanes (JB-2 / JB-4). */

/** Open the workspace picker, keeping only image selections for the bank. */

/**
 * "Use in build": attach a referenced image to the bid through the SAME ingest
 * signal every other artefact uses, so it surfaces in Box B (All-Ingest) with
 * its source revision — the image bank and parts bank both feed one pipeline.
 */

/**
 * Open the SharePoint picker (lazy), wire connect + pull. On connect we emit
 * `workspace:connected`; on pull we fetch each selected item's content through
 * the provider and hand full descriptors (content + provenance) back to the
 * caller's `onPull` (the Bid Upload panel stages them through the real ingest
 * path). Advisory — never throws into the panel.
 *
 * @param {(items: object[]) => void} onPull
 * @param {{ getPrefix?: () => string }} [pullHooks] bid-upload context (JB-5)
 */

/**
 * Governed write-back. Implementation lives in workspace/send_back.js so
 * this god-file shrinks and a truncated Graph find cannot overwrite.
 */

// Parts-bank catalogue for the document-control reuse bridge. Real path: the
// published bid's component/reuse catalogue (the SAME parts bank the Components
// panel reads — both go through the shared `catalogue_source` cache so it is
// fetched + parsed ONCE). Mock-journey path (no snapshot): a demo catalogue so
// reuse hints are demonstrable. Same row shape either way.

// Fetch a companion CSV's text, swallowing network / non-OK into "" so the
// best-effort STEP-audit join never blocks (or fails) the catalogue load.
async function _fetchTextSafe(url) {
  try {
    const r = await fetchWithDeadline(url, { mode: "cors", cache: "no-store" });
    return r.ok ? await r.text() : "";
  } catch {
    return "";
  }
}

// Join the servable STEP URL (step_serving_audit.csv: step_artifact_rel_path →
// public_url) onto catalogue rows as `step_public_url`, so a reused part can be
// opened in one click. Pure given the audit text; mutates rows in place.


async function main() {
  // -----------------------------------------------------------------
  // Mount the docking shell + drawer. The shell owns the chrome rails
  // (header / param / ingest / llm / strip / notif / drawer); the
  // drawer wraps every legacy panel behind a single "More" button so
  // their existing mount* functions stay unchanged. Composers
  // (C1..C6) replace the 3 placeholders below by docking their real
  // boxes against `shell.dock("param"|"ingest"|"llm", ...)` — see
  // app/docs/UI_AND_ENGINE_SPRINT.md §3.
  // -----------------------------------------------------------------
  const shellRoot = document.getElementById("luxon_shell");
  if (!shellRoot) {
    hooks.setStatus("Error: #luxon_shell mount point missing from index.html");
    // Misconfigured build/deploy — make it visible instead of a blank
    // canvas so the operator knows to report it rather than retry forever.
    _hideBootLoading();
    showBootError({
      kind: "startup_failed",
      detail: "the app shell is missing from the page",
    });
    return;
  }
  S._shell = mountShell({ viewer: null, container: shellRoot });
  // Seed flat-MDCC Bring-in context so All Ingest / Parameter are not a dead
  // "Select a project and bid" line before the first Open. Opening a snapshot
  // overwrites this via bid:context_changed.
  // No keyPrefix: All Ingest fills it; empty _legacy must not republish the project root.
  seedHostCurrentBid(S._shell.host, { project: "mdcc", bid: "_legacy" });
  // S10-1: in guest mode, prepend a banner explaining the read-only
  // posture and offering a sign-in CTA. The banner dispatches a
  // `luxon:request-sign-in` custom event when clicked; auth.js (or
  // any future replacement) can listen for it. No-op when guest
  // mode is off, so the default landing is unchanged.
  if (S._guestMode) {
    try {
      _mountGuestBanner(shellRoot, {
        dpaUrl: String(import.meta.env?.VITE_DPA_URL || "").trim() || undefined,
      });
    } catch {
      /* banner mount must not block the rest of bootstrap */
    }
    // S10-2: curated tour. Arm Start / Skip — never auto-play.
    // Override via VITE_DEMO_TOUR_JSON.
    _scheduleGuestTour(shellRoot, () =>
      _runGuestTour({
        env: import.meta.env,
        parseTourScript: _parseTourScript,
        defaultTour: _DEFAULT_DEMO_TOUR,
        runTour: _runTour,
        buildHost: _buildGuestTourHost,
      }),
    );
    // The guest banner's "Sign in" button dispatches `luxon:request-sign-in`;
    // that event is handled by wireSignInRequest() below, which is registered
    // unconditionally so the cold landing (no demo) can sign in too.
  }

  hooks.wireSignInRequest();

  // Live Orchestration Timeline (10-Grok audit priority #1).
  // Subscribes to the event bus and shows recent cross-box events
  // for operator cognition and traceability.
  if (S._shell.regions.timeline) {
    mountOrchestrationTimeline({
      container: S._shell.regions.timeline,
      onNotify: S._shell.host.onNotify,
    });
  }

  // Always-visible compact Production Readiness telemetry indicator (Tier-1 (mocked) vs Tier-2 live
  // + human-readable last poll time e.g. "2m ago" + subtle "simulated data" hint when Tier-1 no gateway).
  // Mounted into the telemetry region (sibling strip to timeline at y=44, right side) so it is
  // persistently visible without any drawer or panel open.
  // S11-6 retirement: the runtime telemetry strip is retired. Tier
  // + last-poll + simulated-data hints now live as a system-health
  // dot on the notification icon (see notification_center.js) and
  // the Tier+Stale chips on the DFMA badges remain the primary
  // surface. The telemetry shell region is left in place so
  // existing layout maths still work, but nothing mounts into it.
  if (S._shell.regions.telemetry) {
    S._shell.regions.telemetry.style.display = "none";
  }

  // DFMA Coordination Kernel (10× roadmap — makes DFMA state first-class,
  // observable, and the single source of truth for timeline, badges,
  // notifications, and future agents). Created once per viewer lifetime.
  S._dfmaKernel = createDfmaKernel();
  exposeKernelForDev(S._dfmaKernel);
  S._shell.host.getDfmaCoordinationState = () => S._dfmaKernel?.getCurrent?.() || null;

  // Seed an initial (probably minimal) kernel state as soon as we have any context.
  // It will be refreshed again after the first real manifest + orchestrator data lands.
  hooks._refreshDfmaKernel();

  S._shell.host.getOrchestratorSnapshot = hooks.getOrchestratorSnapshot;
  hooks._syncHostCurrentBid();
  hooks._refreshDfmaKernel();
  // Boxes A–G placeholder docks (`shell.dock("header"|"strip"|"param"|
  // "ingest"|"llm", ...)`) are intentionally NOT installed here any
  // more — the real boxes mount themselves below via the A–G mount
  // contract (see `app/docs/audits/mount_contract.md`). Their mount
  // functions render into `shell.regions.{parameter,ingest,llm,
  // decisionStrip,identity,notifications,scene}` directly.

  // The shell exposes `host.notify` so legacy panels (and the rest of
  // main.js) can surface errors through the Notification Center once
  // C6 wires its store. Until C6 lands, the shell renders a fallback
  // toast in the `notif` region.

  // Wire the legacy panels into the drawer. Every callback the
  // pre-shell `main()` used to provide inline now lives in `providers`
  // — the drawer hands them to each legacy `mountXxxPanel` verbatim.

  // P5 T2: engine only on a scene URL. Cold landing keeps viewer null.
  let viewer = null;
  const rawManifest = S.rawManifest;
  const rawXkt = S.rawXkt;
  const rawGltf = S.rawGltf;
  if ([rawManifest, rawXkt, rawGltf].some((s) => String(s || "").trim())) {
    try {
      await _loadXeokitSdk();
      viewer = new Viewer({ canvasId: "xeokit_canvas", transparent: true });
      window.__luxon_viewer__ = viewer;
    } catch (e) {
      void import("./scene/webgl_support.js").then((m) => m.openWithoutWebgl({ manifestData: S.manifestData, bid: hooks._prefixProjectBid().bid, reason: e }));
    }
  }
  _hideBootLoading();

  // View-mode + scene-model state must also be hoisted so the early
  // "no xkt" return path can mount the runtime toolbar without putting
  // its button handlers into a TDZ for `sceneModel`. The toolbar's
  // _flyToPreset / _switchViewMode closures read these bindings; both
  // are reassigned inside loadScene() once a real model lands.
  let _activeViewMode = "architecture";
  let _activeViewModeHandle = null;
  let sceneModel = null;

  // S7-2 / S7-2b: routing overlay wiring.
  //   * `_routingCentroid` — pure resolver from IFC GlobalId to the live
  //     entity AABB centroid. Safe to call any time; returns `null`
  //     when the scene isn't loaded yet. Threaded to the EA panel so
  //     the Routing section's coverage badge renders against the live
  //     scene.
  //   * `_routingPinRenderer` — xeokit AnnotationsPlugin pin renderer.
  //     Default-OFF: only constructs annotations when the operator
  //     opens the viewer with `?routing_overlay=1`. The default bundle
  //     gets a no-op handle so there is zero behavior change for users
  //     who don't opt in. Lines are a follow-up (S7-2c).
  const _routingCentroid = _makeViewerEntityCentroidResolver(
    viewer,
    () => S._globalIdLookup,
  );
  const _routingOverlayEnabled = _routingOverlayEnabledFromUrl(window.location.href);
  const _routingPinRenderer = _routingOverlayEnabled && viewer
    ? _createXeokitPinRenderer(viewer, {
        AnnotationsPlugin,
        onError: (e) =>
          console.warn("[luxon-routing-overlay] renderer error:", e),
      })
    : { apply: () => {}, clear: () => {}, dispose: () => {} };
  async function _applyRoutingOverlayFromManifest() {
    if (!_routingOverlayEnabled) return;
    const cpUrl = String(
      S.manifestData?.viewer?.outputArtifacts?.connectionPointsCsv || "",
    ).trim();
    const routeUrl = String(
      S.manifestData?.viewer?.outputArtifacts?.mepfRoutingCsv || "",
    ).trim();
    if (!cpUrl) return;
    try {
      const [cpText, routeText] = await Promise.all([
        fetchWithDeadline(cpUrl, { mode: "cors", cache: "no-store" }).then((r) =>
          r.ok ? r.text() : "",
        ),
        routeUrl
          ? fetchWithDeadline(routeUrl, { mode: "cors", cache: "no-store" }).then((r) =>
              r.ok ? r.text() : "",
            )
          : Promise.resolve(""),
      ]);
      const cpRows = _parseRoutingCsv(cpText).rows;
      const routeRows = _parseRoutingCsv(routeText).rows;
      const plan = _buildRoutingOverlayPlan({
        connectionPoints: cpRows,
        routes: routeRows,
        getEntityCentroid: _routingCentroid,
      });
      _routingPinRenderer.apply(plan);
      console.info(
        "[luxon-routing-overlay] applied pins=%s/%s routes=%s/%s capped=%s",
        plan.coverage.resolvedAnchors,
        plan.coverage.totalAnchors,
        plan.coverage.drawableRoutes,
        plan.coverage.totalRoutes,
        plan.capped,
      );
    } catch (e) {
      console.warn("[luxon-routing-overlay] apply failed:", e);
    }
  }

  // S12 c7 — one register-card contract for BOTH shells (audit C13/H-3).
  // The card itself is read-side convergence; each surface keeps its action
  // panel, so "Open" routes through the spine-aware host opener.
  const _registerSurfaceToDrawerMap = {
    step_review: "step_decisions",
    decision_space: "decision_space",
    procurement: "procurement",
    deliverables: "withdraw",
  };
  function _registerCardOpts() {
    return {
      getCurrentBid: () => hostCurrentBid(S._shell?.host),
      onOpenSurface: (surface) => {
        const drawerId = _registerSurfaceToDrawerMap[surface];
        if (drawerId) S._shell.host.openDrawer?.(drawerId);
      },
      // Lazy: viewerPrincipal lands after auth; evaluate per render.
      canApprove: () => {
        const aclOn = Boolean(S.viewerPrincipal && S.viewerPrincipal.acl_configured);
        return !aclOn || hooks.hasRole("approver");
      },
    };
  }

  S._drawer = mountDrawer({
    container: S._shell.regions.drawer,
    host: S._shell.host,
    // S12 c5 — every toggle activation (flyout, cross-link, programmatic)
    // syncs the spine stage BEFORE the panel becomes visible, so no panel
    // ever opens stranded inside a hidden stage pane. Stage-sync only.
    onNavigate: (id) => {
      if (!hooks._spineShellRequested() && !_isSpineShellActive(document)) return;
      const stage = id === "help" ? null : _spineStageForDrawerTarget(id);
      if (stage) _setActiveStage(stage);
    },
    providers: {
      // The first-run hero is the welcome card (mounted on the no-scene
      // landing), not the full About panel. Auto-opening the long
      // explainer slammed it open over the card, showed the operating-
      // premise disclaimer twice at once (it already lives in the top
      // banner), and made the card's "User manual" button read as dead
      // (it re-opened an already-open panel). The card now leads; About
      // opens on demand via that button or the More -> About menu.
      helpOpenByDefault: false,
      // The one book (How we talk) — always visible. PDF override for tests.
      isSignedIn: () => !S._guestMode && Boolean(getActiveAccount()),
      manualHref: "/manuals/the-one-book.pdf",
      // Decide-Loop Spine: in a `?shell=spine` session the EA panel is
      // re-hosted into the Decide stage, so collapse its 7 tabs to
      // Console + Run Governance. Default sessions leave this falsy.
      spine: hooks._spineShellRequested(),
      dismissLegacyPanels: dismissVisibleLegacyPanels,
      getLLMContext: () => hooks.getLLMContext(),
      onBackToIngest: () => {
        // legacy ingest home — surface bid_panel / archive via the
        // drawer flyout entries instead of a separate toolbar button.
        if (S.ingestPanel) S.ingestPanel.classList.add("visible");
      },
      getWorkspaceSessionId: () =>
        String(S.manifestData?.viewer?.workspaceSession?.projectSessionId || ""),
      // Workspace integration: wire the "From SharePoint" segment only for
      // non-guest sessions. Guest/demo omit it entirely (no segment shown), so
      // the read-only posture is unchanged. The opener lazy-loads the picker.
      workspacePull: S._guestMode
        ? undefined
        : {
            open: (onPull, pullHooks) => void hooks._openWorkspacePicker(onPull, pullHooks),
            sendBack: (artifact) => hooks._sendBackToWorkspace(artifact),
          },
      onOrchestratorStarted: (runId, keyPrefix) => {
        hooks._selectOrchestratorRun(runId, keyPrefix);
        void (async () => {
          await Promise.all([
            _fetchLiveOrchestratorRun(),
            _fetchOrchestratorRunTray(),
            _fetchWorkspaceSession(),
            _fetchOrchestratorProfileMap(),
          ]);
          S.filesPanelHandle?.refresh?.();
          S.versionsPanelHandle?.startWaitingPoll?.({ keyPrefix });
          S.versionsPanelHandle?.refresh?.();
          S.eaPanelHandle?.refreshOrchestratorIfOpen?.();
          hooks._updateSceneContextBar(S._activeScene, S._sceneList);
        })();
      },
      getKeyPrefix: () => {
        const fromManifest = String(S.manifestData?.viewer?.spacesKeyPrefix || "").replace(
          /\/+$/,
          "",
        );
        if (fromManifest) return fromManifest;
        try {
          const fromHost = String(hostCurrentBid(S._shell?.host)?.spacesKeyPrefix || "").replace(/\/+$/, "");
          if (fromHost) return fromHost;
        } catch {
          /* host mirror is best-effort */
        }
        return selectBidPrefix();
      },
      onOpenSettings: () => {
        // Chat → Settings affordance. The legacy chat panel exposes
        // a `.llm-settings-form` div; open the chat drawer entry then
        // toggle the form open.
        document.getElementById("toggle_chat")?.click();
        const form = S.chatPanel?.querySelector(".llm-settings-form");
        if (form) form.classList.add("visible");
      },
      onOpenAddFiles: () => {
        document.getElementById("toggle_bid_upload")?.click();
      },
      // S12 c7 — the CLASSIC shell mounts the converged Decision Register at
      // the top of the Governance Console (the spine mounts the same card at
      // the top of its Decide pane instead — never both).
      mountRegisterCard: hooks._spineShellRequested()
        ? null
        : (hostEl) => {
            void (async () => {
              try {
                const { buildDecisionRegisterCard } = await import(
                  "./decision_register_card.js"
                );
                hostEl.appendChild(buildDecisionRegisterCard(_registerCardOpts()).el);
              } catch {
                /* the register card is optional chrome */
              }
            })();
          },
      onAddToTray: (req) => hooks._addToWithdrawTray(req),
      // S11-3: the Governance panel's expanded proposal row
      // exposes a "Highlight in 3D" button when the proposal's
      // target_row_key carries an ifc_global_id. We reuse the same
      // highlightByGlobalIds path the Components panel uses so the
      // visual treatment is consistent across surfaces. Falls back to
      // a no-op if the viewer is not initialised or the GlobalId
      // does not resolve to a scene entity.
      onHighlightInScene: (ifcGlobalId) => {
        const gid = String(ifcGlobalId || "").trim();
        if (!gid) return;
        const v = window.__luxon_viewer__;
        if (!v) return;
        if (hooks.highlightByGlobalIds(v, [gid])) {
          hooks.setPick(`${hooks.formatPickTraceability(v, gid, gid)} · Proposal diff`);
        }
      },
      getComponentsUrl: () => (hooks.reviewArtifactUrl ? hooks.reviewArtifactUrl("componentsCsv") : hooks.artifactInBid(S.manifestData?.viewer?.outputArtifacts?.componentsCsv)),
      // Document-control reuse bridge: pulled drawings/models matched against
      // the parts bank (real catalogue when published; [] on a live bid; demo only in practice).
      getPartsBankCatalogue: () => hooks._loadPartsBankCatalogue(),
      getProductionScheduleUrl: () => hooks.artifactInBid(S.manifestData?.viewer?.outputArtifacts?.productionScheduleCsv),
      getReuseCatalogueUrl: () => hooks.artifactInBid(S.manifestData?.viewer?.outputArtifacts?.reuseCatalogueCsv),
      getPartVendorUrl: () => hooks.artifactInBid(S.manifestData?.viewer?.outputArtifacts?.partVendorOptionsCsv),
      getAssemblyCatalogueUrl: () => hooks.artifactInBid(S.manifestData?.viewer?.outputArtifacts?.assemblyCatalogueCsv),
      onComponentsRowSelect: (row) => {
        const gid = String(row?.ifc_global_id || "").trim();
        if (!gid) return;
        if (
          window.__luxon_viewer__ &&
          hooks.highlightByGlobalIds(window.__luxon_viewer__, [gid])
        ) {
          hooks.setPick(
            `${hooks.formatPickTraceability(window.__luxon_viewer__, gid, gid)} · STEP library`,
          );
        }
        // S10-3: cross-discipline view router. The row gives us the
        // IFC type (directly, or via metaScene lookup if absent);
        // we recommend the best view mode and flip to it via the
        // existing _switchViewMode helper. This makes clicking a
        // structural beam in the BOQ pop the viewer into Structure
        // mode, a panel into Manufacturing, etc.
        try {
          let ifcType = String(row?.ifc_type || "").trim();
          if (!ifcType && window.__luxon_viewer__) {
            const meta =
              window.__luxon_viewer__.metaScene?.metaObjects?.[gid];
            ifcType = meta ? String(meta.type || meta.ifc_type || "") : "";
          }
          const wanted = _recommendViewModeForIfcType(ifcType);
          if (wanted && wanted !== _activeViewMode) {
            _switchViewMode(wanted);
            // Keep the toolbar dropdown in sync if it exists.
            const sel = document.querySelector(
              "#luxon-runtime-toolbar select",
            );
            if (sel) sel.value = wanted;
          }
        } catch {
          /* view-mode routing is a nice-to-have; never block the pick */
        }
      },
      // Image Bank ("Images" tab of the Components panel) — fed by the SAME
      // workspace as the parts bank. Guests have no workspace, so these stay
      // undefined and the tab simply guides them to connect one.
      discoverWorkspaceImages: S._guestMode ? undefined : () => hooks._discoverWorkspaceImages(),
      resolveWorkspaceImageThumb: S._guestMode
        ? undefined
        : (id) => hooks._resolveWorkspaceImageThumb(id),
      onOpenImagePicker: S._guestMode ? undefined : (onPull) => hooks._openImagePicker(onPull),
      onUseImageInBuild: S._guestMode ? undefined : (chip) => hooks._useImageInBuild(chip),
      // Cross-bank: lets the Document Control reuse hint ask whether a pulled
      // drawing has reference imagery in the Image Bank.
      getWorkspaceImagesForDoc: S._guestMode ? undefined : (docId) => hooks._imagesForWorkspaceDoc(docId),
      getEaUrls: () => ({
        connectionPointsCsv: hooks.artifactInBid(S.manifestData?.viewer?.outputArtifacts?.connectionPointsCsv),
        mepfRoutingCsv: hooks.artifactInBid(S.manifestData?.viewer?.outputArtifacts?.mepfRoutingCsv),
        scenesCsv: hooks.artifactInBid(S.manifestData?.viewer?.outputArtifacts?.scenesCsv),
        supportStructureGroupsCsv: hooks.artifactInBid(S.manifestData?.viewer?.outputArtifacts?.supportStructureGroupsCsv),
        buildLayersCsv: hooks.artifactInBid(S.manifestData?.viewer?.outputArtifacts?.buildLayersCsv),
        openclawProposalsCsv: hooks.artifactInBid(S.manifestData?.viewer?.outputArtifacts?.openclawProposalsCsv),
        transformerReadinessReportCsv: hooks.artifactInBid(S.manifestData?.viewer?.outputArtifacts?.transformerReadinessReportCsv),
        publishOutputVerifyCsv: hooks.artifactInBid(S.manifestData?.viewer?.outputArtifacts?.publishOutputVerifyCsv),
        syncRunsCsv: hooks.artifactInBid(S.manifestData?.viewer?.outputArtifacts?.syncRunsCsv),
      }),
      getSceneContract: () => ({ ...(S.manifestData?.viewer?.sceneContract || {}) }),
      getWorkspaceSession: () => ({ ...(S.manifestData?.viewer?.workspaceSession || {}) }),
      getOrchestratorSnapshot: hooks.getOrchestratorSnapshot,
      onRunSelect: (runId) => {
        hooks._selectOrchestratorRun(runId);
        void (async () => {
          await Promise.all([
            _fetchLiveOrchestratorRun(),
            _fetchOrchestratorProfileMap(),
          ]);
          S.eaPanelHandle?.refreshOrchestratorIfOpen?.();
        })();
      },
      onExecuteLanes: async (laneIds) => _orchestratorExecuteLanes(laneIds),
      onSignDownload: async (spacesKey) => S._signDownloadKey(spacesKey),
      // S10-1: guest mode pins mutation gates to false. The drawer
      // still mounts every panel so read-only consumers see them;
      // the EA panel / Withdraw tray / Apply button etc. all gate
      // their action UI on these callbacks.
      canExecute: () => (S._guestMode ? false : hooks.hasRole("operator")),
      canApprove: () => (S._guestMode ? false : hooks.hasRole("approver")),
      canAdmin: () => (S._guestMode ? false : hooks.hasRole("admin")),
      onSceneSelect: (sceneId) => {
        if (!sceneId) return;
        const target = S._sceneList.find(
          (s) => String(s.sceneId || "") === String(sceneId || ""),
        );
        if (target) loadScene(target);
        try {
          if (window.__luxon_viewer__) {
            window.__luxon_viewer__.scene.setObjectsHighlighted([sceneId], true);
            hooks.setPick(`Scene ${sceneId} selected from EA review`);
          }
        } catch {
          /* best-effort row-click */
        }
      },
      hasRole: (role) => hooks.hasRole(role),
      // S7-2: EA Routing section uses this to render the overlay
      // coverage badge ("X/Y anchors resolvable in 3D"). Pure helper;
      // returns null until a scene is loaded.
      getEntityCentroid: _routingCentroid,
      // S8-A5: rollback notifier for the optimistic proposal apply
      // path. Pipes through to the shell Notification Center.
      onNotify: (level, message, meta) =>
        S._shell?.host?.notify?.(level, message, meta || {}),
    },
  });

  // Close (×) on every panel + keep spine tabs / Menu above floating overlays
  // (employee trap: hard-refresh to change tab when a panel covered chrome).
  try {
    watchPanelsForClose();
  } catch (e) {
    console.warn("[luxon-panel-close] watch failed:", e);
  }

  // Clarity magnifier: a persistent A-/A+ text-size control hosted in the
  // always-present top-bar cluster, just left of "More". Scaling lives at
  // the root (`--luxon-ui-scale`), so this one control resizes the whole UI
  // and the choice is remembered across sessions. No new shell region or
  // drawer panel, so the UI surface budget is untouched.
  try {
    mountTextScaleControl(S._shell.regions.drawer, { prepend: true });
  } catch (e) {
    console.warn("[luxon-text-scale] control mount failed:", e);
  }

  // Language lever: a persistent EN | FIL toggle beside the magnifier so the
  // operator can switch English ↔ Filipino product-wide from any screen.
  // Same budget posture as the magnifier — a compact top-bar control, no new
  // shell region or drawer panel. Switching reloads so every surface
  // re-renders in the chosen language; the choice persists across sessions.
  try {
    mountLanguageToggle(S._shell.regions.drawer, { prepend: true });
  } catch (e) {
    console.warn("[luxon-i18n] language toggle mount failed:", e);
  }

  // Filipino locale: sweep the live DOM so every panel, notification, and
  // dynamically rendered row picks up fil.json even before its source file
  // is individually wrapped with tr().
  try {
    installLiveTranslation();
  } catch (e) {
    console.warn("[luxon-i18n] live translation install failed:", e);
  }

  // -----------------------------------------------------------------
  // Boxes A–G mount contract (charter §"Opus O" — single import +
  // single call shape per box). Static imports above mean Vite emits
  // a chunk for every box file in the production bundle. See
  // `app/docs/audits/mount_contract.md` for the file:line citations.
  //
  // `_shell.host.setDrawer(_drawer)` absorbs the G3 loose-end fix —
  // the shell's Esc keybinding can now open the drawer without an
  // import cycle.
  // -----------------------------------------------------------------
  S._shell.host.setDrawer(S._drawer);
  S._shell.host.openDrawer = (target, opts) =>
    _openDrawerWithSpineStage({
      target,
      opts,
      setActiveStage: _setActiveStage,
      openDrawer: (t, o) => S._drawer?.openPanel?.(t, o) ?? false,
      forceSpine: hooks._spineShellRequested(),
    });

  eventBus.subscribe("request:open_panel", (payload) => {
    const id = String(payload?.id || payload?.panel || "").trim();
    if (!id) return;
    // Route through the spine-aware opener so a deep-link to a re-hosted
    // Decide/Issue panel (ea, step_decisions, withdraw, orchestrator) switches
    // the active stage first; openPanel alone only toggles .visible inside a
    // possibly-hidden pane, stranding the panel behind display:none.
    if (!S._shell.host.openDrawer?.(id, payload)) S._drawer?.openPanel?.(id, payload);
  });

  eventBus.subscribe("request:set_stage", (payload) => {
    const stage = String(payload?.stage || "").trim();
    if (!stage) return;
    try {
      _setActiveStage(stage);
    } catch {
      /* spine stage switch is best-effort */
    }
  });

  import("./workspace/parts_bank_step_pathway.js").then(({ subscribeCommitGeneratedStep }) => {
    subscribeCommitGeneratedStep(eventBus, {
      notify: (...args) => S._shell?.host?.notify?.(...args),
      openComponents: () =>
        S._shell?.host?.openDrawer?.("components") || S._drawer?.openPanel?.("components"),
    });
  }).catch(() => { /* pathway wiring is best-effort */ });

  const { project: _initialProject, bid: _initialBid } = hooks._prefixProjectBid();
  // Box A consumes the active xeokit-scene context (active sceneId,
  // known scene list) so it can attach STEP parameters to the right
  // assembly. Empty defaults while the manifest is still loading.
  const fetchSceneContext = () => ({
    activeScene: S._activeScene,
    sceneList: S._sceneList,
  });

  mountParameterBox(S._shell.regions.parameter, {
    fetchSceneContext,
    eventBus,
    host: S._shell.host,
  });
  // UAT: the STEP parameter form intimidated first-time users. Collapse it
  // behind an "Advanced settings" button (persisted per browser).
  installAdvancedPanelToggle({ regionEl: S._shell.regions.parameter });
  wireAllIngestPanel(S._shell.regions.ingest, { eventBus, host: S._shell.host, signDownload: S._signDownloadKey });
  mountLLMBox(S._shell.regions.llm, { eventBus, host: S._shell.host });
  // DFMA badges (Phase 1 of 10× roadmap) — visible at-a-glance readiness pills
  // driven by the kernel. Mounted first so they sit to the LEFT of the
  // existing "Deliverable" pill via the strip region's flex layout.
  if (S._shell.regions.decisionStrip) {
    mountDfmaBadges(S._shell.regions.decisionStrip, {
      host: S._shell.host,
    });
  }
  mountDecisionStrip(S._shell.regions.decisionStrip, {
    eventBus,
    host: S._shell.host,
  });
  mountIdentityHeader(S._shell.regions.identity, {
    eventBus,
    host: S._shell.host,
  });
  // First-session SOS primer (Parts → ONM → Compound) — dismiss once.
  void import("./sos_primer.js").then(({ mountSosPrimerOnce }) => {
    const tryPrimer = () => {
      try {
        const ctx = typeof _bidContextStore?.get === "function" ? _bidContextStore.get() : null;
        const hasBid = Boolean(
          ctx && (ctx.prefix || ctx.keyPrefix || (ctx.project && ctx.bid)),
        );
        mountSosPrimerOnce({
          storage: typeof localStorage !== "undefined" ? localStorage : null,
          hasBid,
          guestMode: Boolean(S._guestMode),
        });
      } catch {
        /* primer is best-effort */
      }
    };
    tryPrimer();
    try {
      eventBus.subscribe?.("bid:context_changed", tryPrimer);
    } catch {
      /* optional */
    }
  });
  // Phase 28 R7: the Notification Center rides a lazy chunk (entry gzip is
  // frozen); it mounts a tick after the shell — notify() pipe and hooks
  // land the same way, just deferred by the dynamic import.
  void import("./notification_center.js").then((m) =>
    m.mountNotificationCenter(S._shell.regions.notifications, {
      eventBus,
      host: S._shell.host,
    }),
  );

  // DFMA lane warnings/errors → Notification Center bridge.
  // The DFMA Coordination Kernel publishes normalized lane issues on
  // `dfma:lane_warning` / `dfma:lane_error` (small actionable category
  // vocabulary, deduped by fingerprint). Without this bridge those
  // events disappear into the void — the Notification Center never sees
  // them. We surface them through the shell's notify() pipe so the
  // Notification Center stores + renders them with the standard pill
  // plus an "Open EA" deep-link button (drives `request:open_panel`).
  eventBus.subscribe("dfma:lane_warning", (issue) => {
    if (!issue || typeof issue !== "object") return;
    S._shell.host.notify?.("warning", issue.message || "DFMA lane warning", {
      source: "dfma_coordination_kernel",
      category: issue.category,
      laneId: issue.laneId || null,
      fingerprint: issue.fingerprint,
      details: issue.details || null,
      project: issue.project || null,
      bid: issue.bid || null,
      dfmaAction: issue.action || { type: "open-ea", label: "Open governance" },
    });
  });
  eventBus.subscribe("dfma:lane_error", (issue) => {
    if (!issue || typeof issue !== "object") return;
    S._shell.host.notify?.("error", issue.message || "DFMA lane error", {
      source: "dfma_coordination_kernel",
      category: issue.category,
      laneId: issue.laneId || null,
      fingerprint: issue.fingerprint,
      details: issue.details || null,
      project: issue.project || null,
      bid: issue.bid || null,
      dfmaAction: issue.action || { type: "open-ea", label: "Open governance" },
    });
  });

  // Track A (app/docs/UI_SDK_ADOPTION_PLAN.md): opt-in Shoelace toasts.
  // Default builds skip this branch entirely (?toasts=1 off), so existing
  // behaviour + e2e selectors are byte-for-byte unchanged. When opted in,
  // Shoelace is dynamically imported here — its own lazy chunk — and a
  // small allow-list of bus events is mirrored as transient toasts.
  if (_toastsEnabledFromUrl(window.location.href)) {
    void (async () => {
      try {
        const { toast } = await import("./ui/sl.js");
        _mountToastBridge({ toast });
      } catch (e) {
        console.warn("[luxon-toasts] toast bridge failed to mount:", e);
      }
    })();
  }

  // Track B (app/docs/UI_SDK_ADOPTION_PLAN.md): keep the nanostores read
  // model live for the whole session. One-way (bus -> atoms), no DOM, no
  // network — late-mounting panels can read current bid/decision/params
  // state synchronously instead of caching it themselves.
  _bridgeEventBusToStores();
  // S12 c8 — the scene context bar shows the reuse KPI; re-render it when the
  // Governance Metrics lane feeds a new value into the shared store.
  _reuseRatioStore.subscribe(() => {
    try {
      hooks._updateSceneContextBar(S._activeScene, S._sceneList);
    } catch {
      /* bar refresh is best-effort */
    }
  });
  // Seed the read-model with the kernel's current snapshot. The bridge above
  // only catches *future* `dfma:coordination_state_updated` publishes, but the
  // kernel was already refreshed during mount, so without this seed any panel
  // reading dfmaState before the next poll/SSE frame would see null.
  try {
    _dfmaStateStore.set(S._dfmaKernel?.getCurrent?.() || null);
  } catch {
    /* read-model seeding is best-effort */
  }

  // "Find the signal" layer (follow-up to the Decide-Loop Spine): a HEADLESS
  // session-signal probe that turns usability / functionality / understanding
  // into numbers by listening to channels we already have (event bus, command
  // registry, activeStage + reuseRatio). It renders nothing and adds no shell
  // region or drawer panel, so the UI surface budget is untouched. Lazy-imported
  // so it never enters the entry chunk; accumulation is invisible and fully
  // reversible. `window.__luxonSignals.summary()` reads the running scorecard at
  // any time; `?signals=1` additionally prints one compact summary on page exit.
  const _signalsLogFlag = (() => {
    try {
      return ["1", "true", "on", "yes"].includes(
        (new URL(window.location.href).searchParams.get("signals") || "")
          .toLowerCase()
          .trim(),
      );
    } catch {
      return false;
    }
  })();
  void (async () => {
    try {
      const { mountSignalProbe } = await import("./signals_probe.js");
      mountSignalProbe({ logOnExit: _signalsLogFlag });
      // Axonometric cadence: measure ortho-at-commit discipline per role. Headless.
      const { mountAxonometricCadenceProbe } = await import("./axonometric_cadence_probe.js");
      mountAxonometricCadenceProbe({ logOnExit: _signalsLogFlag });
      // Workspace door: with the probe now subscribed, open the per-user
      // workspace session from any existing soft MDCC identity so
      // `workspace:session_open` is captured. No identity -> no-op.
      hooks._openWorkspaceSession();
    } catch (e) {
      console.warn("[luxon-signals] probe failed to mount:", e);
    }
  })();

  // Opt-in lit-html demo (?litpill=1): a live "project/bid" pill bound to
  // the nanostores `bidLabel` atom, lazy-loaded so lit stays out of the
  // entry chunk. Default builds never import lit.
  const _litpillFlag = (() => {
    try {
      return (new URL(window.location.href).searchParams.get("litpill") || "")
        .toLowerCase()
        .trim();
    } catch {
      return "";
    }
  })();
  if (["1", "true", "on", "yes"].includes(_litpillFlag)) {
    void (async () => {
      try {
        const { mountLiveBidPill } = await import("./ui/lit_status_pill.js");
        const host = document.createElement("span");
        host.id = "luxon-lit-bid-pill";
        S._shell.regions.identity?.appendChild(host);
        mountLiveBidPill({
          host,
          store: _bidLabelStore,
          toState: (label) => ({
            label,
            tone: label ? "ready" : "neutral",
          }),
        });
      } catch (e) {
        console.warn("[luxon-litpill] live bid pill failed to mount:", e);
      }
    })();
  }

  mountSceneBox(S._shell.regions.scene, {
    eventBus,
    host: S._shell.host,
    projectId: _initialProject,
    bidId: _initialBid,
  });

  // DFMA Health Tray — compact readiness mirror (Gate / top warning lane /
  // tier) mounted inside the Scene Context Bar region so the operator
  // never loses sight of DFMA posture while focused on the 3D model.
  // Pure kernel + bus consumer (same MCP-drivable pattern as
  // dfma_badges.js). Mount AFTER scene_box so the tray appends inside
  // the populated region.
  // S11-6 retirement: the compact DFMA health tray duplicated the
  // decision-strip badges. The badges remain the primary DFMA
  // surface (UI surface inventory §5), so the tray no longer mounts.
  // Operators who want the deeper numbers open the Crystallization
  // Console's Metrics lane (EA panel → Console).
  // (The dfma_health_tray module has been deleted outright.)

  // Workflow-efficiency micro-interactions (Workflow Efficiency 10/10):
  //   * params:saved → focus Ingest + transient "Ready to ingest?" hint
  //   * "g" / Ctrl+G → jump to highest-priority DFMA gate/warning
  //   * dfma:coordination_state_updated → soft highlight ready scenes
  // Mounted once per viewer lifetime, pure kernel + bus consumer.
  mountWorkflowEfficiency({ eventBus, host: S._shell.host });

  // DFMA decide-loop spine (Wave 1, dark-launched behind ?shell=spine). The
  // default dock above is fully mounted + wired; the spine re-hosts those
  // same region nodes into four stage containers under one nav, reusing the
  // shared host (notify/openDrawer/providers). Default builds skip this
  // branch entirely, so the surface budget + e2e selectors are unchanged.
  if (hooks._spineShellRequested()) {
    void (async () => {
      try {
        const { mountSpineShell } = await import("./spine_shell.js");
        const { buildDecisionRegisterCard } = await import(
          "./decision_register_card.js"
        );
        const { decideHomeNodes, armDecideHome } = await import("./spine_decide_home.js");

        // Wave 3: re-host Versions / Bid Upload (Bring in), Decision Space
        // (Decide home, D8), STEP / withdraw (Issue). Leftover EA is Menu-only.
        // Panels stay readable for viewers; gateway enforces mutations.
        const versionsNode = document.getElementById("versions_panel");
        const bidNode = document.getElementById("bid_panel");
        const stepNode = document.getElementById("step_decisions_panel");
        const withdrawNode = document.getElementById("withdraw_panel");
        const versionsH = S._drawer?.handles?.versions?.current || null;
        const eaH = S._drawer?.handles?.ea?.current || null;
        const stepH = S._drawer?.handles?.step_decisions?.current || null;
        const withdrawH = S._drawer?.handles?.withdraw?.current || null;

        const bring_in = [];
        if (bidNode) bring_in.push(bidNode); // Live Bid Package first
        if (versionsNode) bring_in.push(versionsNode);
        const decide = decideHomeNodes(document);
        const stepAllowed = Boolean(stepNode);
        const issue = [];
        if (stepAllowed) issue.push(stepNode);
        const withdrawAllowed = Boolean(withdrawNode);
        if (withdrawAllowed) issue.push(withdrawNode);

        // Decision Register convergence (audit C13): one "what still needs a
        // decision" card at the top of the Decide pane that deep-links each
        // open item to its owning panel. Maps the register's surfaces to the
        // drawer ids host.openDrawer understands. STEP rows deep-link to the
        // retained step_decisions panel (re-hosted below) — by doctrine the
        // panel stays the canonical sign-off surface (read/act split,
        // UI_SURFACE_INVENTORY.md §2/§14), so the card converges the ENTRY
        // without duplicating or deleting the action. S12 c7: the card opts
        // are shared with the classic shell's Console mount (_registerCardOpts)
        // so both shells speak one register contract.
        let _registerCard = null;
        const mountDecideRegister = (hostEl) => {
          _registerCard = buildDecisionRegisterCard(_registerCardOpts());
          hostEl.appendChild(_registerCard.el);
          return () => _registerCard?.dispose?.();
        };

        let _spine = null;
        _spine = mountSpineShell({
          shellRoot: S._shell.host.rootEl,
          regions: S._shell.regions,
          host: S._shell.host,
          legacyPanels: { bring_in, decide, issue },
          mountDecideRegister,
          onExitToClassic: hooks._exitSpineToClassic,
          onShowDataView: (sectionId) => {
            // Routing / Scenes / Build Layers still render in leftover EA.
            // Open that Menu leftover — Decide home is Decision Space, not EA.
            const dataViewLabels = {
              routing: "Routing",
              scenes: "Scenes & Groups",
              layers: "Build Layers",
            };
            try {
              eaH?.openSection?.(sectionId);
              const label = dataViewLabels[sectionId] || sectionId;
              S._shell?.host?.notify?.(
                "info",
                `Opening ${label} in leftover Governance`,
                { source: "spine_subnav", sectionId },
              );
              S._shell?.host?.openDrawer?.("ea");
            } catch {
              /* sub-view nav is best-effort */
            }
          },
        });

        // Load the re-hosted panels in place — they normally lazy-load on a
        // drawer toggle the spine never fires. Best-effort + idempotent.
        try {
          await versionsH?.open?.();
        } catch {
          /* versions load best-effort */
        }
        if (bidNode?.classList) bidNode.classList.add("visible");
        armDecideHome(S._drawer);
        void import("./decision_strip_diag.js").then((m) => m.armStripDiagnostics(document)).catch(() => {});
        if (stepAllowed) {
          try {
            stepH?.open?.();
          } catch {
            /* step load best-effort */
          }
        }
        if (withdrawAllowed) {
          try {
            withdrawH?.open?.();
          } catch {
            /* withdraw load best-effort */
          }
        }
      } catch (e) {
        console.warn("[luxon-spine] spine shell failed to mount:", e);
      }
    })();
  }

  // Mirror the drawer's per-panel handles into module-level vars that
  // other helpers (orchestrator polling, scene switching) already
  // consume via the `XPanelHandle` names.
  S.filesPanelHandle = S._drawer.handles.files.current;
  S.versionsPanelHandle = S._drawer.handles.versions.current;
  S.eaPanelHandle = S._drawer.handles.ea.current;
  S.docsPanelHandle = S._drawer.handles.docs.current;
  S.withdrawPanelHandle = S._drawer.handles.withdraw.current;

  hooks.installLegacyPanelTabBehavior();
  hooks.installLegacyIngestConnectStrip();
  hooks._ensureOrchestratorPolling();

  // Register before the principal and manifest awaits. The drawer launcher is
  // already visible, and a diagnostic tour call during those awaits must hit
  // a real function. The handlers are hoisted in main().
  eventBus.subscribe("coach:start", (payload) => {
    const source = (payload && payload.source) || "help";
    if (payload && payload.journey === "integration") {
      void _startIntegrationJourney({ source });
    } else {
      void _startFirstRunCoach({ source });
    }
  });
  if (typeof window !== "undefined") {
    window.__luxonStartWorkspaceTour = () => {
      void _startIntegrationJourney({ source: "diagnostic" });
    };
    window.__luxonShowScorecard = (summary) => {
      void _showFunctionalityScorecard(summary);
    };
  }

  await _fetchPrincipal();
  hooks._applyPanelRbac();
  onSettingsChange(() => {
    void (async () => {
      await _fetchPrincipal();
      hooks._applyPanelRbac();
    })();
  });

  const t0 = performance.now();
  // A bad ?manifest= link (404 / CORS / malformed) must not blank the
  // whole app. The fetch wrap already toasts the friendly reason; here
  // we degrade to the no-scene landing path so the operator keeps the
  // full chrome + welcome card and can pick another bid in place,
  // without a reload.
  let xktUrl = null;
  try {
    xktUrl = await resolveXktAndManifest();
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    hooks.setStatus(`Could not open that bid: ${detail}`);
    S._shell?.notify?.(
      "warning",
      "Couldn't open that bid link — it may be unpublished or moved. Pick a bid from Versions, or upload a new one.",
      { source: "manifest_resolve", detail },
    );
    xktUrl = null;
  }
  hooks._syncHostCurrentBid();
  hooks._applyPanelRbac();
  if (getOrchestratorRunIdForPrefix(String(S.manifestData?.viewer?.spacesKeyPrefix || "").replace(/\/+$/, ""))) {
    await _fetchLiveOrchestratorRun();
  }
  await Promise.all([
    _fetchOrchestratorRunTray(),
    _fetchWorkspaceSession(),
    _fetchOrchestratorProfileMap(),
  ]);
  hooks._refreshDfmaKernel();

  if (!xktUrl) {
    // No XKT: owner STEP→glTF when advertised, else soft-open / landing.
    const mountLandingObject = viewer
      ? await hooks._ensureLandingObject().catch(() => null)
      : null;
    await openSnapshotWithoutXkt({
      viewer,
      GLTFLoaderPlugin,
      manifestData: S.manifestData,
      rawManifest: S.rawManifest,
      guestMode: S._guestMode,
      populateDataPanel: hooks.populateDataPanel,
      maybeLoadBoqPreview: hooks.maybeLoadBoqPreview,
      maybeLoadScopePreview: hooks.maybeLoadScopePreview,
      setStatus: hooks.setStatus,
      rememberLastProject,
      validateHttpUrl: hooks.validateHttpUrl,
      prefixProjectBid: hooks._prefixProjectBid,
      mountLandingObject:
        typeof mountLandingObject === "function" ? mountLandingObject : undefined,
      mountWelcomeCard: _mountFirstVisitWelcomeCard,
      openVersions: () => {
        try {
          S._drawer?.openPanel?.("versions");
        } catch {
          /* ignore */
        }
      },
    });
    return;
  }
  S.resolvedXktUrl = xktUrl;

  // Remember the bid the operator opened so the next landing can offer
  // "Continue last project" (UAT: new users didn't know what to do first).
  // Demo/guest visits are excluded — they aren't the operator's project.
  if (S.rawManifest && !S._guestMode) {
    const { project: _lpProject, bid: _lpBid } = hooks._prefixProjectBid();
    rememberLastProject({ manifestUrl: S.rawManifest, project: _lpProject, bid: _lpBid });
  }

  if (S.manifestData) {
    hooks.populateDataPanel();
  } else if (S.rawBoq || S.rawScope) {
    hooks.populateDataPanel();
  }
  const boqPreviewPromise = hooks.maybeLoadBoqPreview();
  const scopePreviewPromise = hooks.maybeLoadScopePreview();
  if (!viewer) return;

  const preErr = await probeDownloadable(xktUrl);
  if (preErr) {
    hooks.setStatus(`Warning: ${preErr} — continuing (xeokit may still load).`);
  } else {
    hooks.setStatus("Loading the 3D model…");
  }

  // The xeokit Viewer was constructed up-front (see hoisted block
  // earlier in main()). Apply the smoother camera-control tuning now
  // that we know we're loading a real scene.
  _tuneCameraControl(viewer);

  // First-visit welcome card — action-first workflow (UAT cleanup). The
  // card itself lives in welcome_card.js; this thin wrapper only injects
  // the pieces that are main.js-scoped (guest mode + the coach hooks).
  // Idempotent — calling twice is a no-op. Dismissed automatically by the
  // scene loader once a real xkt is on its way.
  function _mountFirstVisitWelcomeCard() {
    mountWelcomeCard({
      guestMode: S._guestMode,
      onOpenVersions: () => {
        try {
          S._drawer?.openPanel?.("versions");
        } catch {
          /* ignore */
        }
      },
      onGuidedRun: () => {
        // _startFirstRunCoach clears the card itself, only after the coach loads.
        void _startFirstRunCoach({ source: "welcome_card" });
      },
      onDismiss: () => _mountFirstRunCoachNudge(),
    });
  }

  // S8-A1 + S8-A2: runtime toolbar (view modes + camera presets).
  // Mounted directly to the canvas region so it floats above the
  // 3D view without taking layout space. Defensive: if the canvas
  // element is missing, the mount becomes a no-op.
  //
  // ``_activeViewMode`` / ``_activeViewModeHandle`` / ``sceneModel``
  // are hoisted earlier in main() so the no-xkt landing path can
  // also mount this toolbar without TDZ. The lets are reassigned
  // inside loadScene() once a real model lands.
  function _mountRuntimeToolbar() {
    const host = document.getElementById("xeokit_canvas")?.parentElement;
    if (!host) return;
    if (document.getElementById("luxon-runtime-toolbar")) return;
    const tb = document.createElement("div");
    tb.id = "luxon-runtime-toolbar";
    tb.setAttribute(
      "style",
      "position:absolute;top:12px;left:50%;transform:translateX(-50%);z-index:5;display:flex;gap:10px;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 24px);padding:6px 10px;background:rgba(27,30,37,0.85);border:1px solid #2c2f36;border-radius:8px;backdrop-filter:blur(6px);font-size:var(--lux-fs-xs, 0.8rem);color:#d2d6dc;pointer-events:auto",
    );
    // View-mode dropdown.
    const modeWrap = document.createElement("label");
    modeWrap.style.display = "flex";
    modeWrap.style.alignItems = "center";
    modeWrap.style.gap = "6px";
    const modeLbl = document.createElement("span");
    modeLbl.textContent = "View";
    modeLbl.style.color = "#9aa1ad";
    modeWrap.appendChild(modeLbl);
    const modeSel = document.createElement("select");
    modeSel.setAttribute("aria-label", "View mode");
    modeSel.style.cssText =
      "background:#22262e;color:#d2d6dc;border:1px solid #2c2f36;border-radius:4px;padding:3px 6px;font:inherit;cursor:pointer";
    for (const mode of _listViewModes()) {
      const opt = document.createElement("option");
      opt.value = mode.id;
      opt.textContent = mode.label;
      opt.title = mode.description;
      modeSel.appendChild(opt);
    }
    modeSel.value = _activeViewMode;
    modeSel.addEventListener("change", () => {
      const next = String(modeSel.value || "architecture");
      _switchViewMode(next);
    });
    modeWrap.appendChild(modeSel);
    tb.appendChild(modeWrap);

    // Camera-preset buttons.
    const presetWrap = document.createElement("div");
    presetWrap.style.display = "flex";
    presetWrap.style.gap = "4px";
    presetWrap.style.borderLeft = "1px solid #2c2f36";
    presetWrap.style.paddingLeft = "10px";
    for (const preset of _CAMERA_PRESETS) {
      // BP-3: the runtime toolbar is outside the shell -> the shared ladder is
      // what gives these a focus ring + an accessible name.
      const btn = makeButton({
        label: preset.label,
        variant: "secondary",
        ariaLabel: `${preset.label} camera view`,
        title: `${preset.label} view`,
        onClick: () => _flyToPreset(preset.id),
      });
      if (btn) presetWrap.appendChild(btn);
    }
    // Projection toggle — perspective <-> axonometric (ortho). A true parallel
    // projection is what an engineering/DFMA review usually wants; the default
    // stays perspective so returning sessions aren't surprised.
    let _projBtn = null;
    _projBtn = makeButton({
      label: _projectionLabel(_getCameraProjection(viewer)),
      variant: "secondary",
      ariaLabel: "Toggle camera projection (perspective / axonometric)",
      onClick: () => {
        const next = _toggleCameraProjection(viewer);
        if (_projBtn) _projBtn.textContent = _projectionLabel(next);
        _persistResumeStatePatch({ projection: next });
        eventBus.publish("view:projection_changed", { projection: next });
      },
    });
    if (_projBtn) presetWrap.appendChild(_projBtn);
    tb.appendChild(presetWrap);

    // UAT toolbar tools: Home / Measure / Section cut / Explode / Hide /
    // Transparency / Reset view (Fit lives in the presets group above).
    // Plugins load lazily inside toolbar_tools.js on first use.
    const _tbTools = createRuntimeToolbarTools({
      viewer,
      loadSdk: _loadXeokitSdk,
      notify: (level, msg, meta) => S._shell?.notify?.(level, msg, meta),
    });
    if (_tbTools) tb.appendChild(_tbTools.el);

    // S10-4: workspace-session pill. Read the latest summary from
    // the manifest + live orchestrator run and mount the pill at
    // the right of the toolbar. The Resume button dispatches a
    // CustomEvent the main.js listener handles (see above).
    try {
      const wsDetail = {
        ...(S.manifestData?.viewer?.workspaceSession || {}),
        ...(S.liveWorkspaceSession || {}),
      };
      const summary = _summarizeWorkspaceSession(wsDetail);
      if (summary.sessionId) {
        const pillWrap = document.createElement("div");
        pillWrap.style.borderLeft = "1px solid #2c2f36";
        pillWrap.style.paddingLeft = "10px";
        _mountWorkspaceSessionPill(pillWrap, summary, { canResume: true });
        tb.appendChild(pillWrap);
        // WFH-C5: Continue last project → one-shot Resume when state exists.
        try {
          const { bidPrefix, sessionId } = _resumeStateCoords();
          maybeAutoResumeWfhSession({
            bidPrefix,
            sessionId,
            loadResumeState: _loadResumeState,
            loadMirroredResume: () => _loadMirroredResumeState(undefined, bidPrefix),
          });
        } catch {
          /* auto-resume is advisory */
        }
      }
    } catch {
      /* pill is non-essential; never block the toolbar */
    }

    host.appendChild(tb);

    // S10-4: also persist a panel-toggle on click so the resume
    // beat can re-open the last panel. The toggle_<id> button ids
    // are the contract the drawer + tour share; we observe them
    // here via event delegation so future panels work for free.
    document.addEventListener("click", (ev) => {
      const target = ev.target;
      if (!(target instanceof Element)) return;
      const btn = target.closest("[id^='toggle_']");
      if (!btn) return;
      const m = /^toggle_(.+)$/.exec(String(btn.id || ""));
      if (m && m[1]) _persistResumeStatePatch({ panel: m[1] });
    });
  }

  function _switchViewMode(nextId) {
    // Restore the previous mode's visibility flips so we don't
    // accumulate hidden sets across switches.
    if (_activeViewModeHandle && typeof _activeViewModeHandle.restore === "function") {
      try {
        _activeViewModeHandle.restore();
      } catch {
        /* ignore */
      }
    }
    _activeViewMode = nextId;
    const mode = _getViewMode(nextId);
    _activeViewModeHandle = _applyViewModeToScene(viewer, mode);
    hooks.setStatus(
      `View mode: ${mode.label} · ` +
        `visible=${_activeViewModeHandle.visibleCount} ` +
        `hidden=${_activeViewModeHandle.hiddenCount} ` +
        `highlight=${_activeViewModeHandle.highlightCount}`,
    );
    // S10-4: persist the view-mode choice so a returning session can
    // resume from the same projection.
    _persistResumeStatePatch({ viewMode: nextId });
  }

  function _flyToPreset(id) {
    const preset = _getCameraPreset(id);
    const aabb = viewer?.scene?.aabb;
    const pose = preset.build(aabb);
    _applyCameraPose(viewer, pose, { sceneModel });
    _persistResumeStatePatch({ cameraPreset: String(id || "").trim() });
  }

  // S10-4: persist + replay handlers. The bid prefix + workspace
  // session id are read on demand from the manifest so a scene
  // switch (which rebuilds session context) lands in the right
  // sessionStorage bucket automatically.
  function _persistResumeStatePatch(patch) {
    if (!patch || typeof patch !== "object") return;
    const { bidPrefix, sessionId } = _resumeStateCoords();
    if (!bidPrefix || !sessionId) return;
    try {
      _saveResumeState({
        storage: window.sessionStorage,
        bidPrefix,
        sessionId,
        patch,
      });
    } catch {
      /* best-effort persistence; never break a viewer action */
    }
  }
  window.addEventListener("luxon:resume-workspace-session", () => {
    const { bidPrefix, sessionId } = _resumeStateCoords();
    if (!bidPrefix || !sessionId) return;
    let state = null;
    try {
      state = _loadResumeState({
        storage: window.sessionStorage,
        bidPrefix,
        sessionId,
      });
    } catch {
      state = null;
    }
    // WFH-C5: after a closed tab, sessionStorage is empty — use local mirror.
    if (!state) {
      try {
        state = _loadMirroredResumeState(undefined, bidPrefix);
      } catch {
        state = null;
      }
    }
    if (!state) {
      S._shell?.host?.notify?.(
        "info",
        "No saved state for this workspace session yet — interact with the viewer to record one.",
        { source: "workspace_session.resume" },
      );
      return;
    }
    const host = {
      setViewMode: async (m) => {
        _switchViewMode(m);
        const sel = document.querySelector("#luxon-runtime-toolbar select");
        if (sel) sel.value = m;
      },
      flyToPreset: async (p) => _flyToPreset(p),
      openPanel: async (id) => {
        if (!id) return;
        // Spine-aware: switch stage for re-hosted panels, fall back to toggle.
        if (S._shell?.host?.openDrawer?.(id)) return;
        const btn = document.getElementById(`toggle_${id}`);
        if (btn instanceof HTMLElement) btn.click();
      },
    };
    void _applyResumeState(state, host).then((results) => {
      const ok = results.filter((r) => r.status === "ok").length;
      S._shell?.host?.notify?.(
        "info",
        `Resumed ${ok} of ${results.length} workspace-session beats.`,
        { source: "workspace_session.resume" },
      );
    });
  });

  _mountRuntimeToolbar();

  // S10-2: curated tour host adapter. The scheduler lives in
  // guest_tour_schedule.js (Start / Skip — never auto-play). This host
  // bridges the pure tour runner to the runtime toolbar + drawer + notify.
  function _buildGuestTourHost() {
    return {
      say: async (text) => {
        const msg = String(text || "").slice(0, 4000);
        if (!msg) return;
        try {
          S._shell?.host?.notify?.("info", msg, { source: "guest_tour" });
        } catch {
          /* notify pipe must never break the tour */
        }
      },
      setViewMode: async (mode) => {
        const id = String(mode || "").trim() || "architecture";
        _switchViewMode(id);
        const sel = document.querySelector("#luxon-runtime-toolbar select");
        if (sel) sel.value = id;
      },
      flyToPreset: async (preset) => {
        _flyToPreset(String(preset || "").trim() || "fit");
      },
      openPanel: async (panel) => {
        const id = String(panel || "").trim();
        if (!id) return;
        // Spine-aware: switch stage for re-hosted panels, fall back to toggle.
        if (S._shell?.host?.openDrawer?.(id)) return;
        const btn = document.getElementById(`toggle_${id}`);
        if (btn instanceof HTMLElement) btn.click();
      },
      highlight: async (globalId) => {
        const gid = String(globalId || "").trim();
        if (!gid) return;
        try {
          hooks.highlightByGlobalIds(viewer, [gid]);
        } catch {
          /* highlight is best-effort */
        }
      },
      wait: (ms) =>
        new Promise((resolve) => setTimeout(resolve, Math.max(0, Number(ms) || 0))),
    };
  }

  // ------------------------------------------------------------------
  // First-run coach (guided run). A visible-by-default, non-blocking
  // interactive walkthrough: it points at the real control for each
  // first-run step, waits for the operator's real action (the same
  // event-bus topics the signals probe consumes), and ticks the Help
  // checklist as it goes. Lazy-loaded so it adds ~nothing to the entry
  // chunk; renders no shell surface (a body overlay, like the toasts).
  // (_coachOverlay / _coachRunning are module-scoped — see top of file — so a
  // click that lands before this block runs can't trip a temporal dead zone.)
  // ------------------------------------------------------------------
  function _coachStorage() {
    try {
      return window.localStorage || null;
    } catch {
      return null;
    }
  }

  /** Resolve after the next paint (or a microtask fallback) so freshly-opened
   * panels are laid out before the coach overlay measures the target rect. */
  function _nextFrame() {
    return new Promise((resolve) => {
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => resolve());
      else setTimeout(resolve, 16);
    });
  }

  /** Is a target selector (or list) currently laid out on screen? */
  function _coachTargetVisible(sel) {
    try {
      for (const el of document.querySelectorAll(sel)) {
        const r = el.getBoundingClientRect();
        if (r && (r.width || r.height)) return true;
      }
    } catch {
      /* bad selector → treat as not visible */
    }
    return false;
  }

  /** Coach host: the guest-tour host + the two interactive primitives. */
  function _buildCoachHost(overlay, onStepDone) {
    const base = _buildGuestTourHost();
    const done = typeof onStepDone === "function" ? onStepDone : () => {};
    return {
      ...base,
      spotlight: async (target, opts = {}) => {
        // Switch the spine to the stage that hosts this control first, so a
        // pane-hosted target (e.g. the RCD window / runtime hint in Understand)
        // is on screen and the ring lands on it instead of centering blindly.
        // Harmless in classic mode (sets an atom no spine reads).
        if (opts.spineStage) {
          try {
            _setActiveStage(opts.spineStage);
          } catch {
            /* spine may not be mounted */
          }
        }
        // Surface a drawer-hosted control (classic mode hides every panel
        // behind "More") — but only when it isn't already on screen, so we
        // never dismiss a panel spine has rehosted inline.
        if (opts.openMenuFirst && !_coachTargetVisible(target)) {
          try {
            // Open the SPECIFIC panel the step needs (so the ring lands on its
            // content), not just the generic "More" flyout — whose toggle is
            // then hidden again, leaving the ring on a stale/empty box. Route
            // through the spine-aware opener so a Decide/Issue panel switches
            // its stage even when the step omits an explicit spineStage.
            if (opts.panel) {
              if (!S._shell?.host?.openDrawer?.(opts.panel)) S._drawer?.openPanel?.(opts.panel);
            } else S._drawer?.open?.();
          } catch {
            /* drawer may not be mounted yet */
          }
          // Let the panel mount/lay out before the overlay measures the target.
          await _nextFrame();
        }
        const outcome = await overlay.spotlight(target, opts);
        if (outcome === "next" || outcome === "event") done(opts.stepId);
        return outcome;
      },
      awaitAction: async (topic, opts = {}) => {
        const outcome = await overlay.awaitAction(topic, opts);
        if (outcome === "next" || outcome === "event") done(opts.stepId);
        return outcome;
      },
    };
  }

  /**
   * Start the coached first-run journey. Idempotent while running. Lazy-imports
   * the coach overlay + journey data (entry-chunk safe). Progress is written to
   * the SAME doneIds store the Help checklist reads, and each completed step is
   * announced on the event bus so the checklist re-renders live.
   *
   * @param {{source?: string}} [opts]
   */
  async function _startFirstRunCoach(opts = {}) {
    if (S._coachRunning) return;
    S._coachRunning = true;
    const source = String(opts.source || "coach");
    let completed = 0, total = 0, overlay = null;
    try {
      // Load the coach chunk BEFORE clearing the card/nudge, so a failed import can't strand the user on a blank canvas.
      const [overlayMod, journeyMod] = await Promise.all([
        import("./coach/coach_overlay.js"),
        import("./coach/first_run_journey.js"),
      ]);
      document.getElementById("luxon-first-visit-card")?.remove();
      document.getElementById("luxon-coach-nudge")?.remove();
      const script = journeyMod.buildFirstRunTour();
      total = script.length;
      const storage = _coachStorage();
      overlay = overlayMod.createCoachOverlay({ bus: eventBus });
      S._coachOverlay = overlay;
      const markDone = (stepId) => {
        if (!stepId) return;
        completed += 1;
        try {
          _saveDoneIds(storage, _toggleDoneId(_loadDoneIds(storage), stepId, true));
        } catch {
          /* progress persistence is best-effort */
        }
        try {
          eventBus.publish("coach:step_completed", { stepId, source });
        } catch {
          /* the bus must never break the coach */
        }
      };
      await _runTour(script, _buildCoachHost(overlay, markDone));
      try {
        eventBus.publish("coach:journey_completed", {
          completed,
          total,
          aborted: overlay.isAborted(),
          source,
        });
      } catch {
        /* ignore */
      }
    } catch (e) {
      console.warn("[luxon-coach] guided run failed:", e);
      // Never dead-end: the card/nudge stayed up; surface why so the user can retry.
      if (!overlay) try { S._shell?.host?.notify?.("warning", "The guided run couldn't load just now. Reload to try again, or open \u201cHow AEP AI works\u201d for the written step-by-step.", { source: "coach" }); } catch { /* best-effort */ }
    } finally {
      try {
        overlay?.dispose();
      } catch {
        /* ignore */
      }
      S._coachOverlay = null;
      S._coachRunning = false;
    }
  }

  /**
   * Lazily render the functionality-evaluation scorecard for the live session.
   * Reads `window.__luxonSignals()` (the running summary) unless an explicit
   * summary is passed. Entry-chunk safe (dynamic import); never throws into the
   * caller. Returns the computed grade (or null).
   *
   * @param {object} [summary]
   */
  async function _showFunctionalityScorecard(summary) {
    try {
      const mod = await import("./coach/scorecard.js");
      let s = summary;
      if (!s) {
        try {
          s =
            typeof window !== "undefined" &&
            typeof window.__luxonSignals === "function"
              ? window.__luxonSignals()
              : null;
        } catch {
          s = null;
        }
      }
      return mod.createScorecardOverlay({}).show(s || {});
    } catch (e) {
      console.warn("[luxon-coach] scorecard failed:", e);
      return null;
    }
  }

  /**
   * Start the deepened *workspace* tour: the full sign-in -> connect -> pull ->
   * open -> docs -> decide -> gates -> ask -> send-back walkthrough. Shares the
   * `_coachRunning` guard + the coach host with the first-run journey, but runs
   * `integration_journey.js` and, on reaching the end, hands the live signals
   * summary to the functionality-evaluation scorecard. Lazy + idempotent.
   *
   * @param {{source?: string}} [opts]
   */
  async function _startIntegrationJourney(opts = {}) {
    if (S._coachRunning) return;
    S._coachRunning = true;
    document.getElementById("luxon-first-visit-card")?.remove();
    document.getElementById("luxon-coach-nudge")?.remove();
    const source = String(opts.source || "workspace_tour");
    let completed = 0;
    let total = 0;
    let aborted = true;
    let overlay = null;
    try {
      const [overlayMod, journeyMod] = await Promise.all([
        import("./coach/coach_overlay.js"),
        import("./coach/integration_journey.js"),
      ]);
      const script = journeyMod.buildIntegrationTour();
      total = script.length;
      const storage = _coachStorage();
      overlay = overlayMod.createCoachOverlay({ bus: eventBus });
      S._coachOverlay = overlay;
      const markDone = (stepId) => {
        if (!stepId) return;
        completed += 1;
        try {
          _saveDoneIds(storage, _toggleDoneId(_loadDoneIds(storage), stepId, true));
        } catch {
          /* progress persistence is best-effort */
        }
        try {
          eventBus.publish("coach:step_completed", { stepId, source });
        } catch {
          /* the bus must never break the coach */
        }
      };
      await _runTour(script, _buildCoachHost(overlay, markDone));
      aborted = overlay.isAborted();
      try {
        eventBus.publish("coach:journey_completed", {
          completed,
          total,
          aborted,
          source,
        });
      } catch {
        /* ignore */
      }
    } catch (e) {
      console.warn("[luxon-coach] workspace tour failed:", e);
    } finally {
      try {
        overlay?.dispose();
      } catch {
        /* ignore */
      }
      S._coachOverlay = null;
      S._coachRunning = false;
    }
    // The evaluation IS the point of this journey: show it when the operator
    // walks to the end (reaching the last step's Done — even via Skips). Bailing
    // out with Exit suppresses it; the Help "Workspace tour" can re-run, and
    // window.__luxonShowScorecard() surfaces it on demand.
    void completed;
    if (!aborted) {
      await _showFunctionalityScorecard();
    }
  }

  /**
   * Mount the low-key, dismissible "Guided run" nudge on the no-scene landing.
   * Visible by default for a fresh operator, but: suppressed in guest/demo (the
   * curated tour runs there), suppressed once the journey is complete, remembers
   * its own dismissal, and never shows while the welcome card is up (the card
   * already carries the primary "Guided run" button).
   */
  function _mountFirstRunCoachNudge() {
    if (S._guestMode) return;
    if (document.getElementById("luxon-first-visit-card")) return;
    if (document.getElementById("luxon-coach-nudge")) return;
    const storage = _coachStorage();
    try {
      if (storage && storage.getItem(S.COACH_NUDGE_DISMISS_KEY) === "1") return;
    } catch {
      /* storage blocked → just show it */
    }
    try {
      if (_computeGuideProgress(_loadDoneIds(storage)).complete) return;
    } catch {
      /* ignore */
    }
    const host = document.getElementById("xeokit_canvas")?.parentElement;
    if (!host) return;
    const nudge = document.createElement("div");
    nudge.id = "luxon-coach-nudge";
    nudge.setAttribute("role", "note");
    nudge.setAttribute(
      "style",
      "position:absolute;left:16px;bottom:16px;z-index:6;display:flex;align-items:center;gap:8px;max-width:340px;padding:8px 10px;background:var(--lux-surface-raised,#1f232b);border:1px solid var(--lux-move-border,#3d5a78);border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,0.4);color:var(--lux-text-2,#b9c1cc);font-family:system-ui,sans-serif;font-size:var(--lux-fs-xs, 0.8rem);line-height:1.4;pointer-events:auto",
    );
    const text = document.createElement("span");
    text.textContent = "New here? Take the 9-step guided run.";
    const start = document.createElement("button");
    start.type = "button";
    start.textContent = "Guided run";
    start.setAttribute(
      "style",
      "background:var(--lux-move-strong,#2c5fb8);color:var(--lux-move-on,#fff);border:none;border-radius:6px;padding:4px 10px;font:inherit;font-weight:600;cursor:pointer;white-space:nowrap",
    );
    start.addEventListener("click", () => {
      void _startFirstRunCoach({ source: "landing_nudge" });
    });
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "\u00d7";
    close.title = "Dismiss";
    close.setAttribute("aria-label", "Dismiss guided-run nudge");
    close.setAttribute(
      "style",
      "background:transparent;color:#9aa1ad;border:none;font-size:var(--lux-fs-md, 1rem);line-height:1;cursor:pointer;padding:0 2px",
    );
    close.addEventListener("click", () => {
      nudge.remove();
      try {
        storage?.setItem(S.COACH_NUDGE_DISMISS_KEY, "1");
      } catch {
        /* best-effort */
      }
    });
    nudge.append(text, start, close);
    host.appendChild(nudge);
  }

  const xktLoader = new XKTLoaderPlugin(viewer);
  // AE-X3 §4 scale signals — scene-only; keep out of the landing entry.
  const { createSceneScaleTelemetry } = await import("./scene_scale_telemetry.js");
  const scaleTelemetry = createSceneScaleTelemetry({ publish: eventBus.publish });
  const sceneLoadTiming = await import("./scene/scene_load_timing.js"); // NS-225: B5 marks, out of entry
  try { window.__sceneScaleReport = () => scaleTelemetry.report(); } catch { /* headless */ }
  // sceneModel declared above the runtime toolbar mount so the
  // toolbar's _flyToPreset closure shares a single binding.

  /**
   * Load (or switch to) a scene's XKT. Destroys the previous sceneModel
   * before loading the new one so the previous geometry doesn't linger.
   * Per PRD §10.3 [V-3]: picked entity is reset on every switch.
   */
  // Watchdog so a scene that never fires "loaded" or "error" (e.g. a
  // silently stalled CDN fetch) can't leave the operator on a blank
  // canvas indefinitely. Cleared on loaded/error. Tunable for tests.
  let _sceneLoadWatchdog = null;
  let _sceneLoadGen = 0;
  const SCENE_LOAD_TIMEOUT_MS = 25000;

  function _clearSceneLoadWatchdog() {
    if (_sceneLoadWatchdog) {
      try { clearTimeout(_sceneLoadWatchdog); } catch { /* ignore */ }
      _sceneLoadWatchdog = null;
    }
  }

  // Show the recoverable error card. `context` is forwarded to the
  // humanizer in scene_load_error.js. Retry re-attempts the same scene;
  // Back returns the operator to the bid picker (Versions panel) so
  // they are never trapped.
  function _showSceneError(scene, context) {
    _clearSceneLoadWatchdog();
    sceneLoadTiming.cancelSceneLoadMark(scene.sceneId, "xkt");
    showSceneLoadError({
      sceneLabel: scene?.sceneLabel || scene?.sceneId || "",
      context: context || {},
      onRetry: () => loadScene(scene),
      onBack: () => {
        try {
          document.getElementById("toggle_versions")?.click();
        } catch { /* ignore */ }
      },
    });
  }

  function loadScene(scene) {
    const loadGen = ++_sceneLoadGen;
    const url = scene.xktUrl;
    hooks.setStatus(`Loading ${scene.sceneLabel || scene.sceneId || "the 3D model"}…`);
    scaleTelemetry.beginLoad(scene.sceneId);
    sceneLoadTiming.beginSceneLoadMark(scene.sceneId, "xkt");
    hooks.setActiveScene(scene.sceneId);
    // NS-224: federated load; scene_open helper checks the opt-in BEFORE import().
    loadFederatedSceneIfEnabled(S._sceneList, document);
    S._activeScene = scene;
    hooks._updateSceneContextBar(S._activeScene, S._sceneList);
    // S12 c3 — activate the (previously reserved) scene-switch signal so the
    // Scene box re-fetches its summary immediately instead of on its 60 s poll.
    try {
      eventBus.publish("scene:changed", {
        sceneId: String(scene.sceneId || ""),
        filename: String(scene.filename || ""),
      });
    } catch {
      /* signal is best-effort */
    }
    // New attempt = clean "loading" state: clear stale error card + watchdog.
    clearSceneLoadError();
    _clearSceneLoadWatchdog();
    // Reset pick state -- IDs across scenes are not comparable.
    S.pickedEntity.id = "";
    S.pickedEntity.name = "";
    S.pickedEntity.globalId = "";
    S.pickedEntity.controllingDrawing = "";
    S._globalIdLookup = null;
    hooks.setPick("");
    // Destroy the previous sceneModel (if any) so memory + scene-graph
    // don't accumulate across scene switches.
    if (sceneModel) {
      try {
        sceneModel.destroy();
      } catch {
        /* ignore */
      }
      sceneModel = null;
    }
    try {
      sceneModel = xktLoader.load({
        id: `luxonCoordination-${scene.sceneId}-${Date.now()}`,
        src: url,
        edges: true,
        // Per-entity offsets power the toolbar's Explode tool.
        entityOffsetsEnabled: true,
      });
    } catch (e) {
      const detail = e instanceof Error ? e.message : String(e);
      hooks.setStatus(`XKT load failed: ${detail}`);
      // Visible, recoverable — not a console-only dead-end.
      _showSceneError(scene, { kind: "unknown", detail });
      return;
    }
    S.resolvedXktUrl = url;
    if (S.rawHighlight) {
      hooks.applyHighlight(viewer, sceneModel, S.rawHighlight);
    }
    // Arm the watchdog: if neither loaded nor error fires in time, the
    // operator gets a "taking too long" card with Retry/Back.
    _sceneLoadWatchdog = setTimeout(() => {
      if (loadGen !== _sceneLoadGen) return;
      // Only fire if this is still the active scene and it hasn't loaded.
      if (S._activeScene?.sceneId === scene.sceneId && !sceneModel?.loaded) {
        _showSceneError(scene, { kind: "timeout" });
      }
    }, SCENE_LOAD_TIMEOUT_MS);
    // xeokit SceneModel emits "error" when the XKT can't be fetched or
    // parsed. Without this handler the failure was invisible.
    sceneModel.on("error", (err) => {
      if (loadGen !== _sceneLoadGen) return;
      _clearSceneLoadWatchdog();
      const detail = err instanceof Error ? err.message : String(err || "");
      hooks.setStatus(`XKT load error: ${detail}`);
      import("./xkt_load_error.js").then((m) => m.xktErrorContext(detail, url)) // J7: 403/404/network, like glTF
        .then((ctx) => loadGen === _sceneLoadGen && _showSceneError(scene, ctx), () => _showSceneError(scene, { kind: "unknown", detail }));
    });
    sceneModel.on("loaded", () => {
      if (loadGen !== _sceneLoadGen) return;
      _clearSceneLoadWatchdog();
      clearSceneLoadError();
      markGeometryReady();
      const loadRec = scaleTelemetry.endLoad(scene.sceneId);
      hooks.rebuildGlobalIdLookupAfterLoad(viewer);
      sceneLoadTiming.endSceneLoadMark(scene.sceneId, "xkt", { globalIds: S._globalIdLookup?.gidToEntity?.size ?? 0 });
      hooks.setStatus(`Loaded ${scene.sceneLabel || scene.sceneId || "the 3D model"}.`);
      console.info("[luxon-xeokit] scene=%s load_ms=%s globalIds=%s", scene.sceneId,
        loadRec ? loadRec.load_ms : Math.round(performance.now() - t0), S._globalIdLookup?.gidToEntity?.size ?? 0);
      try {
        viewer.cameraFlight.flyTo(sceneModel);
      } catch {
        /* ignore */
      }
      // S7-2b: refresh the routing overlay against the freshly built
      // _globalIdLookup. No-op when the URL flag is off.
      void _applyRoutingOverlayFromManifest();
    });
  }

  // One-shot wiring that survives scene switches: section toggle + click pick,
  // BOQ / scope row-click highlight (uses viewer.scene which always reflects
  // the active sceneModel).
  hooks.setupPickHandlerOnce(viewer);
  void Promise.all([boqPreviewPromise, scopePreviewPromise]).then(() => {
    hooks.wireRowHighlightForColumn(viewer, null, S.boqTable, "ifc_global_id");
    hooks.wireRowHighlightForColumn(viewer, null, S.scopeTable, "ifc_global_id");
    // AE-S2 (G3): BOQ rows typically don't carry `ifc_global_id` --
    // the join lives in scope_matrix.csv. Wire a second click handler
    // that resolves the GlobalId by boq_line_id through the scope
    // preview rows so the highlight works even on raw BOQ tables.
    // Safe on empty bids: the lookup is empty and the handler reports
    // "no linked IFC" via the pick line instead of guessing.
    wireBoqRowHighlightViaScope({
      tableEl: S.boqTable,
      getScopeRows: () => S._scopePreviewRows,
      highlightFn: (gid) => hooks.highlightByGlobalIds(viewer, [gid]),
      onPick: (msg) => {
        if (msg && msg.length > 0 && !msg.startsWith("BOQ ")) {
          hooks.setPick(`${hooks.formatPickTraceability(viewer, msg, msg)} · BOQ`);
        } else if (msg) {
          hooks.setPick(msg);
        }
      },
    });
  });

  // Discover scenes from the manifest. For ?xkt= without a manifest, fall
  // back to a one-scene list so the picker code path is uniform.
  const scenes = S.manifestData
    ? hooks.readScenesFromManifest(S.manifestData)
    : [{ sceneId: "scene-1", sceneLabel: "Scene 1", xktUrl }];
  S._sceneList = scenes.slice();
  const deviceCeilings = await import("./scene/device_ceilings.js"); // NS-226: ceilings, out of entry
  const opening = planSceneOpen(scenes, xktUrl, window.location.search);
  // NS-226: phone/tablet ceilings pick the coarsest scene and defer the rest by name.
  const ceiling = deviceCeilings.applyDeviceCeiling({ scenes, opening, requestedUrl: xktUrl, search: window.location.search });
  mountScenePicker(scenes, ceiling.scene.sceneId, (scene) => loadScene(scene));
  if (ceiling.ask) mountSceneLoadAsk(ceiling.scene, loadScene);
  else loadScene(ceiling.scene);
  if (ceiling.deferred.length) deviceCeilings.mountOverCeilingNotice({ deferred: ceiling.deferred, deviceClass: ceiling.deviceClass, onLoad: loadScene });
  if (S.rawGltf) {
    try {
      const gltfUrl = hooks.validateHttpUrl(S.rawGltf);
      const gltfLoader = new GLTFLoaderPlugin(viewer);
      gltfLoader.load({ id: "luxonGltf", src: gltfUrl });
    } catch (e) {
      hooks.setStatus(`${S.statusEl.textContent} | glTF: ${e instanceof Error ? e.message : e}`);
    }
  }

  // STEP -> glTF preview (AE-F2 renderer wiring). Resolve a picked element's
  // IfcGlobalId to its published glTF (step_preview_index.json) and render it
  // via GLTFLoaderPlugin. Silent when no preview is registered -- which is the
  // common case until the OCC STEP->glTF converter runs on the publish runner
  // -- so picking behaviour is unchanged today and lights up once previews
  // exist. Exposed on window for deep-links + automation; a `?stepPreview=
  // <IfcGlobalId>` query param renders one preview straight away.
  void import("./step_preview_render.js")
    .then(({ createStepPreviewController }) => {
      S._stepPreview = createStepPreviewController({
        viewer,
        GLTFLoaderPlugin,
        manifest: S.manifestData,
        fetch: (u) => fetchWithDeadline(hooks.validateHttpUrl(u)),
        log: (m) => {
          try {
            if (typeof console !== "undefined" && console.debug) console.debug(m);
          } catch {}
        },
      });
      if (typeof window !== "undefined") window.luxonStepPreview = S._stepPreview;
      const _deepLinkGid = (S.params.get("stepPreview") || "").trim();
      if (_deepLinkGid) {
        S._stepPreview.previewByGlobalId(_deepLinkGid).catch(() => {});
      }
    })
    .catch(() => {
      /* preview is advisory; never block the viewer boot */
    });
}

function _openWorkspaceSession() {
  try {
    const session = openWorkspaceSession({
      mint: () => fromEntraAccount(getActiveAccount()) || fromSoftIdentity(readSoftIdentity()),
    });
    if (!session) return null;
    try {
      if (S._shell && S._shell.host) S._shell.host.workspaceSession = session;
    } catch {
      /* host stash is advisory */
    }
    try {
      eventBus.publish("workspace:session_open", {
        subjectUpn: session.subjectUpn,
        workspaceId: session.workspaceId,
        kind: session.kind,
      });
    } catch {
      /* the bus must never break boot */
    }
    return session;
  } catch {
    return null;
  }
}

hooks._openWorkspaceSession = _openWorkspaceSession;
hooks._ensureOrchestratorSseSubscription = _ensureOrchestratorSseSubscription;
hooks._fetchCostingHintsIndex = _fetchCostingHintsIndex;
hooks._fetchDocControlIndex = _fetchDocControlIndex;
hooks._fetchLiveOrchestratorRun = _fetchLiveOrchestratorRun;
hooks._fetchOrchestratorProfileMap = _fetchOrchestratorProfileMap;
hooks._fetchOrchestratorRunTray = _fetchOrchestratorRunTray;
hooks._fetchPrincipal = _fetchPrincipal;
hooks._fetchTextSafe = _fetchTextSafe;
hooks._fetchWorkspaceSession = _fetchWorkspaceSession;
hooks._loadXeokitSdk = _loadXeokitSdk;
hooks._orchestratorExecuteLanes = _orchestratorExecuteLanes;
hooks.loadCsvTablePreview = loadCsvTablePreview;
hooks.mountScenePicker = mountScenePicker;
hooks.probeDownloadable = probeDownloadable;
hooks.resolveXktAndManifest = resolveXktAndManifest;
hooks.verifyManifestSignature = verifyManifestSignature;
hooks.main = main;

void (async () => {
  await Promise.all([
    import("./viewer_main_read.js"),
    import("./viewer_main_boq.js"),
    import("./viewer_main_orchestrator.js"),
  ]);
  startViewerColdBoot({
    guestMode: S._guestMode,
    main,
    setStatus: hooks.setStatus,
    mountAuthIndicator,
    bootstrapOnboarding,
  });
})();
