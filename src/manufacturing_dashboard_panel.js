/**
 * Platform Command = Shared problem board (Issue · SOS ⑤). Sealed identity:
 * ranked team work signals — never agent scorecards, never a PM board.
 * Read-only aggregate from the gateway.
 */
import { tr } from "./i18n.js";
import { rememberCommandGlance } from "./chat_climb_doctor.js";
import { createCommandPresence } from "./platform_command_presence.js";
import { attachReturnScoreboard } from "./return_scoreboard.js";
import { bindPlatformCommandBid, _gatewayFetch } from "./manufacturing_gateway.js";
import { isBidMoved, noteOpenBid } from "./bid_scoped_fetch.js";
import { resolveBidApiPrefix } from "./bid_api_prefix.js";
import { parseBidPrefixForViewer } from "./versions_panel.js";
import { appendPathwayDepth, pathwayButton } from "./pathway_button.js";
import { appendViewerRoleWait, paintViewerRoleWait } from "./platform_command_role_wait.js";
import {
  bidContext,
  dfmaState,
  dfmaGate,
  processWaiting,
  bidNeedsProcess,
  bidHasOpenable,
  partsBankPartTypes,
  reuseRatio,
} from "./state/stores.js";
import {
  fetchLoopContext,
  notePartsBankFromLoopContext,
} from "./loop_context_client.js";
import { fetchIngestCapabilities } from "./ingest_capabilities.js";
import { noteExtractionEvidence } from "./extraction_deficiency_board.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { isSosPatternGreen } from "./sos_doctrine.js";
import { resolveUpstreamPathway } from "./sos_upstream_ux.js";
import { _listOrders } from "./procurement_panel.js";
import { fetchDecisionRegister } from "./decision_register_card.js";
import { buildProductionCommandModel } from "./production_command_model.js";
import { renderProductionCommandOverview } from "./production_command_overview.js";
import { renderProductionCommandSchedule } from "./production_command_schedule.js";
import { renderProductionCommandRuntime } from "./production_command_runtime.js";
import { renderProductionCommandStreams } from "./production_command_streams.js";
import {
  buildPlatformGlanceModel,
  countDeliverablesAwaiting,
  renderPlatformCommandHub,
} from "./platform_command_hub.js";
import {
  buildSharedProblemBoard,
  renderSharedProblemBoard,
} from "./platform_problem_board.js";
import { noteFffWipStreams, fffWipStillOwedFromCache } from "./platform_fff_wip.js";
import { resolveFffStreamsForPaint } from "./fff_streams_resolve.js";
import { renderPlatformFffFileTray } from "./platform_fff_file_tray.js";
import { formatLiveCadenceAgeFromCache } from "./platform_command_live_cadence.js";
import {
  createPlatformCommandLive,
  renderClimbPulse,
  PLATFORM_COMMAND_PULSE_MS,
} from "./platform_command_live.js";
import { renderPlatformUseCaseRail } from "./platform_use_case_rail.js";
import {
  ensurePlatformCommandStyles,
} from "./platform_command_chrome.js";
import { paintPlatformCommandNextFromBoard } from "./platform_command_next_bridge.js";
import {
  patchPlatformCommandOnline,
  platformCommandPaintKey,
} from "./platform_command_paint_key.js";
import {
  activateProjectForCommand,
  buildMyProjectsModel,
  fetchMyProjects,
  renderMyProjectsPicker,
} from "./my_projects.js";
import { bidIsOpened } from "./runtime_waiting_on.js";
import { snapshotAlreadyOpen } from "./opened_loop_guard.js";
import { commandFacePrefix } from "./command_face_prefix.js";
import { waitingFromCommandStores } from "./platform_command_waiting.js";
import { openedClimbPathwayItems } from "./opened_climb_pathways.js";
import { markPlatformCommandVisited } from "./day_one_parts_evidence.js";
import { mountPatternClimbStrip } from "./pattern_climb_handoff.js";
import { renderOneMoveFromBoard, buildFullBoardDisclosure } from "./one_move_face.js";
import { fetchPresence } from "./presence_client.js";

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.style) node.style.cssText = opts.style;
  if (opts.dataset) {
    for (const [k, v] of Object.entries(opts.dataset)) node.dataset[k] = String(v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

/** @param {string} status */
export function governanceLabel(status) {
  switch (String(status || "").toLowerCase()) {
    case "ok":
      return tr("Governance OK");
    case "warning":
      return tr("Governance warning");
    case "breach":
      return tr("Governance breach");
    default:
      return tr("Governance unknown");
  }
}

/** @param {string} status */
export function governanceColor(status) {
  switch (String(status || "").toLowerCase()) {
    case "ok":
      return "var(--lux-go, #5ec06d)";
    case "warning":
      return "var(--lux-next, #d6a84b)";
    case "breach":
      return "var(--lux-act, #e95c5c)";
    default:
      return "var(--lux-text-muted, #9aa1ad)";
  }
}

function _chip(label, value, color) {
  return el("div", { style: "display:flex;flex-direction:column;gap:2px;min-width:88px" }, [
    el("span", {
      text: label,
      style: "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#9aa1ad)",
    }),
    el("span", {
      text: String(value),
      style: `font-size:var(--lux-fs-md, 1rem);font-weight:600;color:${color || "var(--lux-text,#e5e7eb)"}`,
    }),
  ]);
}

/**
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl
 * @param {HTMLElement} [opts.toggleBtn]
 * @param {() => string} opts.getActivePrefix
 * @returns {{ open: () => void, refresh: () => Promise<void>, dispose: () => void }}
 */
export function mountManufacturingDashboardPanel({ panelEl, toggleBtn, getActivePrefix: _rawActivePrefix }) {
  if (!panelEl) return { open() {}, refresh: async () => {}, dispose() {} };
  const getActivePrefix = () => resolveBidApiPrefix(_rawActivePrefix);
  bindPlatformCommandBid(getActivePrefix);

  panelEl.innerHTML = "";
  panelEl.classList.add("mfg-dash-panel");
  ensurePlatformCommandStyles(panelEl.ownerDocument || document);

  const head = el("div", { cls: "step-dec-head" }, [
    el("h3", { text: tr("Platform Command") }),
    el("p", {
      cls: "vlink-why",
      style: "margin:0 0 4px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:700;color:#e8eef8",
      text: tr("Command centre · Shared problem board"),
      dataset: {
        platformOutcomesFace: "1",
        platformCommandIdentity: "shared_problem_board",
      },
    }),
  ]);
  const refreshBtn = el("button", {
    text: tr("Refresh"),
    style:
      "background:linear-gradient(180deg,#2a3344 0%,#222833 100%);" +
      "border:1px solid #3d8bfd;color:#e8eef8;padding:5px 12px;border-radius:6px;" +
      "cursor:pointer;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600",
  });
  refreshBtn.type = "button";
  head.appendChild(refreshBtn);
  const scoreboard = attachReturnScoreboard(head, { onRetry: () => refresh({ force: true }) });

  const useCaseHost = el("section", { cls: "platform-use-case-rail-host" });
  const useCaseDisclosure = el("details", {
    cls: "platform-use-case-disclosure",
    style: "margin:0 0 8px",
  });
  useCaseDisclosure.open = true;
  useCaseDisclosure.append(
    el("summary", {
      text: tr("Use case and pathways"),
      style: "cursor:pointer;font-size:var(--lux-fs-xs, 0.8rem);color:#c5d0e0;font-weight:600",
    }),
    useCaseHost,
  );
  const status = el("div", { cls: "vlink-why", text: "" });
  // Teamwork face (MISSION_DOD.md §4): says where the machine is; clears on lost context.
  const machinePresence = createCommandPresence();
  const presenceHost = machinePresence.host;
  const liveAge = el("div", {
    cls: "vlink-why",
    dataset: { role: "platform-command-age" },
    style: "margin:0 0 6px;font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#9aa1ad)",
    text: "",
  });
  const pulseHost = el("div", { cls: "platform-command-climb-pulse-host", dataset: { role: "platform-command-climb-pulse-host" } });
  pulseHost.hidden = true;
  const myProjectsHost = el("section", { cls: "my-projects-host" });
  const hubHost = el("section", { cls: "platform-command-hub-host" });
  const nextHost = el("section", { cls: "platform-command-next-host", dataset: { role: "platform-command-next-host" } });
  const problemBoardHost = el("section", { cls: "platform-problem-board-host" });
  const fffFileTrayHost = el("section", { cls: "platform-fff-file-tray-host", dataset: { role: "platform-fff-file-tray-host" } });
  const overviewHost = el("section", { cls: "production-command-overview-host" });
  const streamsHost = el("section", { cls: "production-command-streams-host" });
  const runtimeHost = el("section", { cls: "production-command-runtime-host" });
  const scheduleHost = el("section", { cls: "production-command-schedule-host" });
  const summaryHost = el("div", { cls: "mfg-dash-summary" });
  const bidsHost = el("div", { cls: "mfg-dash-bids" });
  const actions = el("div", { cls: "step-dec-actions" });
  // Use case → glance → amber NEXT → shared problems → modalities → detail.
  renderPlatformUseCaseRail(useCaseHost);
  const climbHost = el("div", { cls: "platform-command-pattern-climb-host" });
  const oneMoveHost = el("section", { cls: "platform-one-move-host", dataset: { role: "platform-one-move-host" } });
  // One Move face first; everything it de-echoes stays behind the disclosure.
  const fullBoard = buildFullBoardDisclosure(document, [
    useCaseDisclosure,
    climbHost,
    hubHost,
    nextHost,
    problemBoardHost,
    fffFileTrayHost,
    streamsHost,
    overviewHost,
    runtimeHost,
    scheduleHost,
    summaryHost,
    bidsHost,
  ]);
  panelEl.append(
    head,
    oneMoveHost,
    status,
    presenceHost,
    liveAge,
    pulseHost,
    myProjectsHost,
    fullBoard,
    actions,
  );
  mountPatternClimbStrip(climbHost);

  function _clearGlanceHosts() {
    oneMoveHost.replaceChildren();
    hubHost.replaceChildren();
    nextHost.replaceChildren();
    nextHost.hidden = true;
    problemBoardHost.replaceChildren();
    renderPlatformFffFileTray(fffFileTrayHost, { noOpen: true });
    overviewHost.replaceChildren();
    streamsHost.replaceChildren();
    runtimeHost.replaceChildren();
    scheduleHost.replaceChildren();
    summaryHost.replaceChildren();
    bidsHost.replaceChildren();
  }

  let open = false;
  /** @type {object|null} */
  let lastLiveSnapshot = null;
  let pulseClearTimer = null;
  /** @type {string} */
  let lastPaintKey = "";
  /** @type {string} */
  let myProjectsPaintedFor = "";

  const setStatus = (t) => {
    status.textContent = t || "";
  };

  const live = createPlatformCommandLive({
    isVisible: () => open && panelEl.classList.contains("visible"),
    refresh: () => refresh(),
    getSnapshot: () => lastLiveSnapshot,
    onDelta: (delta) => {
      const pulsed =
        fffWipStillOwedFromCache()
          ? { ...delta, pathwayId: "manufacturing" }
          : delta;
      renderClimbPulse(pulseHost, pulsed);
      if (pulseClearTimer != null && typeof clearTimeout === "function") {
        clearTimeout(pulseClearTimer);
      }
      if (typeof setTimeout === "function") {
        pulseClearTimer = setTimeout(() => {
          pulseHost.replaceChildren();
          pulseHost.hidden = true;
          pulseClearTimer = null;
        }, PLATFORM_COMMAND_PULSE_MS);
      }
    },
    onAgeTick: (label) => {
      // Age tick only fires while live is running — do not close over `live` here (TDZ).
      const owed = fffWipStillOwedFromCache();
      liveAge.textContent = formatLiveCadenceAgeFromCache(label);
      liveAge.classList.add("platform-command-age");
      liveAge.dataset.live = "1";
      if (owed) liveAge.dataset.fffOwed = "1";
      else delete liveAge.dataset.fffOwed;
    },
  });

  function _patternGreen() {
    try {
      return isSosPatternGreen(dfmaState.get()?.sosLadder);
    } catch {
      return false;
    }
  }

  function renderEmptyPathways(patternGreen = _patternGreen()) {
    const green = Boolean(patternGreen);
    const opened = bidIsOpened(bidContext.get?.() || null) || snapshotAlreadyOpen();
    // Journey Clarity: one primary + at most one quiet secondary from climb
    // pathways; mid-ladder Outputs/PO stay Pattern-gated below.
    const items = openedClimbPathwayItems({
      bidOpened: opened,
      includeLoop: true,
      includeStep: false,
      includeFactories: false,
    }).map((it) => ({ ...it, label: tr(it.label) }));
    for (const mid of [
      { panelId: "onm", label: tr("Open the naming list (ONM) →") },
      { panelId: "outputs", label: tr("Open Outputs →") },
      { panelId: "procurement", label: tr("Open Purchase Orders →") },
    ]) {
      const resolved = resolveUpstreamPathway(mid.panelId, green);
      items.push({
        label: resolved.gated
          ? tr("Finish pattern first → Loop Monitor")
          : mid.label,
        id: resolved.id,
        quiet: true,
      });
    }
    appendPathwayDepth(actions, items, {
      faceCount: 2,
      moreLabel: tr("More pathways"),
    });
  }

  function renderSummary(summary) {
    summaryHost.replaceChildren();
    const s = summary || {};
    const row = el("div", {
      style: "display:flex;flex-wrap:wrap;gap:14px;margin:8px 0 12px;padding:10px;" +
        "border:1px solid var(--lux-border,#2c2f36);border-radius:8px;" +
        "background:var(--lux-bg-1,#16181d)",
    });
    row.append(
      _chip(tr("Total bids"), s.total_bids ?? 0),
      _chip(tr("With production data"), s.bids_with_production_data ?? 0),
      _chip(tr("All production items"), s.total_production_items ?? 0),
      _chip(
        tr("All fabricatable"),
        s.total_fabricatable_items ?? 0,
        Number(s.total_fabricatable_items) > 0 ? "var(--lux-go, #5ec06d)" : undefined,
      ),
      _chip(tr("All batches"), s.total_batches ?? 0),
      _chip(tr("All aligned factories"), s.total_aligned_factories ?? 0, "var(--lux-teal, #46c7b8)"),
    );
    summaryHost.appendChild(row);

    const gov = s.governance_summary && typeof s.governance_summary === "object"
      ? s.governance_summary
      : {};
    const govKeys = Object.keys(gov);
    if (govKeys.length) {
      const govRow = el("div", {
        cls: "vlink-why",
        text: `${tr("Governance status")}: ${govKeys
          .map((k) => `${governanceLabel(k)} × ${gov[k]}`)
          .join(" · ")}`,
      });
      summaryHost.appendChild(govRow);
    }
  }

  function renderBids(bids) {
    bidsHost.replaceChildren();
    bidsHost.appendChild(
      el("div", { cls: "po-odoo-head", text: tr("Bid breakdown") }),
    );
    if (!bids.length) {
      bidsHost.appendChild(
        el("div", {
          cls: "vlink-why",
          text: snapshotAlreadyOpen()
            ? tr(
                "Production metrics wait on Pattern green. Next: finish the pattern in Loop Monitor.",
              )
            : tr(
                "No production numbers yet. Next: Process and Open a bid in Versions, then open Loop Monitor.",
              ),
        }),
      );
      renderEmptyPathways();
      return;
    }

    for (const b of bids) {
      const bidId = String(b.bid_id || "").trim() || "—";
      const color = governanceColor(b.governance_status);
      const card = el("div", {
        style:
          "padding:10px;border:1px solid var(--lux-border,#2c2f36);border-radius:8px;" +
          "background:var(--lux-bg-1,#16181d);margin-bottom:8px",
      });
      const title = el("div", {
        style: "display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px",
      }, [
        el("strong", { text: bidId, style: "font-size:var(--lux-fs-sm, 0.875rem)" }),
        el("span", {
          text: governanceLabel(b.governance_status),
          style:
            `padding:2px 8px;border-radius:999px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;` +
            `background:${color}22;color:${color}`,
        }),
      ]);
      const chips = el("div", { style: "display:flex;flex-wrap:wrap;gap:12px" }, [
        _chip(tr("Production items"), b.total_production_items ?? 0),
        _chip(
          tr("Fabricatable"),
          b.fabricatable_items ?? 0,
          Number(b.fabricatable_items) > 0 ? "var(--lux-go, #5ec06d)" : undefined,
        ),
        _chip(tr("Batches"), b.batches_count ?? 0),
        _chip(tr("Aligned factories"), b.aligned_factories ?? 0, "var(--lux-teal, #46c7b8)"),
      ]);
      card.append(title, chips);
      bidsHost.appendChild(card);
    }
  }

  async function _fetchDeliverablesPayload(prefix) {
    if (!prefix) return null;
    try {
      const r = await _gatewayFetch(
        `/v1/deliverables?prefix=${encodeURIComponent(prefix)}`,
      );
      if (r.status === 404) return { disabled: true, deliverables: [] };
      if (!r.ok) return null;
      return await r.json();
    } catch {
      return null;
    }
  }

  async function _paintMyProjects(currentProject, { force = false } = {}) {
    const projectKey = String(currentProject || "");
    // Poll must not rebuild My projects every ~12s — that flicker feels like flaky UI.
    if (
      !force &&
      myProjectsPaintedFor === projectKey &&
      myProjectsHost.childElementCount > 0
    ) {
      return;
    }
    try {
      const payload = await fetchMyProjects();
      renderMyProjectsPicker(myProjectsHost, {
        model: buildMyProjectsModel(payload, currentProject),
        onActivate: async (slug) => {
          renderMyProjectsPicker(myProjectsHost, {
            model: buildMyProjectsModel(payload, currentProject),
            busyProject: slug,
          });
          setStatus(tr("Opening project for Platform Command…"));
          const result = await activateProjectForCommand(slug, {
            currentPrefix: String((getActivePrefix && getActivePrefix()) || ""),
          });
          if (!result.ok && result.reason === "no_bids") {
            status.replaceChildren(
              document.createTextNode(
                tr("No bids in that project yet — open Versions to Request reprocess / Open."),
              ),
              document.createTextNode(" "),
              pathwayButton(tr("Open Versions →"), { id: "versions" }),
            );
            await _paintMyProjects(currentProject);
            return;
          }
          myProjectsPaintedFor = "";
          void refresh({ force: true });
        },
      });
      myProjectsPaintedFor = projectKey;
    } catch (e) {
      const statusCode = Number(e?.status) || 0;
      myProjectsHost.replaceChildren();
      myProjectsPaintedFor = "";
      if (statusCode === 401 || statusCode === 403) {
        paintViewerRoleWait(
          myProjectsHost,
          tr(
            "My projects needs project access (viewer or higher) — ask an admin to add you. Chat → Settings is only the IT connection check.",
          ),
        );
      } else {
        myProjectsHost.appendChild(
          el("div", {
            cls: "vlink-why",
            text: `${tr("Could not load My projects")}: ${e?.message || e}`,
          }),
        );
        myProjectsHost.appendChild(pathwayButton(tr("Open Versions →"), { id: "versions" }));
      }
    }
  }

  /**
   * @param {{ force?: boolean }} [opts]
   * force=true on manual Refresh / bid switch — always rebuild DOM.
   * Quiet polls skip paint when the fingerprint is unchanged (stability).
   */
  async function refresh(opts = {}) {
    scoreboard.clear();
    noteOpenBid(() => String((getActivePrefix && getActivePrefix()) || ""));
    const force = Boolean(opts.force);
    // Sticky paint: keep hub/board/streams visible during fetch.
    const hadGlance = hubHost.childElementCount > 0;

    const prefix = String((getActivePrefix && getActivePrefix()) || "").trim();
    const parsed = parseBidPrefixForViewer(prefix);
    const project = parsed?.project || "";
    const activeBid = parsed?.bid || "";

    void _paintMyProjects(project, { force });

    if (!project) {
      actions.replaceChildren();
      _clearGlanceHosts(); machinePresence.clear(); scoreboard.clear();
      lastPaintKey = "";
      setStatus(tr("Pick a project below, or open Versions to Request reprocess / Open a bid."));
      actions.appendChild(pathwayButton(tr("Open Versions →"), { id: "versions" }));
      return;
    }

    // Quiet background poll: never flash "Refreshing…" — that was the flaky feel.
    if (!hadGlance) setStatus(tr("Loading Platform Command…"));
    // The bid is known before the board answers — bid sections follow it now (field 2026-11-03).
    machinePresence.noteOpen(project, prefix);
    try {
      const r = await _gatewayFetch(
        `/v1/projects/${encodeURIComponent(project)}/dashboard/production-command`,
      );
      if (r.status === 404) {
        actions.replaceChildren();
        // The board failed, not the bid: bid sections read the open bid themselves (field 2026-10-14).
        _clearGlanceHosts(); machinePresence.note(project, prefix); scoreboard.clear();
        lastPaintKey = "";
        setStatus("");
        scoreboard.unavailable(tr("Platform Command is not available on this site."));
        renderEmptyPathways();
        return;
      }
      if (r.status === 401 || r.status === 403) {
        actions.replaceChildren();
        _clearGlanceHosts(); machinePresence.note(project, prefix); scoreboard.clear();
        lastPaintKey = "";
        setStatus(tr("Platform Command needs the viewer role on this project — ask an admin to add you. Chat → Settings is only the IT connection check."));
        appendViewerRoleWait(actions);
        return;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);

      const data = await r.json();
      const resolvedBid =
        !activeBid || activeBid === "_legacy"
          ? String(data?.platform_glance?.focus_bid_id || data?.bids?.[0]?.bid_id || activeBid || "")
          : activeBid;
      const resolvedPrefix = commandFacePrefix(
        resolvedBid && resolvedBid !== "_legacy"
          ? prefix && !prefix.endsWith("/_legacy") && parseBidPrefixForViewer(prefix)?.bid === resolvedBid
            ? prefix
            : `luxon/${project}/${resolvedBid}`
          : prefix,
      );
      // Chat climb doctor answers "why is the board blank?" from this glance;
      // machine presence rides the same refresh — best-effort, never blocks.
      rememberCommandGlance(data);
      machinePresence.note(project, resolvedPrefix);
      void scoreboard.refresh(data.viewer_failures);
      const [ordersResult, decisionsResult, presenceResult, deliverablesResult, loopCtxResult, capsResult] =
        await Promise.allSettled([
          resolvedBid && resolvedPrefix ? _listOrders(resolvedPrefix) : Promise.resolve(null),
          resolvedBid
            ? fetchDecisionRegister(project, resolvedBid, { openOnly: true, limit: 50 })
            : Promise.resolve(null),
          fetchPresence(project),
          resolvedBid && resolvedPrefix ? _fetchDeliverablesPayload(resolvedPrefix) : Promise.resolve(null),
          resolvedBid && resolvedPrefix
            ? fetchLoopContext(resolvedPrefix, _gatewayFetch)
            : Promise.resolve(null),
          fetchIngestCapabilities(),
        ]);
      const orders = ordersResult.status === "fulfilled" ? ordersResult.value : null;
      const decisions = decisionsResult.status === "fulfilled" ? decisionsResult.value : null;
      const online =
        presenceResult.status === "fulfilled" && Array.isArray(presenceResult.value)
          ? presenceResult.value
          : null;
      const deliverablesPayload =
        deliverablesResult.status === "fulfilled" ? deliverablesResult.value : null;
      const loopContext =
        loopCtxResult.status === "fulfilled" ? loopCtxResult.value : null;
      const caps = capsResult.status === "fulfilled" ? capsResult.value : null;
      notePartsBankFromLoopContext(loopContext);
      const model = buildProductionCommandModel(data, { activeBid: resolvedBid, orders, decisions });
      // FFF stage honesty: never paint blank when OE already read streams.
      model.streams = resolveFffStreamsForPaint({
        productionStreams: model.streams,
        loopContext,
      });
      try {
        noteExtractionEvidence(model.extraction);
      } catch {
        /* cache is best-effort */
      }
      // Prefer bid SOS from the command payload (sticky-store honesty).
      let sosLadder = model.activeBid?.sos || null;
      if (!sosLadder) {
        try {
          sosLadder = dfmaState.get?.()?.sosLadder || null;
        } catch {
          sosLadder = null;
        }
      }
      const deliverablesAwaiting = countDeliverablesAwaiting(deliverablesPayload);
      try {
        noteFffWipStreams(model.streams, Boolean(model.patternGreen));
      } catch {
        /* cache is best-effort */
      }
      const glance = buildPlatformGlanceModel({
        platformGlance: data.platform_glance,
        commandModel: model,
        waiting: waitingFromCommandStores({ deliverablesAwaiting, sosLadder }),
        sosLadder,
        liveArmed: live.isRunning(),
        fffWipOwed: fffWipStillOwedFromCache(),
        onlineCount: online == null ? null : online.length,
        deliverablesAwaiting,
      });
      const problemBoard = buildSharedProblemBoard({
        glance,
        risks: model.risks,
        streams: model.streams,
        patternGreen: model.patternGreen,
        hasOpenable: Boolean(bidHasOpenable.get?.()),
        needsProcess: Boolean(bidNeedsProcess.get?.()),
        processWaiting: Boolean(processWaiting.get?.()),
        gate: dfmaGate.get?.() || null,
        loopContext,
        partTypes: partsBankPartTypes.get?.() ?? null,
        extraction: model.extraction,
        dwgConvertLive: caps && typeof caps.dwgConvertLive === "boolean"
          ? caps.dwgConvertLive
          : undefined,
        sosLadder: sosLadder,
        // Explicit — Files-selected project/bid without Versions Open must not
        // look "opened" via a stale store read alone (Platform ↔ Versions loop).
        bidContext: bidContext.get?.() || null,
        decisions,
        climb: model.activeBid?.climb || null,
        deliverables: deliverablesPayload,
        asOf: String(bidContext.get?.()?.version || "").trim(),
      });
      const paintKey = platformCommandPaintKey(glance, problemBoard, model);

      lastLiveSnapshot = {
        openCount: problemBoard.openCount,
        climbPass: glance.climbPass,
        climbLine: glance.climbLine || glance.sosLine || "",
        climbPathwayId: glance.climbPathwayId || glance.sosPanelId || "loop_monitor",
      };
      live.markRefreshed();

      // Same face as last paint → leave DOM alone (only patch Online now).
      if (!force && hadGlance && paintKey === lastPaintKey) {
        patchPlatformCommandOnline(hubHost, glance.onlineCount);
        return;
      }
      lastPaintKey = paintKey;

      actions.replaceChildren();
      renderOneMoveFromBoard(oneMoveHost, problemBoard, bidContext.get?.() || null);
      renderPlatformCommandHub(hubHost, {
        ...glance,
        depthStage: problemBoard.depthStages?.active || "",
      });
      // §28 R1 — the viewer's own failure reports, counted on the gateway.
      void import("./viewer_failures.js")
        .then((m) => m.appendViewerFailuresLine(hubHost, data.viewer_failures))
        .catch(() => {});
      paintPlatformCommandNextFromBoard(nextHost, glance, problemBoard);
      renderSharedProblemBoard(problemBoardHost, problemBoard);
      renderPlatformFffFileTray(fffFileTrayHost, {
        streams: model.streams,
        patternGreen: Boolean(model.patternGreen),
        wipProblems: problemBoard.problems,
        depthActive: problemBoard.depthStages?.active || "",
        depthCaption: problemBoard.depthStages?.caption || "",
      });

      setStatus(
        `${project} · ${model.summary.totalBids} ${tr("bid(s)")} · ` +
          `${model.summary.zeroHoldPointBids}/${model.summary.totalBids} ${tr("Zero Hold Points")}` +
          ` · ${problemBoard.openCount} ${tr("open problems")}`,
      );
      renderProductionCommandOverview(overviewHost, model);
      renderProductionCommandStreams(streamsHost, {
        ...model,
        reuseRatio: reuseRatio.get?.() ?? null,
        bidOpened: bidIsOpened(bidContext.get?.() || null) || snapshotAlreadyOpen(),
      });
      renderProductionCommandRuntime(runtimeHost, model);
      renderProductionCommandSchedule(scheduleHost, model.activeBid);

      if (model.showProductionMetrics) {
        const bids = model.bids.map((bid) => ({
          bid_id: bid.bid_id,
          ...(bid.manufacturing || {}),
        }));
        const totalFabricatable = bids.reduce(
          (sum, bid) => sum + (Number(bid.fabricatable_items) || 0),
          0,
        );
        const governanceSummary = {};
        for (const bid of bids) {
          const key = String(bid.governance_status || "unknown");
          governanceSummary[key] = (governanceSummary[key] || 0) + 1;
        }
        renderSummary({
          total_bids: model.summary.totalBids,
          bids_with_production_data: model.summary.bidsWithProductionData,
          total_production_items: model.summary.totalProductionItems,
          total_fabricatable_items: totalFabricatable,
          total_batches: model.summary.totalBatches,
          total_aligned_factories: model.summary.totalAlignedFactories,
          governance_summary: governanceSummary,
        });
        renderBids(bids);
      } else {
        bidsHost.replaceChildren();
        bidsHost.appendChild(
          el("div", {
            cls: "vlink-why",
            text: model.patternGreen
              ? tr("Production metrics are not released for this project yet. Next: open Outputs.")
              : tr(
                  "Production metrics wait on Pattern green. Next: finish the pattern in Loop Monitor.",
                ),
          }),
        );
        renderEmptyPathways(model.patternGreen);
      }
    } catch (e) {
      if (isBidMoved(e)) return void live.requestRefresh(); // cancelled by a bid move — read the bid now open
      // Keep sticky face on transient errors — only update status + a retry path.
      if (!hadGlance) {
        actions.replaceChildren();
        actions.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
      }
      setStatus("");
      scoreboard.unavailable(e?.message || String(e));
    }
  }

  refreshBtn.addEventListener("click", () => {
    // Manual Refresh always rebuilds; quiet polls skip unchanged paint.
    void refresh({ force: true });
  });

  // Re-paint when the global openable probe lands after bid switch (V2c).
  let signalListen = false;
  const signalUnsubs = [bidHasOpenable, bidNeedsProcess, processWaiting]
    .filter((s) => s && typeof s.subscribe === "function")
    .map((s) =>
      s.subscribe(() => {
        if (!signalListen || !open) return;
        live.requestRefresh();
      }),
    );
  signalListen = true;

  const busTopics = [
    TOPICS.BID_CONTEXT_CHANGED,
    TOPICS.DFMA_STATE_UPDATED,
    TOPICS.DECISION_ROW_ADDED,
    TOPICS.AUTONOMY_ACCEPTED,
    TOPICS.RUNTIME_OBJECTIVE_CHANGED,
  ];
  const busUnsubs = busTopics.map((topic) =>
    eventBus.subscribe(topic, () => {
      if (!open) return;
      if (topic === TOPICS.BID_CONTEXT_CHANGED) {
        lastPaintKey = "";
        myProjectsPaintedFor = "";
      }
      live.requestRefresh();
    }),
  );
  const unsubBid = subscribeBidContext({
    isVisible: () => open && panelEl.classList.contains("visible"),
    refresh: () => {
      lastPaintKey = "";
      myProjectsPaintedFor = "";
      live.requestRefresh();
    },
    also: ["ingest:row_added"],
  });

  const notePlatformVisit = () => {
    try {
      markPlatformCommandVisited(bidContext.get?.() || null);
    } catch {
      /* store optional */
    }
  };

  function doOpen() {
    open = true;
    panelEl.classList.add("visible");
    notePlatformVisit();
    live.start();
  }

  function doClose() {
    open = false;
    panelEl.classList.remove("visible");
    live.stop();
    liveAge.textContent = ""; machinePresence.clear(); scoreboard.clear();
  }

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      if (panelEl.classList.contains("visible")) {
        doClose();
      } else {
        doOpen();
      }
    });
  }

  return {
    open: doOpen,
    refresh,
    dispose() {
      doClose();
      signalListen = false;
      for (const u of signalUnsubs) {
        try {
          u();
        } catch {
          /* idempotent */
        }
      }
      for (const u of busUnsubs) {
        try {
          u?.();
        } catch {
          /* idempotent */
        }
      }
      try {
        unsubBid?.();
      } catch {
        /* idempotent */
      }
      if (pulseClearTimer != null && typeof clearTimeout === "function") {
        clearTimeout(pulseClearTimer);
        pulseClearTimer = null;
      }
    },
  };
}
