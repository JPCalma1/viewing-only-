import { S } from "./viewer_main_state.js";
import { hooks } from "./viewer_main_hooks.js";
import { geometryUrlInScope } from "./geometry_scope.js";
import { manifestScopePrefix } from "./geometry_scope.js";
import { scopedArtifactUrl } from "./geometry_scope.js";
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";
import { resolveShellChoice } from "./shell_pref.js";
import { SHELL_SPINE } from "./shell_pref.js";
import { SHELL_CLASSIC } from "./shell_pref.js";
import { SHELL_STORAGE_KEY } from "./shell_pref.js";
import { SHELL_COHORT_KEY } from "./shell_pref.js";
import { SHELL_LAYOUT_KEY } from "./shell_pref.js";
import { LAYOUT_PANES } from "./shell_pref.js";
import { resolveLayoutChoice } from "./shell_pref.js";
import { parseSpacesPrefix } from "./lib/spaces_prefix.js";
import { getGatewayConfig } from "./gateway_settings.js";
import { getSpacesPublicBase } from "./gateway_settings.js";
import { markPickHighlight } from "./scene/scene_load_timing.js";
import { reprimePickEntityIndex } from "./open_manifest_bridge.js";

export async function _ensureLandingObject() {
  if (!_mountLandingObjectFn) {
    ({ mountLandingObject: _mountLandingObjectFn } = await import(
      "./landing_object.js"
    ));
  }
  return _mountLandingObjectFn;
}

export function _forwardStatusLine(channel, text) {
  try {
    const t = String(text || "").trim();
    if (!t) return;
    const now = Date.now();
    const last = S._statusBridge[channel];
    if (t === last.text && now - last.at < 4000) return;
    S._statusBridge[channel] = { text: t, at: now };
    S._shell?.host?.notify?.("info", t, { source: channel });
  } catch {
    /* bridge is best-effort */
  }
}

export function setStatus(text) {
  try {
    if (text && typeof console !== "undefined" && console.debug) {
      console.debug("[luxon status]", text);
    }
  } catch {}
  _forwardStatusLine("status", text);
}

export function setPick(text) {
  try {
    if (text && typeof console !== "undefined" && console.debug) {
      console.debug("[luxon pick]", text);
    }
  } catch {}
  _forwardStatusLine("pick", text);
}

export function _sortJson(value) {
  if (Array.isArray(value)) return value.map((v) => _sortJson(v));
  if (value && typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value).sort()) {
      out[key] = _sortJson(value[key]);
    }
    return out;
  }
  return value;
}

export function _canonicalManifestPayload(manifest) {
  const clean = { ...(manifest || {}) };
  delete clean.manifest_signature;
  return JSON.stringify(_sortJson(clean));
}

