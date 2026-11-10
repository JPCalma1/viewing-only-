import { S } from "./viewer_main_state.js";
import { hooks } from "./viewer_main_hooks.js";
import { scopedArtifactUrl } from "./geometry_scope.js";
import { httpArtifactUrl, resolveReviewOutputUrl } from "./review_csv_fallback.js";
import { paintBoqCostMatch } from "./boq_strip_pills.js";
import {
  paintBoqProvenanceStatus,
  paintBoqWorkItemStatus,
  readWorkItemUnreadCount,
  workItemStatusUrl,
} from "./boq_strip_pills.js";
import { setDataEmptyHint } from "./data_empty_hints.js";
import { mountScopeTableFilters } from "./scope_table_filters.js";
import { scopeRowMatchesFilter } from "./scope_table_filters.js";
import { buildViewerSseHandlers as _buildViewerSseHandlers } from "./sse_dispatcher.js";
import { optInOn } from "./lib/opt_in.js";
import { createSseDispatcher as _createSseDispatcher } from "./sse_dispatcher.js";
import { friendlyErrorLine } from "./error_messages.js";
import { setRcd as _setRcd } from "./state/stores.js";
import { setPublishedNextActions as _setPublishedNextActions } from "./state/stores.js";
import { bidContext as _bidContextStore } from "./state/stores.js";
import { hostCurrentBid } from "./bid_prefix.js";
import { applyBidContextToHost, ensureHostBidBusMirror, hostSyncHasNoNews } from "./host_bid_sync.js";
import { parseSpacesPrefix } from "./lib/spaces_prefix.js";
import { prefixFromManifestUrl } from "./open_stamps.js";
import { followBidPulse } from "./panel_bid_events.js";
import { setOrchestratorRunIdForPrefix } from "./gateway_settings.js";
import { fetchArtifactText } from "./workspace/artifact_source.js";
import { setOpenBid } from "./state/open_bid.js";
import { selectBidPrefix } from "./state/prefix_selector.js";

// NS-229/H6: as_of_seq.js is lazy — a flag-off page fetches nothing. The
// opt-in is checked inline BEFORE import(); the module caches the seq log.
function _noteAsOfSeqEvent(event) {
  if (!optInOn("as_of_past")) return;
  void import("./scene/as_of_seq.js")
    .then((m) => {
      try {
        m.noteAsOfSeqEvent(event);
      } catch {
        /* feed is best-effort */
      }
    })
    .catch(() => {});
}

