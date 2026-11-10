/**
 * Live board — project pulse: who's online now + bid rows.
 *
 * One job: glanceable project activity. Reuses GET /v1/projects/{p}/dashboard
 * and presence heartbeats. No emoji metric cards. Cold/empty = honest pathway.
 */

import { tr } from "./i18n.js";
import { attachPanelCloseButton } from "./panel_dismiss.js";
import { parseBidPrefixForViewer } from "./versions_panel.js";
import { pathwayButton } from "./pathway_button.js";
import { showNextStep } from "./next_steps/index.js";
import { heartbeatPresence, subscribePresence } from "./presence_client.js";
import { presenceFaceName, renderPresenceStack } from "./presence_stack.js";
import { bidContext, activeStage } from "./state/stores.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { followBidPulse } from "./panel_bid_events.js";
import { selectBidPrefix } from "./state/prefix_selector.js";

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.style) node.style.cssText = opts.style;
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

/**
 * Resolve project (+ bid) for Live board. Prefix first, then bidContext.
 * Pure-ish helper for unit tests.
 * @param {string} prefix
 * @param {object|null|undefined} ctx
 * @returns {{ project: string, bid: string }}
 */
export function resolveLiveBoardProject(prefix, ctx) {
  const parsed = parseBidPrefixForViewer(String(prefix || "").trim());
  const fromPrefix = String(parsed?.project || "").trim();
  const bidFromPrefix = String(parsed?.bid || "").trim();
  if (fromPrefix) {
    return { project: fromPrefix, bid: bidFromPrefix };
  }
  const project = String(ctx?.project || "").trim();
  const bid = String(ctx?.bid || "").trim();
  return { project, bid };
}

async function _gw(path, init = {}, getOpenBid = "") {
  const { gatewayFetch } = await import("./gateway/client.js");
  return gatewayFetch(path, init, { getOpenBid, panel: "live_board" });
}

async function fetchDashboard(project, getOpenBid = "") {
  const r = await _gw(`/v1/projects/${encodeURIComponent(project)}/dashboard`, {}, getOpenBid);
  if (r.status === 404) return { disabled: true, bids: [] };
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return { disabled: false, ...(await r.json()) };
}

/**
 * Newest bid by last_updated (fallback: first listed). Pure for unit tests.
 * @param {Array<{ bid_id?: string, bid?: string, last_updated?: string }>|null|undefined} bids
 * @returns {{ bid_id?: string, bid?: string, last_updated?: string }|null}
 */
export function pickLatestBid(bids) {
  const list = Array.isArray(bids) ? bids.filter((b) => b && typeof b === "object") : [];
  if (!list.length) return null;
  const ranked = list.slice().sort((a, b) => {
    const ta = Date.parse(String(a.last_updated || "")) || 0;
    const tb = Date.parse(String(b.last_updated || "")) || 0;
    return tb - ta;
  });
  return ranked[0] || null;
}

/**
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl
 * @param {HTMLElement} [opts.toggleBtn]
 * @param {() => string} opts.getActivePrefix
 * @returns {{ open: () => void, refresh: () => Promise<void>, dispose: () => void }}
 */