export function _b64ToBytes(b64) {
  const bin = atob(String(b64 || ""));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function _pemToSpkiBytes(pem) {
  const b64 = String(pem || "")
    .replace(/-----BEGIN PUBLIC KEY-----/g, "")
    .replace(/-----END PUBLIC KEY-----/g, "")
    .replace(/\s+/g, "");
  return _b64ToBytes(b64);
}

export function _mountSignatureBadge(status, signer) {
  // The legacy toolbar (#toolbar) is gone; re-home the manifest signature
  // badge into the identity header where it belongs (falls back to the
  // header shell region). No-op if neither is mounted yet.
  const host =
    document.querySelector(".id-header-root") ||
    document.querySelector('[data-shell-region="header"]') ||
    document.querySelector('[data-shell-region="identity"]');
  if (!host) return;
  let badge = document.getElementById("manifest_signature_badge");
  if (!badge) {
    badge = document.createElement("span");
    badge.id = "manifest_signature_badge";
    badge.style.cssText =
      "font-size:var(--lux-fs-xs, 0.8rem);border-radius:999px;padding:2px 7px;border:1px solid;" +
      "white-space:nowrap";
    host.appendChild(badge);
  }
  const ok = status === "ok";
  badge.textContent = ok ? `signed by ${signer || "manifest key"}` : "signature failed";
  badge.style.color = ok ? "var(--lux-go-fg, #8fd9a6)" : "var(--lux-act-fg, #ff8a8a)";
  badge.style.borderColor = ok
    ? "var(--lux-go-border, #2f6b44)"
    : "var(--lux-act-border, #7a3333)";
  badge.style.background = ok ? "var(--lux-go-bg, #1f3a2a)" : "var(--lux-act-bg, #3f1f1f)";
}

export function _roleIndex(role) {
  return S._ROLE_ORDER.indexOf(String(role || "").toLowerCase());
}

export function _activeProjectSlug() {
  // Prod prefixes are luxon/<project>/<bid>/… — never treat "luxon" as the project.
  return parseSpacesPrefix(S.manifestData?.viewer?.spacesKeyPrefix).project;
}

export function hasRole(role, projectSlug) {
  if (!S.viewerPrincipal) return true;
  if (!S.viewerPrincipal.acl_configured) return true;
  const wanted = _roleIndex(role);
  if (wanted < 0) return true;
  // Phase 32 G2: who may approve follows the project's stage — /v1/me lists the projects the server
  // will accept an Approve on, so the button shows exactly there (the server still checks every click).
  const approveOn = S.viewerPrincipal.approve_on;
  if (String(role).toLowerCase() === "approver" && Array.isArray(approveOn) && !hasRoleGlobalAdmin()) {
    const slug = projectSlug != null ? String(projectSlug || "") : _activeProjectSlug();
    if (slug) return approveOn.includes(slug);
  }
  for (const g of S.viewerPrincipal.roles_global || []) {
    if (_roleIndex(g) >= wanted) return true;
  }
  const slug = projectSlug != null ? String(projectSlug || "") : _activeProjectSlug();
  for (const pa of S.viewerPrincipal.project_access || []) {
    const paSlug = String(pa.project_slug || pa.slug || "");
    if (slug && paSlug !== slug) continue;
    if (!slug && !paSlug) continue;
    for (const r of pa.roles || []) {
      if (_roleIndex(r) >= wanted) return true;
    }
  }
  return false;
}

function hasRoleGlobalAdmin() {
  return (S.viewerPrincipal?.roles_global || []).some((g) => String(g).toLowerCase() === "admin");
}

export function _resolveShell() {
  if (S._resolvedShellCache) return S._resolvedShellCache;
  let urlShell = null;
  try {
    urlShell = new URL(window.location.href).searchParams.get("shell");
  } catch {
    urlShell = null;
  }
  let stored = null;
  let cohortKey = "";
  try {
    const ls = window.localStorage;
    stored = ls ? ls.getItem(SHELL_STORAGE_KEY) : null;
    cohortKey = (ls && ls.getItem(SHELL_COHORT_KEY)) || "";
    if (ls && !cohortKey) {
      cohortKey = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      ls.setItem(SHELL_COHORT_KEY, cohortKey);
    }
  } catch {
    /* private mode / disabled storage → rollout falls back to classic */
  }
  const choice = resolveShellChoice({ urlShell, stored, cohortKey });
  if (choice.persist) {
    try {
      window.localStorage?.setItem(SHELL_STORAGE_KEY, choice.shell);
    } catch {
      /* persistence is best-effort */
    }
  }
  S._resolvedShellCache = choice;
  _applyShellLayout(urlShell, choice.shell);
  return choice;
}

/**
 * THREE_PANE_LAYOUT.md phase 1: the saved spine layout. `?shell=panes` sets it, any other explicit
 * shell clears it. The layout leaf loads lazily and sets its stylesheet and attribute together; if it
 * cannot load, the choice is cleared and spine stays (pre-mortem P8).
 */
function _applyShellLayout(urlShell, shell) {
  let storedLayout = null;
  try {
    storedLayout = window.localStorage?.getItem(SHELL_LAYOUT_KEY) ?? null;
  } catch {
    /* storage blocked: no saved layout */
  }
  const layout = resolveLayoutChoice({ urlShell, storedLayout });
  try {
    if (layout.persist === "set") window.localStorage?.setItem(SHELL_LAYOUT_KEY, layout.layout);
    if (layout.persist === "clear") window.localStorage?.removeItem(SHELL_LAYOUT_KEY);
  } catch {
    /* persistence is best-effort */
  }
  if (shell !== SHELL_SPINE || layout.layout !== LAYOUT_PANES) return;
  void import("./panes_layout.js")
    .then((m) => m.installPanesLayout(document))
    .catch(() => {
      try {
        window.localStorage?.removeItem(SHELL_LAYOUT_KEY);
      } catch {
        /* best-effort */
      }
    });
}

export function _spineShellRequested() {
  return _resolveShell().shell === SHELL_SPINE;
}

export function _exitSpineToClassic() {
  try {
    window.localStorage?.setItem(SHELL_STORAGE_KEY, SHELL_CLASSIC);
    window.localStorage?.removeItem(SHELL_LAYOUT_KEY);
  } catch {
    /* best-effort */
  }
  try {
    const u = new URL(window.location.href);
    u.searchParams.delete("shell");
    window.location.assign(u.toString());
  } catch {
    try {
      window.location.reload();
    } catch {
      /* nothing more we can do */
    }
  }
}

export function _applyPanelRbac() {
  // Read-heavy panels stay reachable for viewers; their mutation controls are
  // shaped client-side and enforced by the gateway. Admin-only control panels
  // remain hidden here.
  const aclOn = Boolean(S.viewerPrincipal && S.viewerPrincipal.acl_configured);
  const toggleWithdrawBtn = document.getElementById("toggle_withdraw");
  const toggleStepDecisionsBtn = document.getElementById(
    "toggle_step_decisions",
  );
  const isAdmin = hasRole("admin");
  const toggleVendorLinksBtn = document.getElementById("toggle_vendor_links");
  if (toggleWithdrawBtn) {
    toggleWithdrawBtn.classList.remove("ea-hidden");
    toggleWithdrawBtn.style.display = "";
  }
  if (toggleStepDecisionsBtn) {
    toggleStepDecisionsBtn.classList.remove("ea-hidden");
    toggleStepDecisionsBtn.style.display = "";
  }
  if (toggleVendorLinksBtn) {
    // Vendor Links is admin-only when ACL is on ("admin vendor control");
    // back-compat shared-bearer mode keeps it visible for the live deployment.
    if (!aclOn || isAdmin) {
      toggleVendorLinksBtn.classList.remove("ea-hidden");
      toggleVendorLinksBtn.style.display = "";
    } else {
      toggleVendorLinksBtn.style.display = "none";
    }
  }
}

export function _addToWithdrawTray(req) {
  if (!S.withdrawPanel) return;
  if (!hasRole("operator")) return;
  const handle = S._drawer?.handles?.withdraw?.current;
  if (!handle) return;
  // Drawer click semantics keep one legacy panel visible at a time
  // (see drawer.js capture-phase listener). Programmatic opens from
  // cross-panel callbacks just toggle the withdraw panel's class.
  S.withdrawPanel.classList.add("visible");
  handle.open?.();
  void handle.addToTray?.(req);
}

export function _normalizeGlobalIdKey(gid) {
  return String(gid || "").trim();
}

export function _extractGlobalIdFromMetaObject(meta, entityId) {
  if (!meta || typeof meta !== "object") {
    const id = String(entityId || "").trim();
    return S._IFC_GLOBAL_ID_RE.test(id) ? id : "";
  }
  const direct = [
    meta.globalId,
    meta.GlobalId,
    meta.externalId,
    meta.ExternalId,
    entityId,
  ];
  for (const c of direct) {
    const s = String(c || "").trim();
    if (S._IFC_GLOBAL_ID_RE.test(s)) return s;
  }
  const attrs = meta.attributes || meta.Attributes || meta.properties || {};
  if (attrs && typeof attrs === "object") {
    for (const key of ["GlobalId", "globalId", "IfcGloballyUniqueId", "global_id"]) {
      const v = attrs[key];
      const s = String(v || "").trim();
      if (S._IFC_GLOBAL_ID_RE.test(s)) return s;
    }
  }
  return "";
}

export function buildGlobalIdLookupFromMetaScene(viewer) {
  const gidToEntity = new Map();
  const entityToGid = new Map();
  const metaObjects = viewer?.metaScene?.metaObjects || {};
  for (const [entityId, meta] of Object.entries(metaObjects)) {
    const gid = _extractGlobalIdFromMetaObject(meta, entityId);
    if (!gid) continue;
    const key = _normalizeGlobalIdKey(gid);
    gidToEntity.set(key, entityId);
    gidToEntity.set(key.toUpperCase(), entityId);
    entityToGid.set(entityId, key);
  }
  return { gidToEntity, entityToGid };
}

export function resolveGlobalIdsToEntityIds(viewer, globalIds) {
  const lookup = S._globalIdLookup || buildGlobalIdLookupFromMetaScene(viewer);
  return globalIds.map((raw) => {
    const gid = _normalizeGlobalIdKey(raw);
    if (!gid) return raw;
    return (
      lookup.gidToEntity.get(gid) ||
      lookup.gidToEntity.get(gid.toUpperCase()) ||
      gid
    );
  });
}

export function highlightByGlobalIds(viewer, globalIds) {
  if (!viewer || !globalIds.length) return false;
  const entityIds = resolveGlobalIdsToEntityIds(viewer, globalIds);
  try {
    viewer.scene.setObjectsHighlighted(entityIds, true);
    return true;
  } catch {
    return false;
  }
}

export function findScopeTraceForGlobalId(globalId) {
  const gid = _normalizeGlobalIdKey(globalId);
  if (!gid || !S._scopePreviewRows.length) {
    return null;
  }
  const matches = S._scopePreviewRows.filter(
    (r) => _normalizeGlobalIdKey(r.ifc_global_id) === gid,
  );
  if (!matches.length) return null;
  const primary =
    matches.find((r) => String(r.is_primary_candidate || "").toLowerCase() === "true") ||
    matches[0];
  const linked = String(primary.linked_plan_doc_ids || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    boqLineId: String(primary.boq_line_id || ""),
    description: String(primary.description || ""),
    controllingDrawing: linked[0] || "",
    confidence: String(primary.confidence || ""),
    reviewStatus: String(primary.review_status || ""),
  };
}

export function highlightMatchingTableRows(tableEl, colName, globalId) {
  if (!tableEl || !globalId) return;
  const ths = tableEl.querySelectorAll("thead th");
  const headers = Array.from(ths).map((th) => th.textContent.trim().toLowerCase());
  const idx = headers.indexOf(String(colName || "").toLowerCase());
  if (idx < 0) return;
  const tbody = tableEl.querySelector("tbody");
  if (!tbody) return;
  const gid = _normalizeGlobalIdKey(globalId);
  let firstMatch = null;
  for (const tr of tbody.rows) {
    tr.classList.remove("row-pick-match");
    const cell = tr.cells[idx];
    const rowGid = _normalizeGlobalIdKey(cell?.textContent || "");
    if (rowGid && rowGid === gid) {
      tr.classList.add("row-pick-match");
      if (!firstMatch) firstMatch = tr;
    }
  }
  if (firstMatch) {
    scrollIntoViewRespectingMotion(firstMatch, { block: "nearest" });
  }
}

export function formatPickTraceability(viewer, entityId, globalId) {
  const sceneId = String(S._activeScene?.sceneId || "");
  const computeRunId = String(S.manifestData?.viewer?.computeRunId || "");
  const trace = findScopeTraceForGlobalId(globalId);
  S.pickedEntity.controllingDrawing = trace?.controllingDrawing || "";
  const parts = [];
  if (sceneId) parts.push(`scene=${sceneId}`);
  if (globalId) parts.push(`IFC GlobalId=${globalId}`);
  if (entityId && entityId !== globalId) parts.push(`entity=${entityId}`);
  if (trace?.controllingDrawing) {
    parts.push(`drawing=${trace.controllingDrawing}`);
  } else if (trace?.boqLineId) {
    parts.push(`boq=${trace.boqLineId}`);
  }
  if (computeRunId) parts.push(`run=${computeRunId}`);
  return parts.join(" · ");
}

export function rebuildGlobalIdLookupAfterLoad(viewer) {
  S._globalIdLookup = buildGlobalIdLookupFromMetaScene(viewer);
  // H6 NS-11: the scene has objects now — re-prime the pick entity index. The
  // setOpenManifest prime ran before the scene loaded; the index cache keys on
  // the scene object count, so this rebuilds. Opt-in off: reprime is a no-op.
  reprimePickEntityIndex();
}

export function validateHttpUrl(s) {
  const raw = String(s || "").trim();
  if (!raw) throw new Error("URL required");
  const base =
    typeof window !== "undefined" && window.location?.href
      ? window.location.href
      : "http://localhost/";
  const u =
    /^[a-z][a-z0-9+.-]*:/i.test(raw) ? new URL(raw) : new URL(raw, base);
  if (u.protocol !== "https:" && u.protocol !== "http:") {
    throw new Error("URL must be http or https");
  }
  return u.href;
}

export function assetHostOpts() {
  const exact = [];
  try {
    if (typeof window !== "undefined" && window.location?.hostname) {
      exact.push(window.location.hostname);
    }
  } catch {
    /* ignore */
  }
  try {
    exact.push(new URL(getSpacesPublicBase()).hostname);
  } catch {
    /* ignore */
  }
  try {
    const cfg = getGatewayConfig();
    if (cfg?.gatewayUrl) exact.push(new URL(cfg.gatewayUrl).hostname);
  } catch {
    /* ignore */
  }
  try {
    exact.push(...parseHostList(import.meta.env?.VITE_ALLOWED_ASSET_HOSTS));
  } catch {
    /* ignore */
  }
  return { exact };
}

export function readScenesFromManifest(manifest) {
  const v = manifest?.viewer;
  if (!v) return [];
  if (Array.isArray(v.scenes) && v.scenes.length) {
    return v.scenes
      .filter((s) => s && typeof s.xktUrl === "string" && s.xktUrl && geometryUrlInScope(s.xktUrl, manifestScopePrefix(manifest)))
      .map((s, i) => ({
        sceneId: String(s.sceneId || `scene-${i + 1}`),
        sceneLabel: String(s.sceneLabel || s.sceneId || `Scene ${i + 1}`),
        xktUrl: String(s.xktUrl),
        ...(s.ifcUrl ? { ifcUrl: String(s.ifcUrl) } : {}),
        ...(s.globalIdSidecarUrl
          ? { globalIdSidecarUrl: String(s.globalIdSidecarUrl) }
          : {}),
        ...(s.xktBytes ? { xktBytes: String(s.xktBytes) } : {}),
        ...(s.productCount ? { productCount: String(s.productCount) } : {}),
        // NS-224 audit 11-09 (B8): the federated plan reads the rows the
        // caller already has; pass registry fields through when present.
        ...(s.sha ? { sha: String(s.sha) } : {}),
        ...(s.role ? { role: String(s.role) } : {}),
        ...(s.registration ? { registration: String(s.registration) } : {}),
        ...(s.transform && typeof s.transform === "object" ? { transform: s.transform } : {}),
        ...(s.units ? { units: String(s.units) } : {}),
        ...(s.placed !== undefined ? { placed: s.placed === true } : {}),
        ...(s.component_key ? { component_key: String(s.component_key) } : {}),
        ...(s.vendor !== undefined ? { vendor: s.vendor === true } : {}),
      }));
  }
  // v1.0 / v1.1 shim: derive a scenes list from primaryXktUrls so older
  // publishes still light up the scene picker (with one entry).
  const urls = Array.isArray(v.primaryXktUrls) ? v.primaryXktUrls : [];
  return urls.filter((url) => url && geometryUrlInScope(url, manifestScopePrefix(manifest))).map((url, i) => {
    const tail = String(url).split("/").pop() || `scene-${i + 1}`;
    const stem = tail.replace(/\.xkt$/i, "");
    return {
      sceneId: stem || `scene-${i + 1}`,
      sceneLabel: humanizeStem(stem) || `Scene ${i + 1}`,
      xktUrl: String(url),
    };
  });
}

export function humanizeStem(stem) {
  if (!stem) return "";
  return stem
    .replace(/[-_]+/g, " ")
    .trim()
    .split(/\s+/)
    .map((p) => (p ? p[0].toUpperCase() + p.slice(1) : ""))
    .join(" ");
}

export function sortScenesForPicker(scenes, sortMode) {
  if (!Array.isArray(scenes)) return [];
  if (sortMode !== "alpha") return scenes.slice();
  return scenes
    .map((scene, idx) => ({ scene, idx }))
    .sort((a, b) => {
      const aLabel = String(a.scene?.sceneLabel || a.scene?.sceneId || "");
      const bLabel = String(b.scene?.sceneLabel || b.scene?.sceneId || "");
      const byLabel = aLabel.localeCompare(bLabel, undefined, {
        sensitivity: "base",
        numeric: true,
      });
      return byLabel || a.idx - b.idx;
    })
    .map((x) => x.scene);
}

export function _ensureSceneContextBar() {
  let elBar = document.getElementById("scene_context_bar");
  if (elBar) return elBar;
  elBar = document.createElement("div");
  elBar.id = "scene_context_bar";
  elBar.className = "scene-context-bar";
  document.body.appendChild(elBar);
  return elBar;
}

export function _updateSceneContextBar(scene, scenes) {
  const bar = _ensureSceneContextBar();
  if (!scene || !Array.isArray(scenes) || !scenes.length) {
    bar.textContent = "";
    return;
  }
  const sorted = sortScenesForPicker(scenes, S._sceneSortMode);
  const idx = Math.max(
    0,
    sorted.findIndex((s) => String(s.sceneId || "") === String(scene.sceneId || "")),
  );
  // S11-6 (UI surface inventory §3/§5): the release gate is owned by the
  // DFMA badge strip and mirrored on the spine posture pill. The scene
  // context bar no longer duplicates gate or reuse (posture owns reuse).
  bar.textContent =
    `Scene: ${String(scene.sceneLabel || scene.sceneId || "Scene")} (${String(scene.sceneId || "")})` +
    ` | View mode: IFC coordination shell` +
    ` | Scene ${idx + 1} of ${sorted.length}` +
    ` | Sorted by: ${S._sceneSortMode === "alpha" ? "scene label A-Z" : "publish order"}`;
}

export function artifactInBid(url) {
  return scopedArtifactUrl(url, S.manifestData);
}

export function liLink(label, href) {
  const scoped = scopedArtifactUrl(href, S.manifestData);
  if (!scoped) return document.createDocumentFragment();
  const li = document.createElement("li");
  const a = document.createElement("a");
  a.href = scoped;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.textContent = label;
  li.appendChild(a);
  return li;
}

export function populateDataPanel() {
  S.linksList.innerHTML = "";
  S.csvList.innerHTML = "";
  const v = S.manifestData?.viewer;
  if (v?.stepDownloadUrls?.length) {
    for (const row of v.stepDownloadUrls) {
      if (row.href && row.relPath) {
        let label = row.relPath;
        if (row.ifcGlobalId) {
          label = `${row.relPath} (IFC ${row.ifcGlobalId})`;
        }
        S.linksList.appendChild(liLink(label, row.href));
      }
    }
  } else {
    S.linksList.appendChild(document.createElement("li")).textContent = "(no STEP with public HTTPS URLs)";
  }

  if (v?.outputArtifacts) {
    const o = v.outputArtifacts;
    if (o.luxonRunCatalogCsv) {
      S.csvList.appendChild(
        liLink("luxon_run_catalog.csv (data package index)", o.luxonRunCatalogCsv),
      );
    }
    if (o.pdfPageIndexCsv) {
      S.csvList.appendChild(liLink("pdf_page_index.csv (deep PDF parse)", o.pdfPageIndexCsv));
    }
    if (o.pdfTableRowsCsv) {
      S.csvList.appendChild(
        liLink("pdf_table_rows.csv (cell-level tables, optional)", o.pdfTableRowsCsv),
      );
    }
    if (o.sceneDistributionCsv) {
      S.csvList.appendChild(
        liLink("scene_distribution.csv (IFC scenes + PDF corpus)", o.sceneDistributionCsv),
      );
    }
    if (o.openclawQaSummaryCsv) {
      S.csvList.appendChild(
        liLink("openclaw_qa_summary.csv (droplet QA)", o.openclawQaSummaryCsv),
      );
    }
    if (o.boqLinesCsv) S.csvList.appendChild(liLink("boq_lines.csv", o.boqLinesCsv));
    if (o.scopeMatrixCsv) S.csvList.appendChild(liLink("scope_matrix.csv", o.scopeMatrixCsv));
    if (o.scopeReviewQueueCsv) S.csvList.appendChild(liLink("scope_review_queue.csv (L3 triage)", o.scopeReviewQueueCsv));
    if (o.generalNotesCsv) S.csvList.appendChild(liLink("general_notes.csv (commercial: considerations & qualifications)", o.generalNotesCsv));
    if (o.materialComplianceCsv) S.csvList.appendChild(liLink("material_compliance.csv (commercial: specified vs our material)", o.materialComplianceCsv));
    if (o.specNoteProposalsCsv) S.csvList.appendChild(liLink("spec_note_proposals.csv (proposed notes from spec prose — review only)", o.specNoteProposalsCsv));
    // President's Hill bid-document review lanes (advisory; raw/needs_human — links only, rich panels are a separate sprint).
    for (const [k, label] of [
      ["contractTermsProposalsCsv", "contract_terms_proposals.csv (contract → FIDIC terms — review)"],
      ["scheduleTakeoffProposalsCsv", "schedule_takeoff_proposals.csv (schedules → takeoff — review)"],
      ["sustainabilityComplianceProposalsCsv", "sustainability_compliance_proposals.csv (LEED/WELL — review)"],
      ["rcdBaselineProposalsCsv", "rcd_baseline_proposals.csv (RCD baseline candidate — review)"],
      ["bidDocumentReadinessCsv", "bid_document_readiness.csv (bid-doc extractor roll-up)"],
    ]) {
      if (o[k]) S.csvList.appendChild(liLink(label, o[k]));
    }
    if (o.vendorAccreditationCsv) {
      S.csvList.appendChild(liLink("vendor_accreditation.csv (vendor accreditation tier + validity)", o.vendorAccreditationCsv));
    }
    if (o.vendorProductCatalogCsv) {
      S.csvList.appendChild(liLink("vendor_product_catalog.csv (declared products: price, image-peg, tier)", o.vendorProductCatalogCsv));
    }
    if (o.commercialTermsCsv) {
      S.csvList.appendChild(liLink("commercial_terms.csv (FIDIC Appendix to Tender: priority, retention, damages)", o.commercialTermsCsv));
    }
    if (o.fidicClauseLibraryCsv) {
      S.csvList.appendChild(liLink("fidic_clause_library.csv (FIDIC clause taxonomy reference)", o.fidicClauseLibraryCsv));
    }
    if (o.documentControlCsv) {
      S.csvList.appendChild(liLink("document_control.csv", o.documentControlCsv));
    }
    // Luxos EA artifacts (Phases 0, 2, 3, 4). Links only -- rich panels
    // are a separate sprint. Making them visible here means an estimator
    // can sanity-check the data even before bespoke UI lands.
    if (o.connectionPointsCsv) {
      S.csvList.appendChild(
        liLink("connection_points.csv (MEPF anchors, EA Phase 0)", o.connectionPointsCsv),
      );
    }
    if (o.mepfRoutingCsv) {
      S.csvList.appendChild(
        liLink("mepf_routing.csv (proposed runs between scenes, EA Phase 0)", o.mepfRoutingCsv),
      );
    }
    if (o.scenesCsv) {
      S.csvList.appendChild(liLink("scenes.csv (scene catalog, EA Phase 2)", o.scenesCsv));
    }
    if (o.supportStructureGroupsCsv) {
      S.csvList.appendChild(
        liLink(
          "support_structure_groups.csv (scenes that hold each other up, EA Phase 2)",
          o.supportStructureGroupsCsv,
        ),
      );
    }
    if (o.buildLayersCsv) {
      S.csvList.appendChild(
        liLink("build_layers.csv (L1 base / L2 panel / L3 finish, EA Phase 3)", o.buildLayersCsv),
      );
    }
    if (o.openclawProposalsCsv) {
      S.csvList.appendChild(
        liLink(
          "openclaw_proposals.csv (validated AI proposals + audit trail, EA Phase 4)",
          o.openclawProposalsCsv,
        ),
      );
    }
    if (o.publishOutputVerifyCsv) {
      S.csvList.appendChild(
        liLink(
          "publish_output_verify.csv (final CSV+STEP closeout checks)",
          o.publishOutputVerifyCsv,
        ),
      );
    }
    if (o.transformerReadinessReportCsv) {
      S.csvList.appendChild(
        liLink(
          "transformer_readiness_report.csv (gate metrics export)",
          o.transformerReadinessReportCsv,
        ),
      );
    }
    if (o.syncRunsCsv) {
      S.csvList.appendChild(
        liLink(
          "sync-runs/all.csv (data-plane run log, EA Slice C)",
          o.syncRunsCsv,
        ),
      );
    }
  }
  if (!S.csvList.children.length) {
    S.csvList.appendChild(document.createElement("li")).textContent =
      "(set LUXON_SPACES_PUBLIC_BASE for _outputs/*.csv links in manifest)";
  }
}

export function parseCsvPreview(text, maxRows) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (!lines.length) {
    return { headers: [], rows: [] };
  }
  const headers = lines[0].split(",").map((h) => h.trim().replace(/^"|"$/g, ""));
  const rows = [];
  for (let i = 1; i < lines.length && rows.length < maxRows; i++) {
    const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const row = {};
    headers.forEach((h, j) => {
      row[h] = cols[j] ?? "";
    });
    rows.push(row);
  }
  return { headers, rows };
}