export function _consumeSseFrame(frame, cacheKey) {
  const dispatcher = _createSseDispatcher(
    _buildViewerSseHandlers({
      onOrchestratorRun: (payload) => {
        const run = payload && typeof payload === "object" ? payload.run : null;
        if (!run || typeof run !== "object") return;
        if (S._orchestratorSse.cacheKey !== cacheKey) return;
        S.liveOrchestratorRun = run;
        S.liveOrchestratorRunCacheKey = cacheKey;
        // Re-derive the DFMA kernel on every SSE frame so the posture pill,
        // badges, and timeline reflect the run immediately instead of waiting
        // up to ~15s for the next poll (the lag the spine plan calls out).
        // The kernel publishes `dfma:coordination_state_updated`, which the
        // nanostores bridge mirrors into `dfmaState`.
        try {
          _refreshDfmaKernel();
        } catch {
          /* kernel refresh must not break SSE consumer */
        }
        try {
          S.eaPanelHandle?.refreshOrchestratorIfOpen?.();
        } catch {
          /* per-panel refresh must not break SSE consumer */
        }
      },
      onClose: () => {
        S._orchestratorSse.cacheKey = "";
      },
      onProposalLanded: (payload) => {
        // NS-229 audit 11-09 (B9): feed the as-of seq log; rows without a
        // numeric seq are dropped by the module, never guessed.
        _noteAsOfSeqEvent({ seq: payload?.seq, kind: "proposal_landed", payload });
        // EA Proposals card auto-refreshes on the next manifest poll;
        // the toast is what tells the operator "something new arrived".
        const ruleId =
          (payload && typeof payload === "object" && payload.rule_id) || "(rule)";
        S._shell?.host?.notify?.(
          "info",
          `New proposal landed: ${ruleId}`,
          hooks._sseNotifyMeta("proposal_landed", payload),
        );
        try {
          S.eaPanelHandle?.refreshOrchestratorIfOpen?.();
        } catch {
          /* ignore */
        }
      },
      onDecisionRecorded: (payload) => {
        _noteAsOfSeqEvent({ seq: payload?.seq, kind: "decision_recorded", payload });
        const decision =
          (payload && typeof payload === "object" && payload.decision) || "decision";
        const ruleId =
          (payload && typeof payload === "object" && payload.rule_id) || "(rule)";
        S._shell?.host?.notify?.(
          "info",
          `${decision} recorded for ${ruleId}`,
          hooks._sseNotifyMeta("decision_recorded", payload),
        );
        try {
          S.eaPanelHandle?.refreshOrchestratorIfOpen?.();
        } catch {
          /* ignore */
        }
        // S12 c3 — fan the REMOTE decision onto the local bus so the strip,
        // register, timeline and first-run guide tick immediately (the same
        // `decision:row_added` contract local actions publish). Subscribers
        // only refetch, so this cannot loop or re-POST.
        try {
          eventBus.publish("decision:row_added", {
            source: "sse",
            kind: "remote_decision",
            decision,
            rule_id: ruleId,
            at: Date.now(),
          });
        } catch {
          /* fan-out is best-effort */
        }
      },
      onParameterChanged: (payload) => {
        const componentId =
          (payload && typeof payload === "object" && payload.component_id) ||
          "(component)";
        S._shell?.host?.notify?.(
          "info",
          `Parameter changed on ${componentId}`,
          hooks._sseNotifyMeta("parameter_changed", payload),
        );
        // S12 c3 — fan the remote parameter change onto the bus as the same
        // `params:saved` pulse the parameter box publishes locally, so the
        // efficiency hint / co-pilot context / timeline react to peers too.
        try {
          eventBus.publish("params:saved", {
            source: "sse",
            component_id: componentId,
            at: Date.now(),
          });
        } catch {
          /* fan-out is best-effort */
        }
      },
      onVendorStatusChanged: (payload) => {
        const vendorId =
          (payload && typeof payload === "object" && payload.vendor_id) || "(vendor)";
        S._shell?.host?.notify?.(
          "warning",
          `Vendor status changed: ${vendorId}`,
          hooks._sseNotifyMeta("vendor_status_changed", payload),
        );
      },
      onReleaseSignoffRequested: (payload) => {
        S._shell?.host?.notify?.(
          "warning",
          "Release sign-off requested",
          hooks._sseNotifyMeta("release_signoff_requested", payload),
        );
      },
      onReleaseSignoffApproved: (payload) => {
        S._shell?.host?.notify?.(
          "info",
          "Release sign-off approved",
          hooks._sseNotifyMeta("release_signoff_approved", payload),
        );
      },
    }),
  );
  dispatcher(String(frame || ""));
}

export function _ensureOrchestratorPolling() {
  if (S.orchestratorPulse != null) return;
  // N9: no 15 s clock — a bid opening, its server events and the stream's fallback tick read.
  S.orchestratorPulse = followBidPulse({
    getPrefix: () => String(S.manifestData?.viewer?.spacesKeyPrefix || selectBidPrefix()),
    refresh: _runOrchestratorPollCycle,
    refreshOnChange: true,
    onStatus: (value) => { S._runtimeTelemetry.streamLive = value === "live"; },
  });
}

export async function _runOrchestratorPollCycle() {
  const startedAt = Date.now();
  const t0 = performance.now();
  S._runtimeTelemetry.lastPollAttemptAt = startedAt;
  let ok = true;
  let reason;
  try {
    await Promise.all([
      hooks._fetchLiveOrchestratorRun(),
      hooks._fetchOrchestratorRunTray(),
      hooks._fetchWorkspaceSession(),
      hooks._fetchOrchestratorProfileMap(),
    ]);
    // AE-D8: opportunistically subscribe to SSE — non-blocking; the
    // fetch streams in the background and pushes faster-than-15s
    // updates into liveOrchestratorRun. The poll-cycle stays as the
    // fallback so a 501/404/CORS failure simply means we keep
    // long-polling.
    void hooks._ensureOrchestratorSseSubscription();
  } catch (err) {
    ok = false;
    reason = err instanceof Error ? err.message : String(err || "poll cycle threw");
  }
  S._runtimeTelemetry.pollLatencyMs = Math.max(0, Math.round(performance.now() - t0));
  S._runtimeTelemetry.lastPollOk = ok;
  if (ok) {
    S._runtimeTelemetry.lastSuccessfulPollAt = Date.now();
    S._runtimeTelemetry.stale = false;
    S._runtimeTelemetry.staleReason = undefined;
  } else {
    S._runtimeTelemetry.stale = true;
    S._runtimeTelemetry.staleReason = reason || "poll failed";
  }
  try {
    S.eaPanelHandle?.refreshOrchestratorIfOpen?.();
  } catch { /* per-panel refresh must not break telemetry */ }
  hooks._updateSceneContextBar(S._activeScene, S._sceneList);
  _refreshDfmaKernel();
}

