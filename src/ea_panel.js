/**
 * Luxos EA panel — one drawer, four sections (PRD §EA Phase 0/2/3/4).
 *
 * The Data side panel surfaces every EA artifact as a clickable link;
 * this panel is the human-readable rendering on top of those same CSVs:
 *
 *   1. Routing       -- MEPF connection_points.csv + mepf_routing.csv
 *                       (tabular; tabs to flip between anchors and runs)
 *   2. Scenes        -- scenes.csv grouped by support_structure_groups.csv
 *                       (tree view: group -> scenes; ungrouped scenes
 *                       hang off a "(no group)" root)
 *   3. Layers        -- build_layers.csv pivoted as
 *                       (component_id, layer) with status pills
 *   4. Proposals     -- openclaw_proposals.csv as a PR-style diff
 *                       (accepted = green, rejected = orange with
 *                       rejection_reason)
 *
 * Data flow mirrors components_panel.js: pure GET on the public URL the
 * manifest advertises under ``viewer.outputArtifacts``. Empty / 404 just
 * renders "feature not in this publish" -- no error toasts because most
 * MDCC bids will not exercise every phase in the same publish.
 *
 * Row-click handlers are intentionally minimal: scene_id rows call back
 * out to a parent ``onSceneSelect(sceneId)`` so the viewer's existing
 * highlight pipeline (BOQ table, scope table, Components panel) does
 * the actual 3D work. No new highlight code lives in this panel.
 */

import { onSettingsChange } from "./gateway_settings.js"; import { restoreProposalReceipt, confirmProposalReceipt } from "./proposal_action_receipt.js";
import {
  _getCrystallizationMetrics,
  _getProposalContext,
  _getRecentDecisions,
  _postPromoteToFabrication,
  _postProposalDecision,
  _postProposalsApplyDryRun,
} from "./ea_panel_gateway.js";
import { mountCommercialStandard } from "./commercial_standard_ui.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { setReuseRatio } from "./state/stores.js";
import { friendlyErrorLine } from "./error_messages.js";
import { paintFailStatus } from "./status_pathway.js";
import { parseDelimited } from "./lib/csv.js";
import { fetchArtifactText } from "./workspace/artifact_source.js";
import { buildOverlayPlan, formatCoverageBadge } from "./panels/routing_overlay.js";
import { el } from "./lib/ea_dom.js";
import { paintRoutingConnectionLens, setRoutingSubject, takeRoutingSubject } from "./scene/fit_connection_lens.js";
import {
  buildProposalDiffPayload,
  buildProposalDiffElement,
  mountProposalContext,
  setExpandedCard,
} from "./proposal_diff.js";
import { renderHistoryLane } from "./history_lane.js";
import {
  extractDfmaFromReadinessRows,
  renderMetricsLane,
} from "./crystallization_metrics_view.js";
import { mountCorrectionSpeed, renderEaEmpty } from "./ea_empty.js";
import { paintEaLuxonPill, paintEaStatusLuxonPill, applyEaStatusLuxonPill, eaStatusPillSelector } from "./ea_luxon_pill.js";
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";

/**
 * S11-2 — Governance panel (operator-facing name; was "Crystallization
 * Console" — the internal crystallization loop/metrics keep that term).
 *
 * The EA panel's primary view is now the 3-lane Console
 * (Proposals · History · Metrics). The five legacy operational tabs
 * (Routing / Scenes & Groups / Build Layers / Run Governance /
 * Operations) become secondary navigation, still reachable but no
 * longer the landing surface — they describe a bid's data, not the
 * crystallization loop.
 *
 * Contract: `app/docs/UI_SURFACE_INVENTORY.md` §4 + §7.
 *
 * The console host is `sectionHosts.console`. Inside it we mount one
 * header, one action bar, and three side-by-side lane containers
 * (`.ea-console-lane`). Each lane scrolls independently.
 *
 * Lane mounting plan:
 *   - Proposals lane reuses `renderProposalsSection` verbatim so the
 *     existing accept / reject / defer / hold flow keeps working.
 *   - History lane is a placeholder until S11-5 (last-50-decisions).
 *   - Metrics lane is a placeholder until S11-6 (acceptance rate /
 *     time-to-decision / decision→publish lag / reuse_ratio).
 *
 * Defaulting `activeSection` to `"console"` makes opening the EA
 * drawer panel land on the Console, not on Routing — which is what
 * operators reach for first by design.
 */
const SECTION_DEFS = [
  { id: "console", label: "Console" },
  { id: "routing", label: "Routing" },
  { id: "scenes", label: "Scenes & Groups" },
  { id: "layers", label: "Build Layers" },
  { id: "proposals", label: "Proposals" },
  { id: "orchestrator", label: "Run Governance" },
  { id: "operations", label: "Operations" },
];

/**
 * Which EA sections render as top-level tabs.
 *
 * Default shell: all seven (Console first, the rest as secondary nav).
 *
 * Spine shell (Decide stage, `opts.spine === true`): collapse to the
 * Crystallization **Console** (which already carries the Proposals/History/
 * Metrics lanes) plus **Run Governance**, per the Decide-Loop Spine plan's
 * "EA's 7 tabs → 3 lanes + Run Governance". The hidden sections
 * (Routing / Scenes / Build Layers / Proposals / Operations) stay *mounted*
 * — every section host is built unconditionally and `openSection()` can
 * reveal any of them — so Routing/Scenes/Layers remain reachable as
 * Understand sub-views. Pure: array in, filtered array out.
 *
 * @param {ReadonlyArray<{id:string,label:string}>} defs
 * @param {{spine?: boolean}} [opts]
 * @returns {Array<{id:string,label:string}>}
 */
export function visibleEaSections(defs, { spine = false } = {}) {
  const all = Array.isArray(defs) ? defs.slice() : [];
  if (!spine) return all;
  const keep = new Set(["console", "orchestrator"]);
  return all.filter((d) => d && keep.has(d.id));
}

const LAYER_LABELS = {
  L1: "L1 Base build",
  L2: "L2 Panel off-site",
  L3: "L3 Final finish",
};

async function fetchCsv(url) {
  if (!url) return { headers: [], rows: [], error: "no_url" };
  // Shared run-scoped memo: the readiness CSV (and friends) is read by both the
  // refresh + orchestrator-refresh paths and by the Data panel; fetch once per
  // manifest load (invalidated on reload), parse here as before.
  const res = await fetchArtifactText(url);
  if (res.ok) return parseDelimited(res.text, { maxRows: 10_000 });
  if (res.status === 404) return { headers: [], rows: [], error: "not_found" };
  return { headers: [], rows: [], error: res.error || `http_${res.status}` };
}

// ---------------------------------------------------------------------------
// Section renderers
// ---------------------------------------------------------------------------

/**
 * Translate a machine empty-reason (no_url / http_404 / fetch_failed:…) into
 * operator copy — internal tokens must never reach the UI (one-vocabulary).
 */
function describeEmptyReason(reason) {
  const r = String(reason || "").trim();
  if (!r || r === "not_found") return "";
  if (r === "no_url") return "this snapshot doesn't publish this file";
  const http = r.match(/^http_(\d+)$/);
  if (http) return `the file returned HTTP ${http[1]}`;
  if (r.startsWith("fetch_failed")) return "the file could not be fetched";
  return r;
}

function renderEmpty(host, reason, hint) {
  renderEaEmpty(host, reason, hint, describeEmptyReason);
}

function renderRoutingSection(host, cpData, routeData, opts = {}) {
  host.innerHTML = "";
  if (
    (!cpData.rows || !cpData.rows.length) &&
    (!routeData.rows || !routeData.rows.length)
  ) {
    renderEmpty(
      host,
      cpData.error || routeData.error || "",
      "No routing anchors or proposed routes in this publish.",
    );
    return;
  }
  const summary = el("div", { cls: "ea-section-summary" });
  summary.textContent =
    `${cpData.rows.length} connection points · ${routeData.rows.length} ` +
    "proposed routes between scenes";
  host.appendChild(summary);
  // NS-223 audit 11-09 (B7): the routing overlay's own section mounts the
  // fit-connection lens behind its page opt-in; pins come from the same
  // connection_points.csv the overlay reads. Off: nothing is painted.
  paintRoutingConnectionLens(host, { fitRows: opts.fitRows, pins: cpData.rows || [], subject: opts.subject });

  // S7-2: when the host wires a centroid resolver against the live
  // xeokit scene, render an overlay-coverage badge that tells the
  // operator how many anchors are resolvable in 3D right now. This is
  // useful even before the actual pin primitives ship -- it surfaces
  // scenes where the IFC isn't loaded or globalIds don't match.
  const resolver =
    typeof opts.getEntityCentroid === "function" ? opts.getEntityCentroid : null;
  if (resolver) {
    try {
      const plan = buildOverlayPlan({
        connectionPoints: cpData.rows || [],
        routes: routeData.rows || [],
        getEntityCentroid: resolver,
      });
      const badgeText = formatCoverageBadge(plan.coverage);
      if (badgeText) {
        const cov = el("div", { cls: "ea-section-summary", text: badgeText });
        cov.dataset.kind = "routing-overlay-coverage";
        if (plan.capped) {
          const cap = el("span", {
            cls: "ea-scene-type ea-scene-type-mepf",
            text: `  cap=${plan.pins.length} (+${plan.hiddenPins.length} hidden)`,
          });
          cov.appendChild(cap);
        }
        host.appendChild(cov);
      }
    } catch {
      /* coverage badge is non-essential; never break the section */
    }
  }

  const tabs = el("div", { cls: "ea-subtabs" });
  const cpTabBtn = el("button", { cls: "ea-subtab is-active", text: "Anchors" });
  const routeTabBtn = el("button", { cls: "ea-subtab", text: "Routes" });
  tabs.appendChild(cpTabBtn);
  tabs.appendChild(routeTabBtn);
  host.appendChild(tabs);

  const cpHost = el("div");
  const routeHost = el("div", { cls: "ea-hidden" });
  host.appendChild(cpHost);
  host.appendChild(routeHost);

  cpHost.appendChild(buildTable(cpData.rows.slice(0, 500), [
    { key: "connection_point_id", label: "Anchor" },
    { key: "scene_id", label: "Scene" },
    { key: "discipline", label: "Discipline" },
    { key: "ifc_global_id", label: "IFC global ID" },
  ]));
  routeHost.appendChild(buildTable(routeData.rows.slice(0, 500), [
    { key: "route_id", label: "Route" },
    { key: "discipline", label: "Discipline" },
    { key: "from_scene_id", label: "From scene" },
    { key: "to_scene_id", label: "To scene" },
    { key: "status", label: "Status" },
  ]));

  cpTabBtn.addEventListener("click", () => {
    cpTabBtn.classList.add("is-active");
    routeTabBtn.classList.remove("is-active");
    cpHost.classList.remove("ea-hidden");
    routeHost.classList.add("ea-hidden");
  });
  routeTabBtn.addEventListener("click", () => {
    routeTabBtn.classList.add("is-active");
    cpTabBtn.classList.remove("is-active");
    routeHost.classList.remove("ea-hidden");
    cpHost.classList.add("ea-hidden");
  });
}