export function wireRowHighlightForColumn(viewer, _sceneModel, tableEl, colName) {
  if (!tableEl || !viewer || !colName) {
    return;
  }
  const ths = tableEl.querySelectorAll("thead th");
  const headers = Array.from(ths).map((th) => th.textContent.trim().toLowerCase());
  const idx = headers.indexOf(colName.toLowerCase());
  if (idx < 0) {
    return;
  }
  const wireKey = `luxonHighlightWired_${colName.toLowerCase()}`;
  if (tableEl.dataset[wireKey]) {
    return;
  }
  tableEl.dataset[wireKey] = "1";
  tableEl.addEventListener("click", (ev) => {
    const tr = ev.target.closest("tbody tr");
    if (!tr || !tableEl.contains(tr)) {
      return;
    }
    const td = tr.cells[idx];
    if (!td) {
      return;
    }
    const gid = (td.textContent || "").trim();
    if (!gid) {
      return;
    }
    // NS-225 B18: BOQ pin → highlight painted (next frame after the highlight).
    const _pinT0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (highlightByGlobalIds(viewer, [gid])) {
      setPick(
        `${formatPickTraceability(viewer, gid, gid)} · tip: ?highlight=${encodeURIComponent(gid)}`,
      );
      try {
        const _raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : (fn) => setTimeout(fn, 0);
        _raf(() => {
          try {
            const _now = typeof performance !== "undefined" ? performance.now() : Date.now();
            markPickHighlight(gid, _now - _pinT0);
          } catch {
            /* timing is best-effort */
          }
        });
      } catch {
        /* timing is best-effort */
      }
    } else {
      setPick(`highlight failed for ${gid} (GlobalId not mapped in active scene)`);
    }
  });
}