function _manifestRunId(rawUrl) {
  const m = /\/_manifests\/([^/?#]+?)(?:\.json)?(?:[?#]|$)/i.exec(String(rawUrl || ""));
  return m ? m[1] : "";
}

export function _prefixProjectBid() {
  const fromManifest = String(
    S.manifestData?.viewer?.spacesKeyPrefix ||
      S.manifestData?.spaces?.keyPrefix ||
      S.manifestData?.key_prefix ||
      S.manifestData?.keyPrefix ||
      "",
  ).trim();
  const parsed = parseSpacesPrefix(fromManifest || prefixFromManifestUrl(S.rawManifest));
  if (S.manifestData && typeof S.manifestData === "object" && parsed.prefix) {
    const v = S.manifestData.viewer || {};
    if (!v.spacesKeyPrefix) {
      S.manifestData.viewer = {
        ...v,
        spacesKeyPrefix: parsed.prefix,
        computeRunId: String(v.computeRunId || S.manifestData.computeRunId || _manifestRunId(S.rawManifest)),
      };
    }
  }
  return parsed;
}

let _hostPublishedPrefix = "";

export function _syncHostCurrentBid() {
  ensureHostBidBusMirror(S, eventBus);
  if (!S._shell?.host) return;
  const cb = hostCurrentBid(S._shell.host);
  if (!cb || typeof cb !== "object") return;
  const { prefix, project, bid } = _prefixProjectBid();
  // The post-manifest boot sync must not erase a bid opened on the bus while
  // main() awaited the manifest (host_bid_sync.js).
  if (hostSyncHasNoNews({ hostPrefix: prefix, manifestUrl: S.rawManifest, lastHostPrefix: _hostPublishedPrefix, openContext: _bidContextStore.get() })) return;
  _hostPublishedPrefix = prefix;
  const viewer = S.manifestData?.viewer && typeof S.manifestData.viewer === "object" ? S.manifestData.viewer : {};
  cb.viewer = viewer;
  const run = String(
    viewer.computeRunId ||
      S.manifestData?.computeRunId ||
      S.manifestData?.run_id ||
      _manifestRunId(S.rawManifest) ||
      "",
  ).trim();
  try {
    _setRcd(viewer.rcd);
  } catch {
    /* RCD mirror is best-effort; never block context sync */
  }
  try {
    _setPublishedNextActions(viewer.nextActions && viewer.nextActions.actions);
  } catch {
    /* published-advisory mirror is best-effort; never block context sync */
  }
  cb.activeSceneId = String(S._activeScene?.sceneId || "").trim();
  cb.scenes = hooks.readScenesFromManifest(S.manifestData).map((s) => ({
    id: String(s.sceneId || ""),
    label: String(s.sceneLabel || s.sceneId || ""),
  }));
  const payload = { project, bid, prefix, keyPrefix: prefix, version: run, computeRunId: run, manifestUrl: String(S.rawManifest || "").trim() };
  applyBidContextToHost(cb, payload);
  // The snapshot on the canvas is this context: the one writer applies it in place (never a switch reload).
  setOpenBid(payload, { keep: true });
}

export function _resolveRuntimeTier() {
  if (typeof window === "undefined") return "tier-1";
  if (window.__LUXON_TIER_2_ACTIVE) return "tier-2";
  return "tier-1";
}

export function _refreshDfmaKernel(extraRuntime = {}) {
  if (!S._dfmaKernel) return null;
  if (typeof window !== "undefined" && window.__dfmaKernelRefreshPaused) {
    return S._dfmaKernel.getCurrent();
  }
  // Treat data as stale either because the most recent poll failed (above)
  // or because too long has elapsed since the last successful poll.
  const lastOk = S._runtimeTelemetry.lastSuccessfulPollAt;
  const elapsed = lastOk != null ? Date.now() - lastOk : Infinity;
  const isStale =
    S._runtimeTelemetry.stale ||
    (lastOk != null && !S._runtimeTelemetry.streamLive && elapsed > S.POLL_STALE_THRESHOLD_MS);
  const staleReason = S._runtimeTelemetry.staleReason ||
    (isStale && lastOk != null ? `no successful poll for ${Math.round(elapsed / 1000)}s` : undefined);

  const runtimeInfo = {
    tier: _resolveRuntimeTier(),
    gatewayConfigured:
      S._gatewayConfigured ||
      !!(typeof window !== "undefined" && window.__LUXON_GATEWAY_CONFIGURED),
    lastSuccessfulPollAt: S._runtimeTelemetry.lastSuccessfulPollAt,
    lastPollAttemptAt: S._runtimeTelemetry.lastPollAttemptAt,
    pollLatencyMs: S._runtimeTelemetry.pollLatencyMs,
    lastPollOk: S._runtimeTelemetry.lastPollOk,
    stale: isStale,
    staleReason,
    ...extraRuntime,
  };
  return S._dfmaKernel.updateFrom({
    manifest: S.manifestData,
    liveRun: S.liveOrchestratorRun,
    workspaceSession: S.manifestData?.viewer?.workspaceSession,
    runTray: S.orchestratorRunTray,
    profileMap: S.liveOrchestratorProfileMap,
    runtimeInfo,
  });
}

export function _selectOrchestratorRun(runId, keyPrefix) {
  const prefix = String(keyPrefix || S.manifestData?.viewer?.spacesKeyPrefix || "").replace(/\/+$/, "");
  S.liveOrchestratorRun = null;
  S.liveOrchestratorRunCacheKey = "";
  setOrchestratorRunIdForPrefix(prefix, String(runId || ""));
}

export function _resolveWorkspaceSessionId() {
  const fromLive = String(S.liveOrchestratorRun?.workspace_session_id || "").trim();
  if (fromLive.startsWith("ws-")) return fromLive;
  for (const run of S.orchestratorRunTray || []) {
    const sid = String(run?.workspace_session_id || "").trim();
    if (sid.startsWith("ws-")) return sid;
  }
  const fromManifest = String(S.manifestData?.viewer?.workspaceSession?.projectSessionId || "").trim();
  if (fromManifest.startsWith("ws-")) return fromManifest;
  return "";
}

export function _decorateBoqRow(tr, row, docIndex, workItem) {
  const linked = String(row.linked_plan_doc_ids || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const gid = String(row.ifc_global_id || "").trim();
  const controllingId = linked[0] || "";
  const controlling = controllingId ? docIndex?.get(controllingId) : null;
  // Append two cells: "Controlling drawing (rev)" + "Status".
  const drawingCell = document.createElement("td");
  drawingCell.className = "boq-prov-drawing";
  if (controllingId) {
    const txt = controlling
      ? `${controllingId} (${controlling.revision || "rev?"})`
      : controllingId;
    drawingCell.textContent = txt;
  } else {
    drawingCell.textContent = "—";
  }
  const statusCell = document.createElement("td");
  statusCell.className = "boq-prov-status";
  paintBoqProvenanceStatus(statusCell, { gid, controlling, document });
  const present = row != null && Object.prototype.hasOwnProperty.call(row, "work_item_code");
  paintBoqWorkItemStatus(statusCell, {
    present,
    code: present ? row.work_item_code : undefined,
    unreadCount: workItem?.unreadCount,
    document,
  });
  tr.appendChild(drawingCell);
  tr.appendChild(statusCell);
}

export function _computeCostingSummary(hintRows, totalBoqLines) {
  // Mirror of summarise_hints() in cad_pipeline/costing/join.py. Kept
  // small (no sample projects truncation here -- that already happened
  // server side). The LLM envelope reads this back via getCostingSummary.
  const byMethod = {};
  const missSlugs = new Map();
  const hitSlugs = new Map();
  let matched = 0;
  for (const r of hintRows) {
    const method = String(r.match_method || "none").trim().toLowerCase();
    byMethod[method] = (byMethod[method] || 0) + 1;
    const slug = String(r.material_slug || "").trim();
    if (method === "none") {
      if (slug) missSlugs.set(slug, (missSlugs.get(slug) || 0) + 1);
      continue;
    }
    matched += 1;
    if (slug && !hitSlugs.has(slug)) {
      hitSlugs.set(slug, {
        material: slug,
        matchMethod: method,
        suggestedRatePhp: String(r.suggested_rate_php || ""),
        sampleCount: String(r.sample_count || "0"),
        lastSeenYear: String(r.last_seen_year || ""),
      });
    }
  }
  const total = totalBoqLines || hintRows.length;
  const top = (m, n) => Array.from(m.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);
  S._boqState.costingSummary = {
    totalBoqLines: total,
    matchedLines: matched,
    coverage: total ? Number((matched / total).toFixed(4)) : 0,
    byMethod,
    topMaterialsWithHints: Array.from(hitSlugs.values())
      .sort((a, b) => Number(b.sampleCount || 0) - Number(a.sampleCount || 0))
      .slice(0, 5),
    topMaterialsWithoutHints: top(missSlugs, 5).map(([material, n]) => ({
      material,
      lineCount: n,
    })),
  };
}

export function _decorateBoqRowWithCosting(tr, row, costingIndex) {
  const id = String(row.boq_line_id || "").trim();
  const hint = id ? costingIndex.get(id) : null;
  const rateCell = document.createElement("td");
  rateCell.className = "boq-cost-rate";
  const matchCell = document.createElement("td");
  matchCell.className = "boq-cost-match";

  if (!hint) {
    rateCell.textContent = "—";
    matchCell.textContent = "—";
    tr.appendChild(rateCell);
    tr.appendChild(matchCell);
    return;
  }
  // CSV cells are operator-trusted but live in Spaces, so we treat them
  // like any third-party data: NEVER concatenate into innerHTML. We
  // build DOM nodes and set textContent only -- this kills the XSS
  // surface even if a future ETL pass writes <script> into a column.
  const method = hint.method || "none";
  const rate = hint.suggestedRatePhp;
  const sampleCount = String(parseInt(hint.sampleCount, 10) || 0);
  if (rate) {
    const min = hint.rateMinPhp;
    const max = hint.rateMaxPhp;
    rateCell.textContent = `₱${rate}`;
    const lines = [];
    if (min && max && min !== max) {
      lines.push(`range ₱${min} – ₱${max}, n=${sampleCount}`);
    } else {
      lines.push(`n=${sampleCount}`);
    }
    if (hint.lastSeenYear) lines.push(`last seen ${hint.lastSeenYear}`);
    if (hint.sampleProjects) lines.push(`projects: ${hint.sampleProjects}`);
    rateCell.title = lines.join("\n");
  } else {
    rateCell.textContent = "—";
    if (hint.notes) rateCell.title = hint.notes;
  }
  paintBoqCostMatch(matchCell, { method, sampleCount, document });
  if (hint.notes) matchCell.title = hint.notes;
  tr.appendChild(rateCell);
  tr.appendChild(matchCell);
}

export async function _enrichBoqTableWithProvenance(rows) {
  const tbody = S.boqTable?.tBodies?.[0];
  const thead = S.boqTable?.tHead;
  if (!tbody || !thead || rows.length !== tbody.rows.length) return;
  // Add two header cells.
  const thr = thead.rows[0];
  if (!thr.querySelector(".boq-prov-th")) {
    const thDr = document.createElement("th");
    thDr.textContent = "Controlling drawing (rev)";
    thDr.className = "boq-prov-th";
    const thSt = document.createElement("th");
    thSt.textContent = "Status";
    thSt.className = "boq-prov-th";
    thr.appendChild(thDr);
    thr.appendChild(thSt);
  }
  // Show a transient placeholder while we try to fetch the index.
  for (const tr of tbody.rows) {
    if (!tr.querySelector(".boq-prov-drawing")) {
      const ph1 = document.createElement("td");
      ph1.className = "boq-prov-drawing";
      ph1.textContent = "…";
      const ph2 = document.createElement("td");
      ph2.className = "boq-prov-status";
      ph2.textContent = "…";
      tr.appendChild(ph1);
      tr.appendChild(ph2);
    }
  }
  const docIndex = await hooks._fetchDocControlIndex();
  const columnOn = rows.some((row) => row && Object.prototype.hasOwnProperty.call(row, "work_item_code"));
  const unreadCount = columnOn
    ? await readWorkItemUnreadCount(boqWorkItemStatusHref(), rows)
    : null;
  // Re-decorate using the actual index (which may be null if no gateway
  // is configured; the decorator handles that case).
  for (let i = 0; i < tbody.rows.length; i++) {
    const tr = tbody.rows[i];
    // Remove placeholder cells before decorating again.
    const provCells = tr.querySelectorAll(".boq-prov-drawing, .boq-prov-status");
    for (const c of provCells) c.remove();
    _decorateBoqRow(tr, rows[i], docIndex, { unreadCount });
  }

  // PRD §21.5 C-5: append the costing columns AFTER the provenance
  // columns so the table reads left-to-right "BOQ data | drawing |
  // status | suggested rate | match". The fetch is async + best-effort;
  // when the manifest doesn't carry a hints CSV we leave the table as-is.
  const costingIndex = await hooks._fetchCostingHintsIndex(rows);
  if (costingIndex) {
    if (!thr.querySelector(".boq-cost-th")) {
      const thRate = document.createElement("th");
      thRate.textContent = "Suggested rate (history)";
      thRate.className = "boq-cost-th";
      const thMatch = document.createElement("th");
      thMatch.textContent = "Match";
      thMatch.className = "boq-cost-th";
      thr.appendChild(thRate);
      thr.appendChild(thMatch);
    }
    for (let i = 0; i < tbody.rows.length; i++) {
      const tr = tbody.rows[i];
      const existing = tr.querySelectorAll(".boq-cost-rate, .boq-cost-match");
      for (const c of existing) c.remove();
      _decorateBoqRowWithCosting(tr, rows[i], costingIndex);
    }
  }

  if (!thr.querySelector(".boq-tray-th")) {
    const thTray = document.createElement("th");
    thTray.textContent = "Tray";
    thTray.className = "boq-tray-th";
    thr.appendChild(thTray);
  }
  for (let i = 0; i < tbody.rows.length; i++) {
    const tr = tbody.rows[i];
    const existing = tr.querySelectorAll(".boq-tray-cell");
    for (const c of existing) c.remove();
    const td = document.createElement("td");
    td.className = "boq-tray-cell";
    const row = rows[i] || {};
    const pkgId = String(row.commercial_package_id || row.package_id || "").trim();
    if (pkgId) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "panel-quick-btn";
      btn.textContent = "Add";
      btn.title = "Add this BOQ package to deliverables (fabrication package)";
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        hooks._addToWithdrawTray({
          type: "fabrication_package",
          filters: { commercial_package_id: pkgId },
        });
      });
      td.appendChild(btn);
    } else {
      td.textContent = "—";
    }
    tr.appendChild(td);
  }
}