function renderScenesSection(host, scenesData, groupsData, opts) {
  host.innerHTML = "";
  const scenes = scenesData.rows || [];
  const groups = groupsData.rows || [];
  if (!scenes.length && !groups.length) {
    renderEmpty(
      host,
      scenesData.error || groupsData.error || "",
      "No scenes or support groups in this publish.",
    );
    return;
  }

  const summary = el("div", { cls: "ea-section-summary" });
  const uniqueGroups = new Set(groups.map((g) => g.group_id).filter(Boolean));
  summary.textContent = `${scenes.length} scenes · ${uniqueGroups.size} support groups`;
  summary.appendChild(
    el("span", {
      cls: "ea-scene-type ea-scene-type-unknown",
      text: "  Sorted by support group A-Z, then scene ID",
    }),
  );
  const sc = opts?.sceneContract;
  if (sc && typeof sc === "object") {
    const status = String(sc.status || "warning").toLowerCase();
    const sceneCoverage = Number(sc.sceneCoveragePercent || 0);
    const supportCoverage = Number(sc.supportGroupCoveragePercent || 0);
    const badge = el("span", {
      cls: `ea-scene-type ea-scene-type-${status === "pass" ? "interior" : "unknown"}`,
      text: `  Scene contract: ${status} · scenes: ${sceneCoverage}% · support: ${supportCoverage}%`,
    });
    summary.appendChild(badge);
  }
  const ws = opts?.workspaceSession;
  if (ws && typeof ws === "object") {
    const mode = String(ws.mode || "single_project");
    const inherited =
      Number(ws.inheritedScenesCount || 0) +
      Number(ws.inheritedAssembliesCount || 0) +
      Number(ws.inheritedProcurementHintsCount || 0);
    const threads = Number(ws.activeAgentThreads || 0);
    const participants = Number(ws.participantsCount || 0);
    const wsBadge = el("span", {
      cls: "ea-scene-type ea-scene-type-mepf",
      text: `  Workspace: ${mode} · participants: ${participants} · inherited: ${inherited} · threads: ${threads}`,
    });
    summary.appendChild(wsBadge);
  }
  host.appendChild(summary);

  // Build group -> [scene_id] index from support_structure_groups.csv.
  const sceneToGroup = new Map();
  for (const g of groups) {
    const gid = (g.group_id || "").trim();
    const sid = (g.scene_id || "").trim();
    if (gid && sid) sceneToGroup.set(sid, gid);
  }
  const grouped = new Map();
  const ungrouped = [];
  for (const s of scenes) {
    const sid = (s.scene_id || "").trim();
    if (!sid) continue;
    const gid = sceneToGroup.get(sid);
    if (gid) {
      if (!grouped.has(gid)) grouped.set(gid, []);
      grouped.get(gid).push(s);
    } else {
      ungrouped.push(s);
    }
  }

  const tree = el("div", { cls: "ea-tree" });
  for (const [gid, members] of [...grouped.entries()].sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    tree.appendChild(renderGroupNode(gid, members, opts));
  }
  if (ungrouped.length) {
    tree.appendChild(renderGroupNode("(no support group)", ungrouped, opts));
  }
  host.appendChild(tree);
}

function renderGroupNode(gid, members, opts) {
  const node = el("div", { cls: "ea-tree-group" });
  node.appendChild(
    el("div", {
      cls: "ea-tree-group-label",
      text: `${gid}  ·  ${members.length} scene${members.length === 1 ? "" : "s"}`,
    }),
  );
  for (const s of members) {
    const label = `${s.scene_id}${s.scene_label ? `  ${s.scene_label}` : ""}`;
    const typeBadge = el("span", {
      cls: `ea-scene-type ea-scene-type-${(s.scene_type || "unknown").toLowerCase()}`,
      text: s.scene_type || "unknown",
    });
    const sceneRow = el("button", {
      cls: "ea-tree-scene",
      title: `Click to highlight scene ${s.scene_id} in 3D model`,
    });
    sceneRow.appendChild(typeBadge);
    sceneRow.appendChild(document.createTextNode(`  ${label}`));
    sceneRow.addEventListener("click", () => {
      if (typeof opts?.onSceneSelect === "function") {
        opts.onSceneSelect(s.scene_id);
      }
    });
    node.appendChild(sceneRow);
  }
  return node;
}