export function getBoqSummary() {
  return { ...S._boqState.summary };
}

export function getCostingSummary() {
  return JSON.parse(JSON.stringify(S._boqState.costingSummary));
}

export function _computeBoqSummary(rows) {
  let total = 0;
  let withIfc = 0;
  for (const r of rows) {
    total += 1;
    const gid = String(r.ifc_global_id || "").trim();
    if (gid) withIfc += 1;
  }
  S._boqState.summary = {
    totalLines: total,
    linesWithIfcMatch: withIfc,
    linesWithoutIfcMatch: total - withIfc,
  };
}

export function _sseNotifyMeta(kind, payload) {
  const p = payload && typeof payload === "object" ? payload : {};
  return {
    ...p,
    source: "sse",
    kind,
    actor_subject_hash: String(p.actor_subject_hash || ""),
    principal_subject_hash: String(
      (S.viewerPrincipal && S.viewerPrincipal.subject_hash) || "",
    ),
  };
}

hooks._ensureLandingObject = _ensureLandingObject;
hooks._forwardStatusLine = _forwardStatusLine;
hooks.setStatus = setStatus;
hooks.setPick = setPick;
hooks._sortJson = _sortJson;
hooks._canonicalManifestPayload = _canonicalManifestPayload;
hooks._b64ToBytes = _b64ToBytes;
hooks._pemToSpkiBytes = _pemToSpkiBytes;
hooks._mountSignatureBadge = _mountSignatureBadge;
hooks._roleIndex = _roleIndex;
hooks._activeProjectSlug = _activeProjectSlug;
hooks.hasRole = hasRole;
hooks._resolveShell = _resolveShell;
hooks._spineShellRequested = _spineShellRequested;
hooks._exitSpineToClassic = _exitSpineToClassic;
hooks._applyPanelRbac = _applyPanelRbac;
hooks._addToWithdrawTray = _addToWithdrawTray;
hooks._normalizeGlobalIdKey = _normalizeGlobalIdKey;
hooks._extractGlobalIdFromMetaObject = _extractGlobalIdFromMetaObject;
hooks.buildGlobalIdLookupFromMetaScene = buildGlobalIdLookupFromMetaScene;
hooks.resolveGlobalIdsToEntityIds = resolveGlobalIdsToEntityIds;
hooks.highlightByGlobalIds = highlightByGlobalIds;
hooks.findScopeTraceForGlobalId = findScopeTraceForGlobalId;
hooks.highlightMatchingTableRows = highlightMatchingTableRows;
hooks.formatPickTraceability = formatPickTraceability;
hooks.rebuildGlobalIdLookupAfterLoad = rebuildGlobalIdLookupAfterLoad;
hooks.validateHttpUrl = validateHttpUrl;
hooks.assetHostOpts = assetHostOpts;
hooks.readScenesFromManifest = readScenesFromManifest;
hooks.humanizeStem = humanizeStem;
hooks.sortScenesForPicker = sortScenesForPicker;
hooks._ensureSceneContextBar = _ensureSceneContextBar;
hooks._updateSceneContextBar = _updateSceneContextBar;
hooks.artifactInBid = artifactInBid;
hooks.liLink = liLink;
hooks.populateDataPanel = populateDataPanel;
hooks.parseCsvPreview = parseCsvPreview;
hooks.wireRowHighlightForColumn = wireRowHighlightForColumn;
hooks.getBoqSummary = getBoqSummary;
hooks.getCostingSummary = getCostingSummary;
hooks._computeBoqSummary = _computeBoqSummary;
hooks._sseNotifyMeta = _sseNotifyMeta;