function _pageHref() {
  return typeof location !== "undefined" ? location.href : "";
}

/** Status file beside the same resolved csv that loaded the rows. Empty when that csv is empty. */
export function boqWorkItemStatusHref() {
  return workItemStatusUrl(reviewArtifactUrl("boqLinesCsv"));
}

/** Stamped http(s) artifact, or the CSV beside the opened review manifest. */
export function reviewArtifactUrl(artifactKey) {
  const artifacts = S.manifestData?.viewer?.outputArtifacts;
  const stamped = httpArtifactUrl(artifacts && artifacts[artifactKey]);
  const candidate = resolveReviewOutputUrl(artifactKey, {
    artifacts,
    rawManifest: S.rawManifest,
    pageHref: _pageHref(),
    validation: S.manifestData?.validation,
  });
  if (stamped && !scopedArtifactUrl(stamped, S.manifestData)) return "";
  return scopedArtifactUrl(candidate, S.manifestData);
}

function _takeReviewHref(artifactKey, hintEl, outsideLine, invalidLine) {
  const artifacts = S.manifestData?.viewer?.outputArtifacts;
  const stamped = httpArtifactUrl(artifacts && artifacts[artifactKey]);
  if (stamped && !scopedArtifactUrl(stamped, S.manifestData)) {
    hintEl.textContent = outsideLine;
    return null;
  }
  const u = reviewArtifactUrl(artifactKey);
  if (!u) return "";
  try {
    return hooks.validateHttpUrl(u);
  } catch {
    hintEl.textContent = invalidLine;
    return null;
  }
}