function renderLayersSection(host, layersData) {
  host.innerHTML = "";
  const rows = layersData.rows || [];
  if (!rows.length) {
    renderEmpty(
      host,
      layersData.error || "",
      "No L1/L2/L3 build-layer rows in this publish.",
    );
    return;
  }
  const summary = el("div", { cls: "ea-section-summary" });
  const total = rows.length;
  const committed = rows.filter((r) => r.status === "committed").length;
  const planned = rows.filter((r) => r.status === "planned").length;
  const pending = rows.filter((r) => r.status === "pending").length;
  summary.textContent =
    `${total} layer rows · committed: ${committed} · planned: ${planned} · ` +
    `pending: ${pending}`;
  host.appendChild(summary);

  // Pivot rows (component_id, layer, status) -> table with one row per
  // component, columns L1/L2/L3.
  const byComponent = new Map();
  for (const r of rows) {
    const cid = (r.component_id || "").trim();
    if (!cid) continue;
    if (!byComponent.has(cid)) byComponent.set(cid, { L1: null, L2: null, L3: null });
    const layer = (r.layer || "").trim();
    if (layer in byComponent.get(cid)) byComponent.get(cid)[layer] = r;
  }
  const table = el("table", { cls: "ea-layers-table" });
  const thead = el("thead");
  const thr = el("tr");
  for (const h of ["Component", LAYER_LABELS.L1, LAYER_LABELS.L2, LAYER_LABELS.L3]) {
    thr.appendChild(el("th", { text: h }));
  }
  thead.appendChild(thr);
  table.appendChild(thead);
  const tbody = el("tbody");
  const sortedComponents = [...byComponent.entries()].sort(([a], [b]) =>
    a.localeCompare(b),
  );
  for (const [cid, layers] of sortedComponents.slice(0, 500)) {
    const tr = el("tr");
    tr.appendChild(el("td", { cls: "ea-layers-cid", text: cid }));
    for (const key of ["L1", "L2", "L3"]) {
      const cell = el("td");
      const r = layers[key];
      if (r) {
        const status = (r.status || "").trim() || "pending";
        cell.appendChild(
          el("span", {
            cls: `luxon-pill ea-layer-${status}`,
            text: status,
            title: r.evidence || "",
          }),
        );
      } else {
        cell.appendChild(
          el("span", { cls: "luxon-pill ea-layer-na", text: "not applicable" }),
        );
      }
      tr.appendChild(cell);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  host.appendChild(table);
}

/**
 * Render the "Operations" tab: one row per data-plane runner invocation,
 * pulled from the structured run log written by sync_runs_log.py
 * (`luxon/sync-runs/all.csv`). The CSV schema is stable:
 *
 *   iso_timestamp_utc, runner, mode, status, accepted, applied,
 *   skipped, failed, bytes_downloaded, duration_seconds, detail
 *
 * Newest runs render at the top. Status is a pill (green ok / amber
 * partial / red failed). A "Last successful nightly" badge at the top
 * answers the most common operator question without scrolling.
 */
function renderOperationsSection(host, runsData) {
  host.innerHTML = "";
  if (!runsData || !runsData.rows || !runsData.rows.length) {
    host.appendChild(
      el("div", {
        cls: "ea-empty",
        text:
          "No runs recorded yet. Rows appear after the next scheduled sync.",
      }),
    );
    return;
  }

  // Sort by iso_timestamp_utc descending (lexical == chronological for
  // fixed-width UTC). Cap render to last 200 runs for table sanity.
  const allRows = runsData.rows
    .slice()
    .sort((a, b) =>
      (b.iso_timestamp_utc || "").localeCompare(a.iso_timestamp_utc || ""),
    );
  const rows = allRows.slice(0, 200);

  // "Last successful per runner" badge row.
  const lastByRunner = new Map();
  for (const r of allRows) {
    if (r.status !== "ok") continue;
    if (!lastByRunner.has(r.runner)) lastByRunner.set(r.runner, r);
  }

  const badgesRow = el("div", { cls: "ea-ops-badges" });
  if (!lastByRunner.size) {
    badgesRow.appendChild(
      el("span", {
        cls: "luxon-pill ea-ops-warn",
        text: "No completed run yet",
      }),
    );
  } else {
    for (const [runner, rec] of lastByRunner.entries()) {
      const hours = hoursSinceIso(rec.iso_timestamp_utc);
      const cls =
        hours == null
          ? "luxon-pill"
          : hours > 36
          ? "luxon-pill ea-ops-warn"
          : "luxon-pill ea-ops-ok";
      badgesRow.appendChild(
        el("span", {
          cls,
          text:
            `${runner}: last successful run ` +
            (hours == null ? rec.iso_timestamp_utc : `${hours}h ago`),
        }),
      );
    }
  }
  host.appendChild(badgesRow);

  const table = el("table", { cls: "ea-table ea-ops-table" });
  const thead = el("thead", {}, [
    el(
      "tr",
      {},
      ["time (UTC)", "runner", "mode", "status", "applied", "skipped", "failed", "duration (s)", "detail"].map(
        (h) => el("th", { text: h }),
      ),
    ),
  ]);
  table.appendChild(thead);

  const tbody = el("tbody");
  for (const r of rows) {
    const statusCls =
      r.status === "ok"
        ? "ea-pill-ok"
        : r.status === "partial"
        ? "ea-pill-warn"
        : "ea-pill-fail";
    tbody.appendChild(
      el("tr", {}, [
        el("td", { text: r.iso_timestamp_utc || "" }),
        el("td", { text: r.runner || "" }),
        el("td", { text: r.mode || "" }),
        el("td", {}, [paintEaLuxonPill({ cls: statusCls, text: r.status || "" })]),
        el("td", { text: r.applied || "0" }),
        el("td", { text: r.skipped || "0" }),
        el("td", { text: r.failed || "0" }),
        el("td", { text: r.duration_seconds || "0" }),
        el("td", { cls: "ea-ops-detail", text: r.detail || "", title: r.detail || "" }),
      ]),
    );
  }
  table.appendChild(tbody);
  host.appendChild(table);

  if (allRows.length > rows.length) {
    host.appendChild(
      el("div", {
        cls: "ea-ops-footer",
        text: `Showing latest ${rows.length} of ${allRows.length} runs.`,
      }),
    );
  }
}

function renderCloseoutGates(host, readinessData, verifyData, urls = {}) {
  const readinessRows = readinessData?.rows || [];
  const verifyRows = verifyData?.rows || [];
  const hasReadiness = readinessRows.length > 0;
  const hasVerify = verifyRows.length > 0;
  if (!hasReadiness && !hasVerify) {
    host.appendChild(
      el("div", {
        cls: "ea-ops-footer",
        text: "Closeout reports not in this publish.",
      }),
    );
    return;
  }

  const readinessIssues = readinessRows.filter((r) => {
    const st = String(r.status || "").toLowerCase();
    return st === "fail" || st === "warning";
  });
  const verifyIssues = verifyRows.filter((r) => {
    const st = String(r.status || "").toLowerCase();
    return st && st !== "ok" && st !== "na";
  });
  const readinessOverall = readinessRows.find(
    (r) =>
      String(r.gate || "") === "overall" &&
      String(r.metric || "") === "transformer_readiness_status",
  );

  const summary = el("div", { cls: "ea-section-summary" });
  summary.textContent =
    `Closeout: readiness ` +
    `${String(readinessOverall?.status || "na")} · ` +
    `${readinessIssues.length} readiness issue(s) · ` +
    `${verifyIssues.length} output verify issue(s)`;
  host.appendChild(summary);
  if (!readinessIssues.length && !verifyIssues.length) {
    host.appendChild(
      el("div", {
        cls: "ea-section-summary",
        text: "Closeout checks are clean for this snapshot.",
      }),
    );
  }

  if (readinessIssues.length) {
    host.appendChild(
      el("div", {
        cls: "ea-section-summary",
        text: "Readiness issues",
      }),
    );
    host.appendChild(
      buildTable(readinessIssues.slice(0, 8), [
        { key: "gate", label: "Gate" },
        { key: "metric", label: "Metric" },
        { key: "status", label: "Status" },
        { key: "value", label: "Value" },
      ]),
    );
  }

  if (verifyIssues.length) {
    host.appendChild(
      el("div", {
        cls: "ea-section-summary",
        text: "Output verify issues",
      }),
    );
    host.appendChild(
      buildTable(verifyIssues.slice(0, 8), [
        { key: "scope", label: "Scope" },
        { key: "target", label: "Target" },
        { key: "status", label: "Status" },
        { key: "detail", label: "Detail" },
      ]),
    );
  }

  const links = el("div", { cls: "panel-quick-actions" });
  if (urls.readinessUrl) {
    const a = el("a", { cls: "panel-quick-btn", text: "Readiness CSV" });
    a.href = urls.readinessUrl;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    links.appendChild(a);
  }
  if (urls.verifyUrl) {
    const a = el("a", { cls: "panel-quick-btn", text: "Output Verify CSV" });
    a.href = urls.verifyUrl;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    links.appendChild(a);
  }
  if (links.children.length) host.appendChild(links);
}

const PROFILE_CARD_ORDER = ["composer_a", "composer_b", "power"];

function _aggregateProfileStats(profileMap, laneStates) {
  const stats = new Map();
  const lanesCfg = profileMap?.lanes && typeof profileMap.lanes === "object" ? profileMap.lanes : {};
  for (const [laneId, laneCfg] of Object.entries(lanesCfg)) {
    const profile = String(laneCfg?.model_profile || "").trim() || "default";
    const live = laneStates && typeof laneStates === "object" ? laneStates[laneId] : null;
    const liveMetrics = live?.metrics && typeof live.metrics === "object" ? live.metrics : {};
    const agentCount =
      Number(liveMetrics.agent_count || live?.planned_agent_count || laneCfg?.agent_count || 0) || 0;
    const passCount = Number(liveMetrics.agent_pass_count || liveMetrics.pass_count || 0) || 0;
    const warnCount = Number(liveMetrics.agent_warning_count || liveMetrics.warn_count || 0) || 0;
    const failCount = Number(liveMetrics.agent_fail_count || liveMetrics.fail_count || 0) || 0;
    if (!stats.has(profile)) {
      stats.set(profile, {
        profile,
        model_name: String(live?.model_name || laneCfg?.model_name || ""),
        model_family: String(live?.model_family || laneCfg?.model_family || ""),
        upstream_base_url: String(laneCfg?.upstream_base_url || liveMetrics.upstream_base || ""),
        lane_count: 0,
        agent_count: 0,
        agent_pass_count: 0,
        agent_warning_count: 0,
        agent_fail_count: 0,
      });
    }
    const acc = stats.get(profile);
    acc.lane_count += 1;
    acc.agent_count += agentCount;
    acc.agent_pass_count += passCount;
    acc.agent_warning_count += warnCount;
    acc.agent_fail_count += failCount;
    if (!acc.model_name && live?.model_name) acc.model_name = String(live.model_name);
    if (!acc.model_family && live?.model_family) acc.model_family = String(live.model_family);
    if (!acc.upstream_base_url && laneCfg?.upstream_base_url) {
      acc.upstream_base_url = String(laneCfg.upstream_base_url);
    }
  }
  return stats;
}

function _hostnameFromUrl(url) {
  if (!url) return "";
  try {
    return new URL(url).host;
  } catch {
    return String(url).replace(/^https?:\/\//, "").split("/")[0];
  }
}

function renderProfileCards(host, profileMap, laneStates) {
  if (!profileMap) return;
  const stats = _aggregateProfileStats(profileMap, laneStates);
  if (!stats.size) return;
  const wrap = el("div", { cls: "ea-profile-cards" });
  wrap.setAttribute(
    "style",
    "display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin:6px 0",
  );
  const ordered = PROFILE_CARD_ORDER.filter((k) => stats.has(k)).concat(
    [...stats.keys()].filter((k) => !PROFILE_CARD_ORDER.includes(k)),
  );
  for (const profile of ordered) {
    const s = stats.get(profile);
    const card = el("div");
    card.setAttribute(
      "style",
      "border:1px solid #2c2f36;border-radius:6px;padding:8px 10px;background:#1b1e25;font-size:var(--lux-fs-xs, 0.8rem)",
    );
    const title = el("div", { text: profile });
    title.setAttribute("style", "font-weight:600;color:#d2d6dc;margin-bottom:4px");
    card.appendChild(title);
    if (s.model_name) {
      const m = el("div", {
        text: s.model_family ? `${s.model_name} · ${s.model_family}` : s.model_name,
      });
      m.setAttribute("style", "color:#9aa1ad;margin-bottom:4px");
      card.appendChild(m);
    }
    const counts = el("div");
    counts.setAttribute("style", "margin-bottom:4px");
    counts.appendChild(paintEaLuxonPill({ cls: "ea-pill-ok", text: `pass ${s.agent_pass_count}` }));
    counts.appendChild(document.createTextNode(" "));
    counts.appendChild(paintEaLuxonPill({ cls: "ea-pill-warn", text: `warn ${s.agent_warning_count}` }));
    counts.appendChild(document.createTextNode(" "));
    counts.appendChild(paintEaLuxonPill({ cls: "ea-pill-fail", text: `fail ${s.agent_fail_count}` }));
    card.appendChild(counts);
    const total = s.agent_pass_count + s.agent_warning_count + s.agent_fail_count;
    const successRate = total ? Math.round((s.agent_pass_count / total) * 100) : null;
    const rateCls =
      successRate == null
        ? "ea-pill"
        : successRate >= 90
        ? "ea-pill ea-pill-ok"
        : successRate >= 60
        ? "ea-pill ea-pill-warn"
        : "ea-pill ea-pill-fail";
    const rateRow = el("div");
    rateRow.appendChild(
      paintEaLuxonPill({
        cls: rateCls,
        text: successRate == null ? "success-rate —" : `success-rate ${successRate}%`,
      }),
    );
    rateRow.appendChild(document.createTextNode(" "));
    rateRow.appendChild(
      paintEaLuxonPill({
        text: `${s.lane_count} lane${s.lane_count === 1 ? "" : "s"} · ${s.agent_count} agent${s.agent_count === 1 ? "" : "s"}`,
      }),
    );
    card.appendChild(rateRow);
    const upstreamHost = _hostnameFromUrl(s.upstream_base_url);
    if (upstreamHost) {
      const u = el("div", { text: upstreamHost });
      u.setAttribute("style", "color:#9aa1ad;margin-top:4px;overflow:hidden;text-overflow:ellipsis");
      u.title = s.upstream_base_url;
      card.appendChild(u);
    }
    wrap.appendChild(card);
  }
  host.appendChild(wrap);
}

function _laneIdsByStatus(laneStates, status) {
  if (!laneStates || typeof laneStates !== "object") return [];
  return Object.entries(laneStates)
    .filter(([, lane]) => String(lane?.status || "") === status)
    .map(([laneId]) => laneId);
}

function renderExecutionControls(host, snapshot, opts) {
  const onExecute = typeof opts.onExecuteLanes === "function" ? opts.onExecuteLanes : null;
  if (!onExecute) return;
  const canExecute = typeof opts.canExecute === "function" ? opts.canExecute() : true;
  if (!canExecute) return;
  const lanes = snapshot?.lane_states || {};
  const wrap = el("div", { cls: "panel-quick-actions" });
  wrap.setAttribute("style", "margin:6px 0");

  const buttons = [];
  const setBusy = (busy, label) => {
    for (const btn of buttons) {
      btn.disabled = busy;
    }
    if (label != null) statusLine.textContent = label;
  };
  const statusLine = el("span", { cls: "ea-ops-footer" });
  statusLine.setAttribute("style", "margin-left:8px;color:#9aa1ad");

  async function run(laneIds, label) {
    if (!snapshot?.active_run_id) {
      statusLine.textContent = "No active run selected.";
      return;
    }
    setBusy(true, label);
    try {
      await onExecute(laneIds);
      statusLine.textContent = "Executed.";
    } catch (e) {
      paintFailStatus(statusLine, "Execute failed", e);
    } finally {
      setBusy(false);
    }
  }

  const runAllBtn = el("button", {
    cls: "panel-quick-btn panel-quick-btn--primary",
    text: "Run lanes",
  });
  runAllBtn.setAttribute("type", "button");
  runAllBtn.title = "Execute all queued / running lanes for the active run.";
  runAllBtn.addEventListener("click", () => void run([], "Running all queued lanes…"));
  buttons.push(runAllBtn);
  wrap.appendChild(runAllBtn);

  const rerunFailedBtn = el("button", {
    cls: "panel-quick-btn panel-quick-btn--warn",
    text: "Re-run failed",
  });
  rerunFailedBtn.setAttribute("type", "button");
  rerunFailedBtn.addEventListener("click", () => {
    const ids = _laneIdsByStatus(lanes, "fail");
    if (!ids.length) {
      statusLine.textContent = "No failed lanes to re-run.";
      return;
    }
    void run(ids, `Re-running ${ids.length} failed lane(s)…`);
  });
  buttons.push(rerunFailedBtn);
  wrap.appendChild(rerunFailedBtn);

  const rerunWarnBtn = el("button", {
    cls: "panel-quick-btn panel-quick-btn--warn",
    text: "Re-run warnings",
  });
  rerunWarnBtn.setAttribute("type", "button");
  rerunWarnBtn.addEventListener("click", () => {
    const ids = _laneIdsByStatus(lanes, "warning");
    if (!ids.length) {
      statusLine.textContent = "No warning lanes to re-run.";
      return;
    }
    void run(ids, `Re-running ${ids.length} warning lane(s)…`);
  });
  buttons.push(rerunWarnBtn);
  wrap.appendChild(rerunWarnBtn);

  const customBtn = el("button", { cls: "panel-quick-btn", text: "Custom…" });
  customBtn.setAttribute("type", "button");
  buttons.push(customBtn);
  wrap.appendChild(customBtn);
  wrap.appendChild(statusLine);
  host.appendChild(wrap);

  const picker = el("div");
  picker.setAttribute(
    "style",
    "display:none;border:1px solid #2c2f36;border-radius:6px;padding:8px;background:#1b1e25;margin:4px 0",
  );
  const pickerHeader = el("div", { text: "Select lanes to re-run" });
  pickerHeader.setAttribute("style", "font-weight:600;color:#d2d6dc;margin-bottom:4px");
  picker.appendChild(pickerHeader);
  const checkboxList = el("div");
  picker.appendChild(checkboxList);
  const pickerActions = el("div", { cls: "panel-quick-actions" });
  const runSelectedBtn = el("button", {
    cls: "panel-quick-btn",
    text: "Run selected",
  });
  runSelectedBtn.setAttribute("type", "button");
  const cancelBtn = el("button", {
    cls: "panel-quick-btn panel-quick-btn--danger",
    text: "Cancel",
  });
  cancelBtn.setAttribute("type", "button");
  pickerActions.appendChild(runSelectedBtn);
  pickerActions.appendChild(cancelBtn);
  picker.appendChild(pickerActions);
  host.appendChild(picker);

  customBtn.addEventListener("click", () => {
    checkboxList.innerHTML = "";
    const laneIds = Object.keys(lanes);
    if (!laneIds.length) {
      const empty = el("div", { text: "No lanes available.", cls: "ea-ops-footer" });
      checkboxList.appendChild(empty);
    }
    for (const laneId of laneIds) {
      const label = el("label");
      label.setAttribute("style", "display:block;color:#d2d6dc;font-size:var(--lux-fs-xs, 0.8rem);padding:2px 0");
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.value = laneId;
      cb.dataset.laneId = laneId;
      cb.style.marginRight = "6px";
      label.appendChild(cb);
      label.appendChild(
        document.createTextNode(`${laneId} (${String(lanes[laneId]?.status || "")})`),
      );
      checkboxList.appendChild(label);
    }
    picker.style.display = picker.style.display === "none" ? "block" : "none";
  });
  cancelBtn.addEventListener("click", () => {
    picker.style.display = "none";
  });
  runSelectedBtn.addEventListener("click", () => {
    const ids = Array.from(checkboxList.querySelectorAll("input[type=checkbox]"))
      .filter((el) => /** @type {HTMLInputElement} */ (el).checked)
      .map((el) => /** @type {HTMLInputElement} */ (el).value);
    if (!ids.length) {
      statusLine.textContent = "Pick at least one lane.";
      return;
    }
    picker.style.display = "none";
    void run(ids, `Re-running ${ids.length} lane(s)…`);
  });
}

function renderLaneFanout(container, laneId, lane, opts) {
  container.innerHTML = "";
  const planned = Math.max(1, Number(lane?.planned_agent_count || 1));
  const metrics = lane?.metrics && typeof lane.metrics === "object" ? lane.metrics : {};
  const perAgent = Array.isArray(metrics.per_agent) ? metrics.per_agent : null;
  const passCount = Number(metrics.agent_pass_count || metrics.pass_count || 0) || 0;
  const warnCount = Number(metrics.agent_warning_count || metrics.warn_count || 0) || 0;
  const failCount = Number(metrics.agent_fail_count || metrics.fail_count || 0) || 0;
  const inferredStatuses = [];
  for (let i = 0; i < planned; i++) {
    if (i < passCount) inferredStatuses.push("pass");
    else if (i < passCount + warnCount) inferredStatuses.push("warning");
    else if (i < passCount + warnCount + failCount) inferredStatuses.push("fail");
    else inferredStatuses.push("queued");
  }

  const heading = el("div", { text: `Agents in ${laneId}` });
  heading.setAttribute("style", "font-weight:600;color:#d2d6dc;margin:4px 0");
  container.appendChild(heading);

  const subTable = el("table", { cls: "ea-table ea-ops-table" });
  subTable.appendChild(
    el("thead", {}, [
      el("tr", {}, ["agent", "status", "summary"].map((h) => el("th", { text: h }))),
    ]),
  );
  const subBody = el("tbody");
  for (let i = 0; i < planned; i++) {
    const agentInfo = perAgent && perAgent[i] && typeof perAgent[i] === "object" ? perAgent[i] : null;
    const st = String(agentInfo?.status || inferredStatuses[i] || "queued");
    const cls =
      st === "pass"
        ? "ea-pill-ok"
        : st === "fail"
        ? "ea-pill-fail"
        : st === "warning"
        ? "ea-pill-warn"
        : "ea-pill";
    const summary = String(agentInfo?.summary || agentInfo?.message || "").slice(0, 120);
    subBody.appendChild(
      el("tr", {}, [
        el("td", { text: `#${i + 1}` }),
        el("td", {}, [paintEaLuxonPill({ cls, text: st })]),
        el("td", { text: summary, title: summary }),
      ]),
    );
  }
  subTable.appendChild(subBody);
  container.appendChild(subTable);

  const shared = lane?.shared_artifacts && typeof lane.shared_artifacts === "object" ? lane.shared_artifacts : {};
  const sharedKeys = Object.keys(shared);
  if (sharedKeys.length) {
    const artHeading = el("div", { text: "Shared artifacts" });
    artHeading.setAttribute("style", "font-weight:600;color:#d2d6dc;margin:6px 0 4px");
    container.appendChild(artHeading);
    const linksRow = el("div", { cls: "panel-quick-actions" });
    const onSign = typeof opts.onSignDownload === "function" ? opts.onSignDownload : null;
    for (const role of sharedKeys) {
      const spacesKey = String(shared[role] || "");
      if (!spacesKey) continue;
      if (!onSign) {
        // No signer wired — list the artifact as inert text, never a dead link.
        linksRow.appendChild(
          el("span", { cls: "panel-quick-btn", text: `${role}`, title: spacesKey }),
        );
        continue;
      }
      const link = el("a", {
        cls: "panel-quick-btn",
        text: `${role}`,
        title: spacesKey,
      });
      link.href = "#";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.addEventListener("click", async (ev) => {
        ev.preventDefault();
        try {
          const url = await onSign(spacesKey);
          // A signer must resolve to a URL string; a non-string (e.g. a failure
          // object from an unwired fallback) must never reach window.open.
          if (typeof url === "string" && url) window.open(url, "_blank", "noopener");
        } catch (e) {
          link.textContent = `${role} (sign failed)`;
          link.title = String(e instanceof Error ? e.message : e);
        }
      });
      linksRow.appendChild(link);
    }
    container.appendChild(linksRow);
  }
}

function renderOrchestratorSection(host, snapshot, opts = {}) {
  host.innerHTML = "";
  const onRunSelect = typeof opts.onRunSelect === "function" ? opts.onRunSelect : null;
  if (!snapshot || typeof snapshot !== "object") {
    renderEmpty(
      host,
      "no_snapshot",
      "No release/run snapshot for this bid yet.",
    );
    if (typeof opts.onOpenVersions === "function") {
      const actions = el("div", { cls: "panel-quick-actions" });
      const btn = el("button", {
        cls: "panel-quick-btn",
        text: "Do this: Open Versions →",
      });
      btn.setAttribute("type", "button");
      btn.addEventListener("click", () => opts.onOpenVersions());
      actions.appendChild(btn);
      host.appendChild(actions);
    }
    return;
  }
  const summary = el("div", { cls: "ea-section-summary" });
  const releaseRaw = String(snapshot.release_gate_status || "warning");
  const releaseHuman = releaseRaw === "pass" ? "Go" : releaseRaw === "fail" ? "No-go" : "Hold";
  summary.textContent =
    `Release gate: ${releaseHuman} · ` +
    `Human sign-off: ${Boolean(snapshot.human_override_required) ? "required" : "not required"} · ` +
    `Source: ${String(snapshot.source || "manifest")}`;
  host.appendChild(summary);
  if (
    typeof opts.onOpenDocs === "function" ||
    typeof opts.onOpenFiles === "function" ||
    typeof opts.onAskChat === "function"
  ) {
    const actions = el("div", { cls: "panel-quick-actions" });
    if (typeof opts.onOpenDocs === "function") {
      const b = el("button", { cls: "panel-quick-btn", text: "Open Docs" });
      b.setAttribute("type", "button");
      b.addEventListener("click", () => opts.onOpenDocs());
      actions.appendChild(b);
    }
    if (typeof opts.onOpenFiles === "function") {
      const b = el("button", { cls: "panel-quick-btn", text: "Open Files" });
      b.setAttribute("type", "button");
      b.addEventListener("click", () => opts.onOpenFiles());
      actions.appendChild(b);
    }
    if (typeof opts.onAskChat === "function") {
      const b = el("button", { cls: "panel-quick-btn", text: "Ask AI" });
      b.setAttribute("type", "button");
      b.addEventListener("click", () =>
        opts.onAskChat(
          "Summarise release gate, readiness, and output verify blockers for this snapshot.",
        ));
      actions.appendChild(b);
    }
    host.appendChild(actions);
  }
  renderCloseoutGates(host, opts.readinessData, opts.verifyData, {
    readinessUrl: opts.readinessUrl,
    verifyUrl: opts.verifyUrl,
  });

  const canApprove =
    typeof opts.canApprove === "function" ? Boolean(opts.canApprove()) : false;
  const keyPrefix =
    typeof opts.getKeyPrefix === "function" ? String(opts.getKeyPrefix() || "") : "";
  if (canApprove && keyPrefix) {
    const promoteWrap = el("div", { cls: "ea-promote-wrap" });
    promoteWrap.appendChild(
      el("div", {
        cls: "ea-section-summary",
        text: "AE-S5: validate component_id coverage before fabrication stream promotion.",
      }),
    );
    const promoteStatus = el("div", { cls: "ea-promote-status" });
    promoteWrap.appendChild(promoteStatus);
    const promoteBtn = el("button", {
      cls: "panel-quick-btn ea-promote-btn",
      text: "Validate promote to fabrication",
    });
    promoteBtn.setAttribute("type", "button");
    promoteBtn.addEventListener("click", async () => {
      promoteStatus.textContent = "Running promotion validator…";
      promoteStatus.dataset.kind = "info";
      try {
        const res = await _postPromoteToFabrication(keyPrefix);
        if (res.ok) {
          promoteStatus.textContent =
            `OK — ${res.required_rows} required rows, ${res.missing_component_id_rows} missing component_id.`;
          promoteStatus.dataset.kind = "ok";
        } else {
          promoteStatus.textContent =
            `Blocked — ${res.missing_component_id_rows} rows missing component_id.`;
          promoteStatus.dataset.kind = "warn";
        }
      } catch (e) {
        paintFailStatus(promoteStatus, "Promote failed", e);
        promoteStatus.dataset.kind = "error";
      }
    });
    promoteWrap.appendChild(promoteBtn);
    host.appendChild(promoteWrap);
  }

  const profileMapEarly =
    snapshot.profile_map && typeof snapshot.profile_map === "object"
      ? snapshot.profile_map
      : null;
  const laneStatesEarly =
    snapshot.lane_states && typeof snapshot.lane_states === "object"
      ? snapshot.lane_states
      : {};
  if (laneStatesEarly.release_review || profileMapEarly?.lanes?.release_review) {
    host.appendChild(
      el("div", {
        cls: "ea-section-summary ea-release-review-hint",
        text:
          "AE-D9 release_review lane: Opus + corroboration preset (staging: set OPENCLAW_ORCH_RELEASE_REVIEW_ENABLED=1).",
      }),
    );
  }

  const driftWarning = String(snapshot._drift_warning || "").trim();
  if (driftWarning) {
    const banner = el("div", { cls: "ea-section-summary" });
    banner.setAttribute(
      "style",
      "border:1px solid var(--lux-check-border, #d97706);background:var(--lux-check-bg, #3a2a13);color:var(--lux-check-fg, #f5c97c);padding:6px 10px;border-radius:6px;margin:6px 0",
    );
    banner.textContent = `Fleet drift: ${driftWarning}`;
    host.appendChild(banner);
  }

  renderProfileCards(host, snapshot.profile_map, snapshot.lane_states);
  renderExecutionControls(host, snapshot, opts);

  const mms = snapshot.multi_model_status || {};
  const badges = el("div", { cls: "ea-ops-badges" });
  for (const [label, key] of [
    ["identity", "identity"],
    ["workspace", "workspace"],
    ["semantic", "semantic"],
    ["fabrication", "fabrication"],
    ["procurement", "procurement"],
    ["orchestration", "orchestration"],
  ]) {
    const st = String(mms[key] || "warning");
    const cls =
      st === "pass"
        ? "luxon-pill ea-ops-ok"
        : st === "fail"
        ? "luxon-pill ea-ops-warn"
        : "luxon-pill";
    badges.appendChild(el("span", { cls, text: `${label}: ${st}` }));
  }
  host.appendChild(badges);
  const profileMap = snapshot.profile_map && typeof snapshot.profile_map === "object"
    ? snapshot.profile_map
    : null;
  if (profileMap) {
    const executor = profileMap.executor && typeof profileMap.executor === "object"
      ? profileMap.executor
      : {};
    const lanesCfg = profileMap.lanes && typeof profileMap.lanes === "object"
      ? profileMap.lanes
      : {};
    const laneRows = Object.entries(lanesCfg);
    let fleetAgentSlots = 0;
    for (const [, laneCfg] of laneRows) {
      fleetAgentSlots += Number(laneCfg?.agent_count || 0) || 0;
    }
    const fleetSummary = el("div", {
      cls: "ea-section-summary",
      text:
        `Fleet routing: ${laneRows.length} lane mappings · ${fleetAgentSlots} agent slots · ` +
        `mode=${String(executor.mode || "dry_run")} · ` +
        `parallel=${String(executor.max_parallel || "1")}`,
    });
    host.appendChild(fleetSummary);
    const fleetBadges = el("div", { cls: "ea-ops-badges" });
    const modelCounts = new Map();
    for (const [, laneCfg] of laneRows) {
      const modelName = String(laneCfg?.model_name || "").trim();
      if (!modelName) continue;
      modelCounts.set(modelName, (modelCounts.get(modelName) || 0) + 1);
    }
    if (!modelCounts.size) {
      fleetBadges.appendChild(el("span", { cls: "luxon-pill", text: "No model map available" }));
    } else {
      for (const [modelName, count] of modelCounts.entries()) {
        fleetBadges.appendChild(
          el("span", {
            cls: "luxon-pill ea-ops-ok",
            text: `${modelName} × ${count}`,
          }),
        );
      }
    }
    host.appendChild(fleetBadges);
  }
  const ws = snapshot.workspace_session_detail;
  if (ws && typeof ws === "object") {
    const wsSummary = el("div", {
      cls: "ea-section-summary",
      text:
        `Workspace session ${String(ws.session_id || "")}` +
        (ws.project_session_name ? ` · ${String(ws.project_session_name)}` : ""),
    });
    host.appendChild(wsSummary);
    const pbadges = el("div", { cls: "ea-ops-badges" });
    const participants = Array.isArray(ws.participant_subjects) ? ws.participant_subjects : [];
    if (!participants.length) {
      pbadges.appendChild(el("span", { cls: "luxon-pill", text: "No participants yet" }));
    } else {
      for (const subj of participants.slice(0, 10)) {
        pbadges.appendChild(el("span", { cls: "luxon-pill ea-ops-ok", text: String(subj) }));
      }
    }
    const last = String(ws.last_activity_at_utc || "");
    const h = hoursSinceIso(last);
    const actCls =
      h == null
        ? "luxon-pill"
        : h > 36
        ? "luxon-pill ea-ops-warn"
        : "luxon-pill ea-ops-ok";
    pbadges.appendChild(
      el("span", {
        cls: actCls,
        text: h == null ? `last activity: ${last || "—"}` : `last activity: ${h}h ago`,
      }),
    );
    host.appendChild(pbadges);
  }

  const lanes = snapshot.lane_states || {};
  if (!Object.keys(lanes).length) {
    host.appendChild(
      el("div", {
        cls: "ea-ops-footer",
        text: "No live lane statuses attached yet. Showing manifest data only.",
      }),
    );
  } else {
    const table = el("table", { cls: "ea-table ea-ops-table" });
    table.appendChild(
      el("thead", {}, [
        el(
          "tr",
          {},
          ["", "lane", "owner role", "agents", "pass", "warn", "fail", "model profile", "model", "family", "status", "latest summary", "upstream"].map(
            (h) => el("th", { text: h }),
          ),
        ),
      ]),
    );
    const tbody = el("tbody");
    for (const [laneId, lane] of Object.entries(lanes)) {
      const laneCfg = profileMap?.lanes && typeof profileMap.lanes === "object"
        ? profileMap.lanes[laneId]
        : null;
      const st = String(lane?.status || "warning");
      const statusCls =
        st === "pass"
          ? "ea-pill-ok"
          : st === "fail"
          ? "ea-pill-fail"
          : "ea-pill-warn";
      const agentCount = String(
        lane?.metrics?.agent_count ||
          lane?.planned_agent_count ||
          laneCfg?.agent_count ||
          "1",
      );
      const modelProfile = String(lane?.model_profile || laneCfg?.model_profile || "");
      const modelName = String(lane?.model_name || laneCfg?.model_name || "");
      const modelFamily = String(lane?.model_family || laneCfg?.model_family || "");
      const upstream = String(
        lane?.metrics?.upstream_base ||
          laneCfg?.upstream_base_url ||
          "",
      );
      const m = lane?.metrics || {};
      const passCount = String(
        m.agent_pass_count ?? m.pass_count ?? "",
      );
      const warnCount = String(
        m.agent_warning_count ?? m.warn_count ?? "",
      );
      const failCount = String(
        m.agent_fail_count ?? m.fail_count ?? "",
      );
      const toggleBtn = el("button", {
        text: "+",
        title: "Show agents in this lane",
        attrs: { type: "button" },
      });
      toggleBtn.setAttribute(
        "style",
        "background:#22262e;color:#d2d6dc;border:1px solid #2c2f36;border-radius:4px;padding:0 6px;cursor:pointer",
      );
      const tr = el("tr", {}, [
        el("td", {}, [toggleBtn]),
        el("td", { text: laneId }),
        el("td", { text: String(lane?.role || "") }),
        el("td", { text: agentCount }),
        el("td", { text: passCount }),
        el("td", { text: warnCount }),
        el("td", { text: failCount }),
        el("td", { text: modelProfile }),
        el("td", { text: modelName }),
        el("td", { text: modelFamily }),
        el("td", {}, [paintEaLuxonPill({ cls: statusCls, text: st })]),
        el("td", { text: String(lane?.summary || "") }),
        el("td", { text: upstream }),
      ]);
      const subTr = el("tr");
      subTr.style.display = "none";
      const subCell = el("td");
      subCell.setAttribute("colspan", "13");
      subCell.style.background = "#161920";
      subTr.appendChild(subCell);
      let loaded = false;
      const setOpen = (open) => {
        subTr.style.display = open ? "" : "none";
        toggleBtn.textContent = open ? "−" : "+";
        toggleBtn.setAttribute("aria-expanded", String(open));
      };
      setOpen(false);
      toggleBtn.addEventListener("click", () => {
        const expanded = subTr.style.display !== "none";
        if (!expanded && !loaded) {
          renderLaneFanout(subCell, laneId, lane, opts);
          loaded = true;
        }
        setOpen(!expanded);
      });
      tbody.appendChild(tr);
      tbody.appendChild(subTr);
    }
    table.appendChild(tbody);
    host.appendChild(table);
  }

  const tray = Array.isArray(snapshot.run_tray) ? snapshot.run_tray : [];
  if (tray.length) {
    host.appendChild(
      el("div", {
        cls: "ea-section-summary",
        text: `Recent project runs (${tray.length})`,
      }),
    );
    const trayTable = el("table", { cls: "ea-table ea-ops-table" });
    trayTable.appendChild(
      el("thead", {}, [
        el(
          "tr",
          {},
          ["run", "workspace session", "release gate", "updated (UTC)", "STEP status", "STEP %", "STEP note"].map((h) =>
            el("th", { text: h }),
          ),
        ),
      ]),
    );
    const tbody2 = el("tbody");
    for (const run of tray.slice(0, 8)) {
      const runId = String(run?.run_id || "");
      const isActive = runId && runId === String(snapshot.active_run_id || "");
      const runLanes = run?.lane_states && typeof run.lane_states === "object"
        ? run.lane_states
        : {};
      const stepLane = runLanes.step_logic_generate || {};
      const stepMetrics = stepLane?.metrics && typeof stepLane.metrics === "object"
        ? stepLane.metrics
        : {};
      const shared = run?.shared_artifacts && typeof run.shared_artifacts === "object"
        ? run.shared_artifacts
        : {};
      const stepKeys = Object.keys(shared).filter((k) =>
        String(k || "").toLowerCase().includes("step"),
      );
      const stepStatus = String(stepLane?.status || "queued");
      const stepStatusCls =
        stepStatus === "pass"
          ? "ea-pill-ok"
          : stepStatus === "fail"
          ? "ea-pill-fail"
          : "ea-pill-warn";
      const rawStepScore = String(
        stepMetrics.fabrication_ifc_rows_with_linked_step_percent ||
          stepMetrics.linked_step_percent ||
          "",
      ).trim();
      const stepScore = rawStepScore
        ? (rawStepScore.endsWith("%") ? rawStepScore : `${rawStepScore}%`)
        : "—";
      const stepRec =
        String(stepMetrics.step_quality_hint || "").trim() ||
        String(stepLane?.summary || "").trim() ||
        (stepKeys.length ? `STEP artifacts: ${stepKeys.join(", ")}` : "Waiting for lane result.");
      const release = String(run?.release_gate_status || "warning");
      const releaseHuman =
        release === "pass" ? "Go" : release === "fail" ? "No-go" : "Hold";
      const releaseCls =
        release === "pass"
          ? "ea-pill-ok"
          : release === "fail"
          ? "ea-pill-fail"
          : "ea-pill-warn";
      const runBtn = el("button", {
        text: runId ? `${runId}${isActive ? " (active)" : ""}` : "—",
        attrs: { type: "button" },
        title: isActive ? "Currently selected run" : "Select this run for live status updates",
      });
      if (runId && onRunSelect) {
        runBtn.addEventListener("click", () => onRunSelect(runId));
      } else {
        runBtn.disabled = true;
      }
      tbody2.appendChild(
        el("tr", {}, [
          el("td", {}, [runBtn]),
          el("td", { text: String(run?.workspace_session_id || "") }),
          el("td", {}, [
            paintEaLuxonPill({
              cls: releaseCls,
              text: releaseHuman,
              title: `release gate: ${release}`,
            }),
          ]),
          el("td", { text: String(run?.updated_at_utc || "") }),
          el("td", {}, [paintEaLuxonPill({ cls: stepStatusCls, text: stepStatus })]),
          el("td", { text: stepScore }),
          el("td", { text: stepRec, title: stepRec }),
        ]),
      );
    }
    trayTable.appendChild(tbody2);
    host.appendChild(trayTable);
  }
}

function hoursSinceIso(iso) {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return Math.round((Date.now() - t) / (1000 * 60 * 60));
}

function _slugsFromKeyPrefix(prefix) {
  const parts = String(prefix || "")
    .replace(/\/+$/, "")
    .split("/")
    .filter(Boolean);
  if (parts.length >= 3 && (parts[0] === "luxon-bids" || parts[0] === "luxon")) {
    return { project: parts[1], bid: parts[2] };
  }
  return { project: "", bid: "" };
}

/**
 * S11-2 — render the 3-lane Governance overview ("Console") into `host`.
 *
 * Layout (CSS grid, declared inline to keep this module self-contained
 * — the legacy panel mounts already follow the "inline style" pattern):
 *
 *   ┌────────────────────────────────────────────────────────────────┐
 *   │ header: bid context · close                                    │
 *   │ action bar: filters · bulk decision · dry-run apply            │
 *   ├──────────────────────────┬──────────────┬──────────────────────┤
 *   │ Proposals (≈60 % width)  │ History (≈20%)│ Metrics (≈20 %)     │
 *   │ (renderProposalsSection) │ (renderHistoryLane) │ (renderMetricsLane) │
 *   └──────────────────────────┴──────────────┴──────────────────────┘
 *
 * Below 880 px viewport the lanes stack vertically (`minmax(280px, 1fr)`
 * x N collapses to a single column at narrow widths via the grid's
 * `auto-fit`-equivalent fallback we apply via media query).
 */
function renderConsoleSection(host, proposalsData, opts = {}) {
  host.innerHTML = "";

  // Outer wrapper carries the 1-header + 1-action-bar + 3-lane grid.
  const wrap = el("div", { cls: "ea-console" });
  wrap.setAttribute(
    "style",
    "display:flex;flex-direction:column;gap:10px;width:100%",
  );
  host.appendChild(wrap);

  // Shared header — bid context only; the panel itself owns the close
  // button, so we do not re-render it here. The bid + version chips
  // come from getKeyPrefix() (the same prefix the gateway uses for
  // audit JSONL routing).
  const keyPrefix = typeof opts.getKeyPrefix === "function" ? String(opts.getKeyPrefix() || "") : "";
  const { project, bid } = _slugsFromKeyPrefix(keyPrefix);
  const headerRow = el("div", { cls: "ea-console-header" });
  headerRow.setAttribute(
    "style",
    [
      "display:flex",
      "align-items:center",
      "gap:8px",
      "padding:6px 8px",
      "border-bottom:1px solid #2c2f36",
    ].join(";"),
  );
  const title = el("strong", { text: "Governance" });
  title.setAttribute("style", "color:#e8eaed;font-size:var(--lux-fs-xs, 0.8rem)");
  headerRow.appendChild(title);
  if (project || bid) {
    const ctx = el("span", { text: `${project || "—"} · ${bid || "—"}` });
    ctx.setAttribute(
      "style",
      "color:#9aa1ad;font-size:var(--lux-fs-xs, 0.8rem);margin-left:auto",
    );
    headerRow.appendChild(ctx);
  } else {
    const hint = el("span", {
      text: "Open a published bid to enable decisions.",
    });
    hint.setAttribute(
      "style",
      "color:#9aa1ad;font-size:var(--lux-fs-xs, 0.8rem);margin-left:auto;font-style:italic",
    );
    headerRow.appendChild(hint);
  }
  wrap.appendChild(headerRow);

  // Shared action bar — bulk decision + dry-run apply live here so
  // each individual lane never needs its own toolbar. S11-3/4/5 will
  // expand the action set; for now we only re-host the dry-run apply
  // (which previously lived inside renderProposalsSection's header).
  // Note: we deliberately do NOT render the apply button here — it
  // stays inside the Proposals lane in S11-2 to minimise the diff;
  // S11-3 will hoist it once the lane internals are stable.
  const actionBar = el("div", { cls: "ea-console-action-bar" }); mountCorrectionSpeed(actionBar, { host: wrap, getKeyPrefix: opts.getKeyPrefix }); // D3 (ea_correction_speed.js) — same line: this file is frozen
  actionBar.setAttribute(
    "style",
    [
      "display:flex",
      "align-items:center",
      "gap:8px",
      "padding:4px 8px",
      "color:#9aa1ad",
      "font-size:var(--lux-fs-xs, 0.8rem)",
    ].join(";"),
  );
  actionBar.appendChild(
    el("span", {
      text:
        "Proposals: click any row to expand its inline diff. " +
        "History: last 50 decisions, filterable. " +
        "Metrics: acceptance rate · time-to-decision · last-7d window · reuse ratio.",
    }),
  );
  wrap.appendChild(actionBar);

  // Lane grid — three columns side-by-side at desktop widths.
  const lanes = el("div", { cls: "ea-console-lanes" });
  lanes.setAttribute(
    "style",
    [
      "display:grid",
      "grid-template-columns:minmax(280px,3fr) minmax(220px,1fr) minmax(220px,1fr)",
      "gap:10px",
      "align-items:stretch",
    ].join(";"),
  );
  wrap.appendChild(lanes);

  function _laneShell(laneId, laneLabel) {
    const lane = el("div", { cls: `ea-console-lane ea-console-lane-${laneId}` });
    lane.dataset.lane = laneId;
    lane.setAttribute(
      "style",
      [
        "display:flex",
        "flex-direction:column",
        "min-height:200px",
        "max-height:60vh",
        "overflow:auto",
        "background:rgba(22,25,31,0.6)",
        "border:1px solid #2c2f36",
        "border-radius:6px",
        "padding:8px",
      ].join(";"),
    );
    const head = el("div", { cls: "ea-console-lane-head", text: laneLabel });
    head.setAttribute(
      "style",
      [
        "color:#e8eaed",
        "font-size:var(--lux-fs-xs, 0.8rem)",
        "font-weight:600",
        "letter-spacing:0.02em",
        "text-transform:uppercase",
        "margin-bottom:6px",
        "padding-bottom:4px",
        "border-bottom:1px solid #2c2f36",
      ].join(";"),
    );
    lane.appendChild(head);
    return lane;
  }

  const proposalsLane = _laneShell("proposals", "Proposals");
  const historyLane = _laneShell("history", "History");
  const metricsLane = _laneShell("metrics", "Metrics");
  lanes.appendChild(proposalsLane);
  lanes.appendChild(historyLane);
  lanes.appendChild(metricsLane);

  // Body host inside each lane — keeps the lane head pinned at the
  // top while the body scrolls. Each lane body is the element we
  // hand to the per-lane renderer.
  function _laneBody(lane) {
    const body = el("div", { cls: "ea-console-lane-body" });
    lane.appendChild(body);
    return body;
  }
  const proposalsBody = _laneBody(proposalsLane);
  const historyBody = _laneBody(historyLane);
  const metricsBody = _laneBody(metricsLane);

  // Proposals lane: reuse the existing renderer verbatim. All the
  // existing accept / reject / defer / hold flows + RBAC hints +
  // dry-run apply button keep working with zero behavioural change.
  renderProposalsSection(proposalsBody, proposalsData, opts);

  // History lane — fetches the last 50 decisions for the active bid
  // and renders them inline with the same expand idiom as the
  // Proposals lane (one click expands one row, click again collapses).
  // Filter chips: All / Proposals / STEP / Deliverables. The STEP
  // filter is the consolidation hook for the retired step_decisions
  // drawer panel; STEP sign-offs land in this lane now.
  let _historyFilter = "all";
  let _historyDecisions = [];
  let _historyError = "";
  function _renderHistoryLaneBody(loading = false) {
    renderHistoryLane(historyBody, _historyDecisions, {
      activeFilter: _historyFilter,
      loading,
      error: _historyError,
      onFilterChange: (f) => {
        _historyFilter = f;
        _renderHistoryLaneBody();
      },
      onJumpToProposal: (ruleId, rowKey) => {
        // The Proposals lane already paginates everything; we
        // open the matching row by clicking it programmatically.
        // If the row is not currently visible (e.g. rendered
        // past the 200-card cap), the operator just sees the
        // lane scroll position not change.
        const targetId = `:${ruleId}:${rowKey}`;
        const card = proposalsBody.querySelector(
          `.ea-proposal[data-proposal-card-id$="${CSS.escape(targetId)}"]`,
        );
        if (card instanceof HTMLElement) {
          const headerEl = card.querySelector(".ea-proposal-header");
          if (headerEl instanceof HTMLElement) headerEl.click();
          scrollIntoViewRespectingMotion(card, { block: "center" });
        }
      },
    });
  }
  // Initial render — loading state until the fetch settles.
  _renderHistoryLaneBody(true);
  // Fire the actual fetch. We piggy-back on the same key prefix the
  // Proposals lane uses so a session that has not opened a bid yet
  // simply renders the vacant-chrome placeholder.
  if (project && bid) {
    void (async () => {
      const { decisions, error } = await _getRecentDecisions(project, bid, 50);
      _historyDecisions = decisions;
      _historyError = error;
      _renderHistoryLaneBody(false);
    })();
  } else {
    _historyDecisions = [];
    _historyError = "";
    _renderHistoryLaneBody(false);
  }

  // Metrics lane — live readout. Two inputs:
  //   1. ``/v1/proposals/metrics?prefix=…`` → decision-side stats
  //      (acceptance rate, median time-to-decision, last-7d window).
  //   2. ``readinessRows`` (already in hand) → DFMA reuse ratio +
  //      manufacturable_type_count + scene_instance_count, parsed in
  //      pure-JS by ``extractDfmaFromReadinessRows``.
  // The two are merged client-side so the gateway endpoint stays a
  // thin JSONL+CSV reader and never has to crack readiness itself.
  const _readinessRows = Array.isArray(opts.readinessRows)
    ? opts.readinessRows
    : [];
  function _renderMetricsLaneBody(snapshot, loading, error) {
    const dfma = extractDfmaFromReadinessRows(_readinessRows);
    const merged =
      snapshot && typeof snapshot === "object"
        ? {
            ...snapshot,
            reuse_ratio:
              snapshot.reuse_ratio != null ? snapshot.reuse_ratio : dfma.reuseRatio,
            manufacturable_type_count:
              snapshot.manufacturable_type_count != null
                ? snapshot.manufacturable_type_count
                : dfma.manufacturableTypeCount,
            scene_instance_count:
              snapshot.scene_instance_count != null
                ? snapshot.scene_instance_count
                : dfma.sceneInstanceCount,
            top_reused_types:
              Array.isArray(snapshot.top_reused_types) &&
              snapshot.top_reused_types.length
                ? snapshot.top_reused_types
                : dfma.topReusedTypes,
          }
        : {
            acceptance_rate: 0,
            acceptance_sample_size: 0,
            median_time_to_decision_seconds: null,
            time_to_decision_sample_size: 0,
            decisions_last_7_days: 0,
            reuse_ratio: dfma.reuseRatio,
            manufacturable_type_count: dfma.manufacturableTypeCount,
            scene_instance_count: dfma.sceneInstanceCount,
            top_reused_types: dfma.topReusedTypes,
          };
    renderMetricsLane(metricsBody, merged, {
      loading,
      error,
      readinessRows: _readinessRows,
    });
    // S12 c8 — feed the headline KPI into the shared store so the spine
    // posture pill ("Gate · reuse N.NN") and the scene context bar read the
    // same number this lane shows (the store was never written in production).
    // null stays null (cold start reads "reuse —", never a fake 0.00).
    const rr = merged.reuse_ratio == null ? NaN : Number(merged.reuse_ratio);
    if (Number.isFinite(rr)) {
      try {
        setReuseRatio(rr);
      } catch {
        /* KPI feed is best-effort */
      }
    }
  }
  // Initial render — DFMA from readiness is available immediately
  // (cheap synchronous parse), the rest streams in once the gateway
  // returns. We show loading state for both so the operator sees one
  // surface, not a half-populated lane.
  _renderMetricsLaneBody(null, true, "");
  if (project && bid) {
    const keyPrefix =
      typeof opts.getKeyPrefix === "function"
        ? String(opts.getKeyPrefix() || "")
        : "";
    void (async () => {
      const { snapshot, error } = await _getCrystallizationMetrics(keyPrefix);
      _renderMetricsLaneBody(snapshot, false, error);
    })();
  } else {
    _renderMetricsLaneBody(null, false, "");
  }
}

function renderProposalsSection(host, proposalsData, opts = {}) {
  host.innerHTML = "";
  const rows = proposalsData.rows || [];
  if (!rows.length) {
    renderEmpty(
      host,
      proposalsData.error || "",
      "No automated proposals were recorded for this snapshot.",
    );
    return;
  }
  const accepted = rows.filter((r) => r.status === "accepted").length;
  const rejected = rows.filter((r) => r.status === "rejected").length;
  const summary = el("div", { cls: "ea-section-summary" });
  summary.textContent =
    `${rows.length} proposals · accepted=${accepted} · rejected=${rejected}`;
  host.appendChild(summary);

  const canApprove = typeof opts.canApprove === "function" ? Boolean(opts.canApprove()) : false;
  const canAdmin = typeof opts.canAdmin === "function" ? Boolean(opts.canAdmin()) : false;
  const keyPrefix = typeof opts.getKeyPrefix === "function" ? String(opts.getKeyPrefix() || "") : "";
  const { project, bid } = _slugsFromKeyPrefix(keyPrefix); const receiptContext = `${keyPrefix}|${opts.sourceUrl || ""}`;
  if (!canApprove) {
    host.appendChild(
      el("div", {
        cls: "ea-proposal-rbac-hint",
        text: "Read-only view — approver role on this project is required to accept / reject / defer.",
      }),
    );
  } else if (!keyPrefix) {
    host.appendChild(
      el("div", {
        cls: "ea-proposal-rbac-hint",
        text: "Open a published bid first — proposal decisions are kept per bid.",
      }),
    );
  }

  const status = el("div", { cls: "ea-proposal-action-status" }); restoreProposalReceipt(host, receiptContext, status);
  host.appendChild(status);

  if (canAdmin) {
    const applyWrap = el("div", { cls: "ea-proposals-apply-wrap" });
    applyWrap.appendChild(
      el("div", {
        cls: "ea-proposal-rbac-hint",
        text: "Admin — dry-run apply syncs publish CSVs from Spaces and previews accepted proposal mutations (no writes unless ops sets dry_run=false).",
      }),
    );
    const applyBtn = el("button", {
      cls: "panel-quick-btn ea-proposals-apply-btn",
      text: "Dry-run apply accepted proposals",
    });
    applyBtn.disabled = !project || !bid;
    if (applyBtn.disabled) applyBtn.title = "Open a project and bid first to dry-run apply.";
    applyBtn.addEventListener("click", async () => {
      status.textContent = "Running dry-run apply…";
      status.dataset.kind = "info";
      try {
        const res = await _postProposalsApplyDryRun(project, bid);
        const s = res.summary || {};
        status.textContent =
          `Dry-run OK · applied=${s.applied ?? 0} skipped=${s.skipped ?? 0} errored=${s.errored ?? 0}`;
        status.dataset.kind = "ok";
      } catch (e) {
        status.textContent = `Dry-run apply failed — ${friendlyErrorLine(e, { short: true })}`;
        status.dataset.kind = "error";
      }
    });
    applyWrap.appendChild(applyBtn);
    host.appendChild(applyWrap);
  }
  const list = el("div", { cls: "ea-proposals-list" });
  for (let _i = 0; _i < Math.min(rows.length, 200); _i++) {
    const r = rows[_i];
    const rowStatus = (r.status || "").trim();
    const card = el("div", { cls: `ea-proposal ea-proposal-${rowStatus}` });
    // S11-3: stable id per card so setExpandedCard() can keep the
    // "one expanded at a time" invariant without us tracking refs.
    // Format ``i:rule_id:row_key`` is unique within the list while
    // staying readable in the inspector.
    card.dataset.proposalCardId = `${_i}:${r.rule_id || "?"}:${r.target_row_key || "?"}`; card.dataset.proposal = JSON.stringify({ rule_id: r.rule_id || "", target_csv: r.target_csv || "", target_column: r.target_column || "", target_row_key: r.target_row_key || "" }); // D3: correction-speed leaf reads this
    const cardHeader = el("div", {
      cls: "ea-proposal-header",
      attrs: { role: "button", tabindex: "0", "aria-expanded": "false" },
    });
    cardHeader.appendChild(paintEaStatusLuxonPill(rowStatus, rowStatus || "unknown"));
    cardHeader.appendChild(el("code", { text: r.rule_id || "(unknown rule)" }));
    cardHeader.appendChild(
      el("span", {
        cls: "ea-proposal-target",
        text: `${r.target_csv}::${r.target_column}`,
      }),
    );
    // S11-3: a small chevron hints at the click-to-expand affordance.
    // Pure CSS rotation in is-expanded keeps the DOM minimal; styles
    // live in main.css alongside the other ea-proposal classes.
    const chevron = el("span", {
      cls: "ea-proposal-chevron",
      text: "▸",
    });
    chevron.setAttribute(
      "style",
      "color:#9aa1ad;font-size:var(--lux-fs-xs, 0.8rem);margin-left:auto;transition:transform 120ms ease",
    );
    cardHeader.appendChild(chevron);
    card.appendChild(cardHeader);
    card.appendChild(
      el("div", { cls: "ea-proposal-row-key", text: r.target_row_key || "" }),
    );
    const diff = el("div", { cls: "ea-proposal-diff" });
    diff.appendChild(
      el("code", { cls: "ea-diff-old", text: r.old_value || "(empty)" }),
    );
    diff.appendChild(document.createTextNode(" → "));
    diff.appendChild(
      el("code", { cls: "ea-diff-new", text: r.new_value || "(empty)" }),
    );
    card.appendChild(diff);
    if (rowStatus === "rejected" && r.rejection_reason) {
      card.appendChild(
        el("div", {
          cls: "ea-proposal-reason",
          text: `rejected: ${r.rejection_reason}`,
        }),
      );
    }
    if (r.evidence) {
      card.appendChild(el("div", { cls: "ea-proposal-evidence", text: r.evidence }));
    }
    // S11-3 — inline expand on click. The detail panel renders the
    // structured diff payload (parsed row-key + before/after grid +
    // optional 3D highlight). Click anywhere on the card outside the
    // action buttons toggles expansion; only one card can be
    // expanded at a time (enforced by setExpandedCard).
    //
    // The detail element is built lazily on first expand and reused
    // thereafter so flipping a card open/closed is cheap.
    let detailEl = null;
    cardHeader.style.cursor = "pointer";
    const toggleCard = (ev) => {
      // Action buttons inside the card header stop propagation
      // themselves; the card-row-key + diff line do not have their
      // own click handlers, so the header is the only expansion
      // trigger. This avoids accidentally collapsing the card when
      // the operator clicks the embedded <code> rule_id to select
      // text for copy/paste.
      const target = ev && ev.target;
      if (target instanceof HTMLElement && target.closest(".ea-proposal-actions")) {
        return;
      }
      const wasExpanded = card.classList.contains("is-expanded");
      const nextId = wasExpanded ? "" : card.dataset.proposalCardId;
      setExpandedCard(list, nextId);
      // Sync every card's header chevron + aria-expanded to its real state so
      // switching cards never strands a stale rotated chevron or an
      // aria-expanded="true" on the card that just collapsed.
      for (const c of list.querySelectorAll(".ea-proposal")) {
        const open = c.classList.contains("is-expanded");
        const hdr = c.querySelector(".ea-proposal-header");
        if (hdr) hdr.setAttribute("aria-expanded", open ? "true" : "false");
        const chev = c.querySelector(".ea-proposal-chevron");
        if (chev) chev.style.transform = open ? "rotate(90deg)" : "rotate(0deg)";
      }
      if (!wasExpanded) {
        if (!detailEl) {
          const payload = buildProposalDiffPayload(r);
          detailEl = buildProposalDiffElement(payload, {
            onHighlightInScene:
              typeof opts.onHighlightInScene === "function"
                ? opts.onHighlightInScene
                : undefined,
          });
          card.appendChild(detailEl);
          // S11-4 — fire-and-forget context fetch. The detail element
          // shows a "Loading…" stub until the response lands; on
          // network/gateway failure the loader is replaced with the
          // vacant-chrome copy. We never block the expand interaction
          // on this; the diff itself is fully usable without it.
          void (async () => {
            const ctx = await _getProposalContext({
              keyPrefix,
              ruleId: r.rule_id,
              targetCsv: r.target_csv,
              targetColumn: r.target_column,
              targetRowKey: r.target_row_key,
              newValue: r.new_value,
              topK: 3,
            });
            mountProposalContext(detailEl, ctx);
          })();
        } else {
          detailEl.style.display = "";
        }
      } else if (detailEl) {
        detailEl.style.display = "none";
      }
    };
    cardHeader.addEventListener("click", toggleCard);
    cardHeader.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        toggleCard(ev);
      }
    });
    if (canApprove && keyPrefix) {
      // AE-D4 + S7-1 + S8-A5: accept / reject / defer / hold write a
      // JSONL audit line via POST /v1/proposals/decision. The endpoint
      // never mutates the operational CSVs; the admin must subsequently
      // call /v1/projects/{p}/bids/{b}/proposals/apply (AE-D5) to roll
      // the accepted proposals back into the publish.
      //
      // "hold" blocks a proposal from the apply runner until release
      // authority signs off (model-family disagreement, policy gate,
      // etc.). See LUXOS_ENTERPRISE_ARCHITECTURE.md §5.1.
      //
      // Runtime behaviour (S8-A5 optimistic apply): clicking a button
      // immediately flips the card to <action>-pending (badge + class
      // + disabled actions). On 200, the SSE `decision_recorded` event
      // will refresh the panel; we also flip the badge to the final
      // state so the operator sees the result before the next refresh.
      // On error or timeout (5s) the card rolls back to its prior
      // status, the buttons re-enable, and a notify("error", …) toast
      // surfaces the failure through the shell's Notification Center.
      const actions = el("div", { cls: "ea-proposal-actions" });
      const buttons = [];
      const headerBadge = card.querySelector(eaStatusPillSelector());
      const originalStatus = rowStatus || "unknown";
      const setCardState = (next, pending = false) => {
        // Class swap: the card colour follows status; "pending" gets
        // its own modifier so the UI can render a subtle in-flight
        // tint (CSS owns the look, this just labels the state).
        card.className = `ea-proposal ea-proposal-${next}${pending ? " ea-proposal-pending" : ""}`;
        if (headerBadge) {
          applyEaStatusLuxonPill(headerBadge, next, pending ? `${next} (pending)` : next);
        }
      };
      const setButtonsDisabled = (disabled) => {
        for (const b of buttons) b.disabled = disabled;
      };
      for (const action of ["accept", "reject", "defer", "hold"]) {
        const btn = el("button", {
          cls: `ea-proposal-btn ea-proposal-btn-${action}`,
          text: action.charAt(0).toUpperCase() + action.slice(1),
        });
        buttons.push(btn);
        btn.addEventListener("click", async () => {
          const note = window.prompt(`Optional note for ${action}:`, "");
          if (note === null) return;
          // Optimistic flip.
          setCardState(action, true);
          setButtonsDisabled(true);
          status.textContent = `Submitting ${action} for ${r.rule_id}…`;
          status.dataset.kind = "info";
          const timeoutMs = 5000;
          // Single, clearable timeout: the race rejects on timeout (→ catch).
          // A prior dual-timer design also set a `timedOut` flag and early-
          // returned on the success path — which stranded the buttons disabled
          // forever when the server answered right at ~5s (the decision won the
          // race AFTER the flag was set, so cleanup was skipped). One clearable
          // timer removes that race: every outcome re-enables the buttons.
          let timeoutId;
          try {
            const decisionPromise = _postProposalDecision({
              key_prefix: keyPrefix,
              rule_id: String(r.rule_id || ""),
              target_csv: String(r.target_csv || ""),
              target_column: String(r.target_column || ""),
              target_row_key: String(r.target_row_key || ""),
              decision: action,
              notes: String(note || ""),
            });
            await Promise.race([
              decisionPromise,
              new Promise((_, reject) => {
                timeoutId = setTimeout(
                  () => reject(new Error(`Server did not respond within ${timeoutMs}ms`)),
                  timeoutMs,
                );
              }),
            ]);
            clearTimeout(timeoutId);
            // Server accepted. Flip to the final state. The SSE
            // `decision_recorded` event will reconcile via the next
            // refresh; in the meantime the operator sees the result.
            setCardState(action, false);
            setButtonsDisabled(false);
            confirmProposalReceipt(host, receiptContext, status, `${action} recorded for ${r.rule_id}.`);
            status.dataset.kind = "ok";
            // Light up the cross-box `decision:row_added` contract at its real
            // call site (it was declared in event_bus.js but never published).
            // The orchestration timeline + nanostores read-model subscribe to
            // it; this is the local-operator counterpart to the SSE
            // `decision_recorded` frame from other operators.
            try {
              window.eventBus?.publish?.("decision:row_added", {
                source: "ea_panel.proposals",
                decisionId: `${r.rule_id || "rule"}:${action}`,
                rule_id: r.rule_id ?? null,
                decision: action,
                kind: action,
                target_csv: r.target_csv ?? null,
                key_prefix: keyPrefix,
                notes: String(note || ""),
                at: Date.now(),
              });
            } catch {
              /* telemetry publish is best-effort */
            }
          } catch (e) {
            clearTimeout(timeoutId);
            setCardState(originalStatus, false);
            setButtonsDisabled(false);
            const reason = paintFailStatus(status, `${action} failed`, e);
            status.dataset.kind = "error";
            if (typeof opts.onNotify === "function") {
              try {
                opts.onNotify(
                  "error",
                  `Proposal ${action} failed for ${r.rule_id || "(unknown rule)"}: ${reason}`,
                  { source: "ea_panel.proposals", rule_id: r.rule_id, action },
                );
              } catch {
                /* notify must never block UI rollback */
              }
            }
          }
        });
        actions.appendChild(btn);
      }
      card.appendChild(actions);
    }
    list.appendChild(card);
  }
  host.appendChild(list);
}