export function mountLiveBoardPanel({ panelEl, toggleBtn, getActivePrefix }) {
  if (!panelEl) return { open() {}, refresh: async () => {}, dispose() {} };

  panelEl.innerHTML = "";
  panelEl.classList.add("live-board-panel");

  const headTitle = el("div", {
    cls: "step-dec-head",
    style: "display:flex;align-items:center;gap:8px",
  });
  headTitle.appendChild(el("h3", { text: tr("Live board") }));
  attachPanelCloseButton(panelEl, headTitle, {
    onClose: () => doClose(),
  });
  const headBlurb = el("p", {
    cls: "vlink-why",
    text: tr("Who is online on this project, and bid pulse from the project dashboard."),
  });
  const status = el("div", { cls: "vlink-why", text: "" });
  const onlineHost = el("div", { cls: "live-board-online" });
  const bidsHost = el("div", { cls: "live-board-bids" });
  const actions = el("div", { cls: "step-dec-actions" });
  panelEl.append(headTitle, headBlurb, status, onlineHost, bidsHost, actions);

  let open = false;
  let presencePulse = null;
  let unsubscribePresence = null;
  let activeProject = "";
  let activeBid = "";
  let lastBidCount = 0;
  let lastOnline = [];
  let refreshGen = 0;

  const setStatus = (t) => {
    status.textContent = t || "";
  };

  function renderOnline(online) {
    lastOnline = Array.isArray(online) ? online : [];
    onlineHost.replaceChildren();
    onlineHost.appendChild(el("div", { cls: "po-odoo-head", text: tr("Online now") }));
    const stack = el("div", {});
    onlineHost.appendChild(stack);
    if (!lastOnline.length) {
      onlineHost.appendChild(
        el("div", {
          cls: "vlink-why",
          text: tr("No one else online — you are the only heartbeat on this project."),
        }),
      );
    } else if (lastOnline.length === 1) {
      onlineHost.appendChild(
        el("div", {
          cls: "vlink-why",
          text: `${presenceFaceName(lastOnline[0])} · ${tr("only you online")}`,
        }),
      );
    } else {
      renderPresenceStack(stack, lastOnline);
      onlineHost.appendChild(
        el("div", { cls: "vlink-why", text: `${lastOnline.length} ${tr("online")}` }),
      );
    }
    if (activeProject) {
      setStatus(
        `${activeProject} · ${lastBidCount} ${tr("bid(s)")} · ${lastOnline.length} ${tr("online")}`,
      );
    }
  }

  function stopLivePresence() {
    presencePulse?.dispose();
    presencePulse = null;
    unsubscribePresence?.();
    unsubscribePresence = null;
  }

  function startLivePresence(project, bid) {
    stopLivePresence();
    activeProject = project;
    activeBid = bid || "";
    if (!project) return;
    unsubscribePresence = subscribePresence(project, (rows) => {
      if (!open) return;
      renderOnline(rows);
    });
    const pulse = async () => {
      if (
        !open ||
        (typeof document !== "undefined" && document.visibilityState === "hidden")
      ) {
        return;
      }
      await heartbeatPresence(project, {
        bid: activeBid,
        stage: String(activeStage.get?.() || ""),
      });
    };
    void pulse();
    // N9: no timer — the bid's events and the stream's fallback tick re-pulse; the header's
    // presence session keeps the 30 s heartbeat that holds the server TTL.
    presencePulse = followBidPulse({
      getPrefix: () => String(getActivePrefix?.() || "").trim() || selectBidPrefix(),
      refresh: pulse,
      isVisible: () => open,
    });
  }

  function doClose() {
    open = false;
    panelEl.classList.remove("visible");
    stopLivePresence();
  }

  async function refresh() {
    const gen = ++refreshGen;
    actions.replaceChildren();
    bidsHost.replaceChildren();

    const prefix = String((getActivePrefix && getActivePrefix()) || "").trim();
    let ctx = null;
    try {
      ctx = bidContext.get?.() || null;
    } catch {
      ctx = null;
    }
    const { project, bid } = resolveLiveBoardProject(prefix, ctx);

    if (!project) {
      stopLivePresence();
      activeProject = "";
      onlineHost.replaceChildren();
      showNextStep(status, {
        id: "open_bid_first",
        message: tr("Open a project to see who is online and bid pulse."),
      });
      actions.appendChild(pathwayButton(tr("Open Versions →"), { id: "versions" }));
      return;
    }

    startLivePresence(project, bid);
    setStatus(tr("Loading live board…"));

    let online = [];
    let dash = { disabled: false, bids: [] };
    let connectError = false;
    let dashError = "";

    try {
      online = await heartbeatPresence(project, {
        bid,
        stage: String(activeStage.get?.() || ""),
      });
    } catch {
      online = [];
    }
    if (gen !== refreshGen || !open) return;

    try {
      dash = await fetchDashboard(
        project,
        () => String((getActivePrefix && getActivePrefix()) || "").trim(),
      );
    } catch (e) {
      if (e?.code === "bid_moved") return;
      if (
        e?.code === "not_connected" ||
        e?.code === "no_gateway" ||
        /not configured/i.test(String(e?.message || ""))
      ) {
        connectError = true;
      } else {
        dashError = String(e?.message || e);
      }
    }
    if (gen !== refreshGen || !open) return;

    renderOnline(online);

    if (connectError) {
      showNextStep(status, { id: "not_connected" });
      actions.appendChild(pathwayButton(tr("Connect in Chat settings →"), { id: "chat" }));
      return;
    }

    if (dash.disabled) {
      setStatus(tr("Project dashboard is not available on this gateway."));
      actions.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
      return;
    }

    if (dashError) {
      setStatus(`${tr("Live board failed")}: ${dashError}`);
      if (/HTTP 401|HTTP 403/i.test(dashError)) {
        actions.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
      }
      actions.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
      actions.appendChild(pathwayButton(tr("Open Versions →"), { id: "versions" }));
      return;
    }

    const bids = Array.isArray(dash.bids) ? dash.bids : [];
    lastBidCount = bids.length;
    setStatus(
      `${project} · ${bids.length} ${tr("bid(s)")} · ${online.length} ${tr("online")}`,
    );
    bidsHost.appendChild(el("div", { cls: "po-odoo-head", text: tr("Bids") }));
    if (!bids.length) {
      bidsHost.appendChild(
        el("div", {
          cls: "vlink-why",
          text: tr("No bids listed for this project yet."),
        }),
      );
      actions.appendChild(pathwayButton(tr("Open Versions →"), { id: "versions" }));
      return;
    }

    const latest = pickLatestBid(bids);
    const latestId = String(latest?.bid_id || latest?.bid || "").trim();
    if (latestId) {
      actions.appendChild(
        pathwayButton(tr("Open latest bid in Versions →"), {
          id: "versions",
          bid: latestId,
          project,
        }),
      );
    } else {
      actions.appendChild(pathwayButton(tr("Open Versions →"), { id: "versions" }));
    }

    for (const b of bids) {
      const bidId = String(b.bid_id || b.bid || "").trim();
      const isLatest = latestId && bidId === latestId;
      const row = el("button", {
        cls: "step-dec-btn",
        text: `${bidId || "—"} · ${b.status || "—"} · ${b.engineering_velocity_grade || "N/A"} · ${b.last_updated || ""}${isLatest ? ` · ${tr("latest")}` : ""}`,
        title: tr("Open Versions for this project"),
      });
      row.type = "button";
      row.addEventListener("click", () => {
        try {
          window.eventBus?.publish?.("request:open_panel", {
            id: "versions",
            bid: bidId,
            project,
          });
        } catch {
          /* best-effort */
        }
      });
      bidsHost.appendChild(row);
    }
  }

  function doOpen() {
    open = true;
    panelEl.classList.add("visible");
    delete panelEl.dataset.spineDismissed;
    void refresh();
  }

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      if (panelEl.classList.contains("visible")) doClose();
      else doOpen();
    });
  }

  subscribeBidContext({
    isVisible: () => open || panelEl.classList.contains("visible"),
    refresh,
    also: ["ingest:row_added"],
  });

  return {
    open: doOpen,
    refresh: async () => {
      if (open || panelEl.classList.contains("visible")) {
        open = true;
        await refresh();
      }
    },
    dispose() {
      doClose();
    },
  };
}