export async function maybeLoadBoqPreview() {
  let href = "";
  let prefetched = null;
  if (S.rawBoq) {
    try {
      href = hooks.validateHttpUrl(S.rawBoq);
    } catch {
      S.boqHint.textContent = "Invalid ?boq= URL (must be http(s))";
      return;
    }
  } else if (S.manifestData?.viewer?.outputDrawerRead === true) {
    // NS-08-b. Absent on today's manifests, so this branch does not run and the
    // legacy sibling URL below stays the read.
    const { takeReviewCsvDrawer } = await import("./panels/review_csv_drawer.js");
    const taken = await takeReviewCsvDrawer({
      artifactKey: "boqLinesCsv",
      manifestData: S.manifestData,
      rawManifest: S.rawManifest,
      pageHref: _pageHref(),
      hintEl: S.boqHint,
    });
    if (!taken || taken.stop) return;
    href = taken.href;
    prefetched = taken.text;
  } else {
    href = _takeReviewHref(
      "boqLinesCsv",
      S.boqHint,
      "BOQ source is outside this bid",
      "Manifest boqLinesCsv is not a valid http(s) URL",
    );
    if (href === null) return;
  }
  if (!href) return setDataEmptyHint(S.boqHint, "boq");
  S.boqHint.textContent = `BOQ source: ${href.slice(0, 120)}${href.length > 120 ? "…" : ""}`;
  let parsed;
  const openContext = { openHref: location.href, expectedUrl: S.manifestData?.viewer?.outputArtifacts?.boqLinesCsv };
  const res = prefetched !== null
    ? { ok: true, text: prefetched, status: 200 }
    : await fetchArtifactText(href);
  if (!res.ok) {
    const reason = res.status ? `HTTP ${res.status}` : (res.error || "network error");
    S.boqHint.textContent = `BOQ: ${friendlyErrorLine(reason, { short: true })}`;
    return;
  }
  parsed = hooks.parseCsvPreview(res.text, 250);

  hooks._computeBoqSummary(parsed.rows);
  S._boqPreviewRows = parsed.rows;

  // Render the base table with the existing column cap (12) so the BOQ
  // preview doesn't grow horizontally beyond what the side panel can show.
  const maxCols = 12;
  const headers = parsed.headers.slice(0, maxCols);
  S.boqTable.innerHTML = "";
  const thead = document.createElement("thead");
  const thr = document.createElement("tr");
  for (const h of headers) {
    const th = document.createElement("th");
    th.textContent = h;
    thr.appendChild(th);
  }
  thead.appendChild(thr);
  S.boqTable.appendChild(thead);
  const tbody = document.createElement("tbody");
  for (const row of parsed.rows) {
    const tr = document.createElement("tr");
    for (const h of headers) {
      const td = document.createElement("td");
      const v = row[h] ?? "";
      td.textContent = v.length > 80 ? `${v.slice(0, 80)}…` : v;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  S.boqTable.appendChild(tbody);

  void import("./open_document_content.js").then(m => m.noteRenderedDocument({ ...openContext, artifactUrl: href, table: S.boqTable })).catch(() => {});
  await _enrichBoqTableWithProvenance(parsed.rows);
}

export function _renderScopeTableFromRows(headers, rows, maxCols = 16) {
  if (!S.scopeTable) return;
  const filtered = rows.filter((row) =>
    scopeRowMatchesFilter(row, S._scopeTableFilterRef.current),
  );
  S.scopeTable.innerHTML = "";
  const thead = document.createElement("thead");
  const thr = document.createElement("tr");
  for (const h of headers.slice(0, maxCols)) {
    const th = document.createElement("th");
    th.textContent = h;
    thr.appendChild(th);
  }
  thead.appendChild(thr);
  S.scopeTable.appendChild(thead);
  const tbody = document.createElement("tbody");
  for (const row of filtered) {
    const tr = document.createElement("tr");
    for (const h of headers.slice(0, maxCols)) {
      const td = document.createElement("td");
      const v = row[h] ?? "";
      td.textContent = v.length > 80 ? `${v.slice(0, 80)}…` : v;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  S.scopeTable.appendChild(tbody);
  if (S.scopeHint) {
    const base = S.scopeHint.textContent.split(" · filter")[0];
    S.scopeHint.textContent =
      `${base} · filter=${S._scopeTableFilterRef.current} · showing ${filtered.length}/${rows.length}`;
  }
}

export async function maybeLoadScopePreview() {
  let href = "";
  if (S.rawScope) {
    try {
      href = hooks.validateHttpUrl(S.rawScope);
    } catch {
      S.scopeHint.textContent = "Invalid ?scope= URL (must be http(s))";
      return;
    }
  } else {
    href = _takeReviewHref(
      "scopeMatrixCsv",
      S.scopeHint,
      "Scope matrix source is outside this bid",
      "Manifest scopeMatrixCsv is not a valid http(s) URL",
    );
    if (href === null) return;
  }
  if (!href) return setDataEmptyHint(S.scopeHint, "scope");
  S.scopeHint.textContent = `Scope matrix source: ${href.slice(0, 120)}${href.length > 120 ? "…" : ""}`;
  let parsed;
  const openContext = { openHref: location.href, expectedUrl: S.manifestData?.viewer?.outputArtifacts?.scopeMatrixCsv };
  const res = await fetchArtifactText(href);
  if (!res.ok) {
    const reason = res.status ? `HTTP ${res.status}` : (res.error || "network error");
    S.scopeHint.textContent = `Scope matrix: ${friendlyErrorLine(reason, { short: true })}`;
    return;
  }
  parsed = hooks.parseCsvPreview(res.text, 250);
  S._scopePreviewRows = parsed.rows || [];
  S._scopeTableFilterRef.current = "all";
  mountScopeTableFilters(
    S.scopeHint,
    () => _renderScopeTableFromRows(parsed.headers, S._scopePreviewRows),
    {
      filterRef: S._scopeTableFilterRef,
      manifestValidation: S.manifestData?.validation,
    },
  );
  _renderScopeTableFromRows(parsed.headers, S._scopePreviewRows);
  void import("./open_document_content.js").then(m => m.noteRenderedDocument({ ...openContext, artifactUrl: href, table: S.scopeTable })).catch(() => {});
}

export function setupPickHandlerOnce(viewer) {
  if (S.pickWiredOnce) return;
  S.pickWiredOnce = true;
  let sequence = 0;
  viewer.scene.input.on("mouseclicked", async (coords) => {
    if (viewer && viewer._luxActiveToolMode) return;
    const turn = ++sequence;
    const manifest = S.manifestData;
    const scene = S._activeScene;
    const prefix = selectBidPrefix();
    const hit = viewer.scene.pick({ canvasPos: coords });
    const { applyViewerPick } = await import("./viewer_main_pick.js");
    if (turn === sequence && manifest === S.manifestData && scene === S._activeScene && prefix === selectBidPrefix()) applyViewerPick(viewer, hit);
  });
}

export function applyHighlight(viewer, sceneModel, csv) {
  const ids = csv
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!ids.length) {
    return;
  }
  sceneModel.on("loaded", () => {
    hooks.rebuildGlobalIdLookupAfterLoad(viewer);
    if (!hooks.highlightByGlobalIds(viewer, ids)) {
      hooks.setPick(`highlight: could not select ids: ${ids.join(", ")}`);
    }
  });
}

hooks._consumeSseFrame = _consumeSseFrame;
hooks._ensureOrchestratorPolling = _ensureOrchestratorPolling;
hooks._runOrchestratorPollCycle = _runOrchestratorPollCycle;
hooks._prefixProjectBid = _prefixProjectBid;
hooks._syncHostCurrentBid = _syncHostCurrentBid;
hooks._resolveRuntimeTier = _resolveRuntimeTier;
hooks._refreshDfmaKernel = _refreshDfmaKernel;
hooks._selectOrchestratorRun = _selectOrchestratorRun;
hooks._resolveWorkspaceSessionId = _resolveWorkspaceSessionId;
hooks._decorateBoqRow = _decorateBoqRow;
hooks._computeCostingSummary = _computeCostingSummary;
hooks._decorateBoqRowWithCosting = _decorateBoqRowWithCosting;
hooks._enrichBoqTableWithProvenance = _enrichBoqTableWithProvenance;
hooks.reviewArtifactUrl = reviewArtifactUrl;
hooks.maybeLoadBoqPreview = maybeLoadBoqPreview;
hooks._renderScopeTableFromRows = _renderScopeTableFromRows;
hooks.maybeLoadScopePreview = maybeLoadScopePreview;
hooks.setupPickHandlerOnce = setupPickHandlerOnce;
hooks.applyHighlight = applyHighlight;