function buildTable(rows, columns) {
  const table = el("table", { cls: "ea-table" });
  const thead = el("thead");
  const thr = el("tr");
  for (const c of columns) thr.appendChild(el("th", { text: c.label }));
  thead.appendChild(thr);
  table.appendChild(thead);
  const tbody = el("tbody");
  for (const r of rows) {
    const tr = el("tr");
    for (const c of columns) {
      tr.appendChild(el("td", { text: r[c.key] || "" }));
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  return table;
}

// ---------------------------------------------------------------------------
// Mount
// ---------------------------------------------------------------------------

/**
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl
 * @param {HTMLButtonElement} opts.toggleBtn
 * @param {() => { connectionPointsCsv: string, mepfRoutingCsv: string,
 *                 scenesCsv: string, supportStructureGroupsCsv: string,
 *                 buildLayersCsv: string, openclawProposalsCsv: string,
 *                 transformerReadinessReportCsv: string, publishOutputVerifyCsv: string }} opts.getUrls
 * @param {() => object} [opts.getSceneContract]
 * @param {() => object} [opts.getWorkspaceSession]
 * @param {() => object} [opts.getOrchestratorSnapshot]
 * @param {() => void} [opts.onOpenVersions]
 * @param {() => void} [opts.onOpenDocs]
 * @param {() => void} [opts.onOpenFiles]
 * @param {(prompt?: string) => void} [opts.onAskChat]
 * @param {(runId: string) => void} [opts.onRunSelect]
 * @param {(sceneId: string) => void} [opts.onSceneSelect]
 * @param {(laneIds: string[]) => Promise<any>} [opts.onExecuteLanes]
 * @param {(spacesKey: string) => Promise<string>} [opts.onSignDownload]
 * @param {() => boolean} [opts.canExecute]
 * @param {() => boolean} [opts.canApprove]
 * @param {() => boolean} [opts.canAdmin]
 * @param {() => string} [opts.getKeyPrefix]
 * @param {(globalId: string) => {x:number,y:number,z:number} | null} [opts.getEntityCentroid]
 *        S7-2: host-supplied resolver that returns the live AABB
 *        centroid for an IFC GlobalId. When present, the Routing
 *        section renders an overlay coverage badge.
 * @param {(level: string, message: string, meta?: object) => void} [opts.onNotify]
 *        S8-A5: host-supplied notifier (typically the shell's
 *        `host.notify`) used to surface rollback errors from the
 *        optimistic proposal apply path.
 * @param {boolean} [opts.spine] When true (the Decide-Loop Spine's Decide
 *        stage), collapse the tab row to Console + Run Governance; all
 *        section hosts stay mounted and reachable via openSection().
 * @returns {{refreshOrchestratorIfOpen: () => void, openSection: (id: string) => void, open: () => Promise<void>}}
 */
export function mountEaPanel(opts) {
  const {
    panelEl,
    toggleBtn,
    getUrls,
    getSceneContract,
    getWorkspaceSession,
    getOrchestratorSnapshot,
    onOpenVersions,
    onOpenDocs,
    onOpenFiles,
    onAskChat,
    onRunSelect,
    onSceneSelect,
    onExecuteLanes,
    onSignDownload,
    canExecute,
  } = opts;

  // AE-D4 — proposal accept/reject/defer needs to know both the active
  // publish prefix (audit JSONL destination) and the caller's role
  // (button rendering). We surface both as opts.getKeyPrefix / opts.canApprove
  // and let the renderer wire to the gateway. Falling back to false /
  // empty string degrades gracefully into the pre-AE-D4 read-only UI.
  const canApprove = typeof opts.canApprove === "function" ? opts.canApprove : () => false;
  const canAdmin = typeof opts.canAdmin === "function" ? opts.canAdmin : () => false;
  panelEl.innerHTML = "";

  const header = el("div", { cls: "ea-header" });
  header.appendChild(el("h4", { text: "Governance" }));
  panelEl.appendChild(header);

  const subtitle = el("div", { cls: "ea-subtitle" });
  // Title is now "Governance" (matches the drawer entry + "Open governance"
  // command — one vocabulary, audit L-8); the subtitle states the function.
  subtitle.textContent =
    "Propose, review, and gate changes for this bid. Start in Console (Proposals · History · Metrics); Routing, Scenes, Build Layers, Run Governance, and Operations are secondary views.";
  panelEl.appendChild(subtitle);

  const tabsRow = el("div", { cls: "ea-tabs" });
  panelEl.appendChild(tabsRow);

  const body = el("div", { cls: "ea-body" });
  panelEl.appendChild(body);

  const sectionHosts = {};
  let activeSection = SECTION_DEFS[0].id;

  // Every section host is built unconditionally so refresh() can fill it and
  // showSection() can reveal it — even sections without a visible tab button
  // (spine mode hides Routing/Scenes/Layers/Proposals/Operations as tabs but
  // keeps them mounted + reachable as Understand sub-views).
  for (const def of SECTION_DEFS) {
    const host = el("div", {
      cls: `ea-section ea-section-${def.id}${def.id === activeSection ? "" : " ea-hidden"}`,
    });
    body.appendChild(host);
    sectionHosts[def.id] = host;
  }

  // S12 c7 — converged decisions in BOTH shells: when the host supplies a
  // register factory (classic shell; the spine mounts the same card at the
  // top of its Decide pane instead), give it a persistent slot ABOVE the
  // console's render host so refresh() re-renders never destroy the card.
  let consoleRenderHost = sectionHosts.console;
  if (typeof opts.mountRegister === "function") {
    const registerSlot = el("div", { cls: "ea-register-slot" });
    registerSlot.setAttribute("style", "margin-bottom:10px");
    const innerHost = el("div", { cls: "ea-console-render-host" });
    sectionHosts.console.appendChild(registerSlot);
    sectionHosts.console.appendChild(innerHost);
    consoleRenderHost = innerHost;
    try {
      opts.mountRegister(registerSlot);
    } catch {
      /* the register card is optional chrome */
    }
  }

  // Centralized section switch — does not depend on a tab button existing, so
  // deep-links (drawer openSection) and the spine's Understand sub-nav can
  // surface a collapsed section. Updates any tab buttons that *are* present.
  function showSection(sectionId) {
    const wanted = String(sectionId || "").trim();
    if (!wanted || !sectionHosts[wanted]) return;
    activeSection = wanted;
    for (const t of tabsRow.querySelectorAll("button.ea-tab")) {
      t.classList.toggle("is-active", t.dataset.section === wanted);
    }
    for (const [id, host] of Object.entries(sectionHosts)) {
      host.classList.toggle("ea-hidden", id !== wanted);
    }
    if (wanted === "orchestrator" && panelEl.classList.contains("visible")) {
      void refreshOrchestrator();
    }
  }

  for (const def of visibleEaSections(SECTION_DEFS, { spine: Boolean(opts.spine) })) {
    const btn = el("button", {
      cls: `ea-tab${def.id === activeSection ? " is-active" : ""}`,
      text: def.label,
    });
    btn.dataset.section = def.id;
    btn.addEventListener("click", () => showSection(def.id));
    tabsRow.appendChild(btn);
  }

  async function refresh() {
    const urls = getUrls() || {};
    const [cps, routes, scenes, groups, layers, proposals, runs, readiness, verify] = await Promise.all([
      fetchCsv(urls.connectionPointsCsv),
      fetchCsv(urls.mepfRoutingCsv),
      fetchCsv(urls.scenesCsv),
      fetchCsv(urls.supportStructureGroupsCsv),
      fetchCsv(urls.buildLayersCsv),
      fetchCsv(urls.openclawProposalsCsv),
      fetchCsv(urls.syncRunsCsv),
      fetchCsv(urls.transformerReadinessReportCsv),
      fetchCsv(urls.publishOutputVerifyCsv),
    ]);
    renderRoutingSection(sectionHosts.routing, cps, routes, {
      getEntityCentroid:
        typeof opts.getEntityCentroid === "function" ? opts.getEntityCentroid : null,
      subject: takeRoutingSubject(),
    });
    renderScenesSection(sectionHosts.scenes, scenes, groups, {
      onSceneSelect,
      sceneContract:
        typeof getSceneContract === "function" ? getSceneContract() : null,
      workspaceSession:
        typeof getWorkspaceSession === "function" ? getWorkspaceSession() : null,
    });
    renderLayersSection(sectionHosts.layers, layers);
    // S11-2: the Governance panel hosts the same proposals data
    // (zero duplicate fetches) and wraps the existing proposals renderer
    // in a 3-lane layout. The legacy Proposals tab still renders the
    // bare list so a deep-link or muscle-memory click still works while
    // the Console takes over as the default view.
    // S11-3: onHighlightInScene flows from main.js -> drawer.js -> here
    // so the expanded diff's "Highlight in 3D" button can light up the
    // matching xeokit entity. If the host doesn't wire it, the button
    // simply doesn't render (see buildProposalDiffElement).
    const _proposalsOpts = {
      canApprove,
      canAdmin,
      getKeyPrefix: typeof opts.getKeyPrefix === "function" ? opts.getKeyPrefix : null,
      onNotify: typeof opts.onNotify === "function" ? opts.onNotify : null,
      onHighlightInScene:
        typeof opts.onHighlightInScene === "function" ? opts.onHighlightInScene : null,
      // S11-6: pass the already-loaded readiness rows so the Metrics
      // lane can read the pre-computed reuse_ratio / M_t / I_s row
      // without firing a duplicate fetch.
      readinessRows: Array.isArray(readiness?.rows) ? readiness.rows : [], sourceUrl: urls.openclawProposalsCsv,
    };
    renderConsoleSection(consoleRenderHost, proposals, _proposalsOpts);
    renderProposalsSection(sectionHosts.proposals, proposals, _proposalsOpts);
    renderOrchestratorSection(
      sectionHosts.orchestrator,
      typeof getOrchestratorSnapshot === "function"
        ? await Promise.resolve(getOrchestratorSnapshot())
        : null,
      {
        onRunSelect,
        onOpenVersions,
        onOpenDocs,
        onOpenFiles,
        onAskChat,
        onExecuteLanes: async (laneIds) => {
          const res = typeof onExecuteLanes === "function" ? await onExecuteLanes(laneIds) : null;
          if (typeof refreshOrchestrator === "function") {
            await refreshOrchestrator();
          }
          return res;
        },
        onSignDownload,
        canExecute,
        canApprove,
        getKeyPrefix: typeof opts.getKeyPrefix === "function" ? opts.getKeyPrefix : null,
        readinessData: readiness,
        verifyData: verify,
        readinessUrl: urls.transformerReadinessReportCsv,
        verifyUrl: urls.publishOutputVerifyCsv,
      },
    );
    mountCommercialStandardCard(urls);
    renderOperationsSection(sectionHosts.operations, runs);
  }

  // FIDIC commercial-standard card: a thin mount into the Run Governance host
  // (logic lives in commercial_standard_ui.js; no new panel). Reuses the urls
  // already computed by the caller so refresh() stays single-getUrls. Fail-open.
  function mountCommercialStandardCard(urls) {
    try {
      const project =
        typeof opts.getKeyPrefix === "function"
          ? _slugsFromKeyPrefix(String(opts.getKeyPrefix() || "")).project
          : "";
      void mountCommercialStandard(sectionHosts.orchestrator, {
        project,
        canAdmin: typeof canAdmin === "function" ? Boolean(canAdmin()) : false,
        urls: urls || {},
        onNotify: typeof opts.onNotify === "function" ? opts.onNotify : null,
      });
    } catch {
      /* additive card; never break the Governance section */
    }
  }

  async function refreshOrchestrator() {
    const urls = getUrls() || {};
    const [readiness, verify] = await Promise.all([
      fetchCsv(urls.transformerReadinessReportCsv),
      fetchCsv(urls.publishOutputVerifyCsv),
    ]);
    renderOrchestratorSection(
      sectionHosts.orchestrator,
      typeof getOrchestratorSnapshot === "function"
        ? await Promise.resolve(getOrchestratorSnapshot())
        : null,
      {
        onRunSelect,
        onOpenVersions,
        onOpenDocs,
        onOpenFiles,
        onAskChat,
        onExecuteLanes: async (laneIds) => {
          const res = typeof onExecuteLanes === "function" ? await onExecuteLanes(laneIds) : null;
          await refreshOrchestrator();
          return res;
        },
        onSignDownload,
        canExecute,
        canApprove,
        getKeyPrefix: typeof opts.getKeyPrefix === "function" ? opts.getKeyPrefix : null,
        readinessData: readiness,
        verifyData: verify,
        readinessUrl: urls.transformerReadinessReportCsv,
        verifyUrl: urls.publishOutputVerifyCsv,
      },
    );
    mountCommercialStandardCard(urls);
  }

  toggleBtn.addEventListener("click", async () => {
    panelEl.classList.toggle("visible");
    if (panelEl.classList.contains("visible")) {
      await refresh();
    }
  });

  // Re-fetch when settings change (e.g. operator picks a new bid).
  onSettingsChange(() => {
    if (panelEl.classList.contains("visible")) {
      void refresh();
    }
  });

  // S12 c4 + post-D pulse: bid switch, decision, and ingest while visible
  // (Withdraw contract). Open always refreshes — a leftover `didLoad` left
  // Bid Review stale on the second deep-link.
  subscribeBidContext({
    isVisible: () => panelEl.classList.contains("visible"),
    refresh,
    also: ["decision:row_added", "ingest:row_added"],
  });

  return {
    refreshOrchestratorIfOpen() {
      if (!panelEl.classList.contains("visible")) return;
      void refreshOrchestrator();
    },
    openSection(sectionId, opts = {}) {
      const subject = String(opts?.subject || "").trim();
      setRoutingSubject(subject || null);
      showSection(sectionId);
      if (sectionId === "routing" && subject) void refresh();
    },
    /**
     * Open = VISIBLE + refetch. The data-only version left deep-links
     * ("Open Bid Review →") on a mounted but invisible overlay — same
     * bug class the mission walk caught on Withdraw.
     */
    async open() {
      panelEl.classList.add("visible");
      await refresh();
    },
  };
}
