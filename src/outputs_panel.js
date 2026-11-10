/**
 * Outputs panel (Issue group) — the canonical view of everything Luxon
 * *produced* for a bid.
 *
 * This is the "Issue" surface of the Bring-in → Understand → Decide →
 * Issue loop. It reads the output drawer manifest and shows every
 * produced file grouped by closed-loop phase, with RBAC filtering
 * applied server-side (the caller only sees entries their role permits).
 *
 *   * list    — GET /v1/projects/{project}/bids/{bid}/drawer          (viewer)
 *   * summary — GET /v1/projects/{project}/bids/{bid}/drawer/summary  (viewer)
 *   * download — GET /v1/projects/{project}/bids/{bid}/drawer/file    (viewer)
 *
 * Phase tabs follow drawer partitions: RCD → Scene Distribution →
 * CPC leftover → Procurement (POs) → Manufacturing → Field Learning.
 * CPC / PPA folders are leftover partitions — not taught stages.
 */

import { resolveProjectBidFromPrefix } from "./project_slug.js";
import { pathwayButton } from "./pathway_button.js";
import {
  downloadFailurePhase,
  setDownloadStatus,
} from "./download_status.js";
import { mountStepHandoffStrip } from "./step_handoff.js";
import { attachClimbStrip } from "./climb_strip.js";
import { resolveActiveBidPrefix } from "./active_bid_prefix.js";
import { owningBidApiPrefix, resolveBidApiPrefix } from "./bid_api_prefix.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { refreshCatchJoinOn } from "./tuesday_rail_catch_join.js";
import { tr } from "./i18n.js";
import { doorHasWork } from "./door_has_work.js";
import { snapshotAlreadyOpen } from "./opened_loop_guard.js";
import { LOOP_PHASE_LEFTOVER_FACE, NEUTRAL_ARTIFACT_FACE } from "./sos_doctrine.js";
import {
  fetchLoopContext,
  lastGeneration,
  noteGenerationFromLoopContext,
} from "./loop_context_client.js";
import {
  GENERATION_GLANCE_ABSENT,
  GENERATION_GLANCE_DWG_HONESTY,
  paintGenerationGlance,
} from "./generation_glance.js";
import { REVIEW_APPROVE_PLATFORM_LABEL } from "./process_vocabulary.js";
import { formatDecimal, formatManilaDateTime } from "./format.js";
import { paintFedByLine } from "./door_face.js";
import { THREE_MONITORS_FACE } from "./three_monitors_face.js";
import { sourceSealShort, sourceSealView } from "./source_seal_face.js";

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

let _outputsBid = () => resolveActiveBidPrefix();

async function _gw(path, init = {}) {
  // On the call, so the entry graph does not take the gateway client.
  const { gatewayFetch } = await import("./gateway/client.js");
  const method = String(init.method || "GET").toUpperCase();
  const read = method === "GET" || method === "HEAD";
  try {
    return await gatewayFetch(path, init, read ? { getOpenBid: () => _outputsBid() } : {});
  } catch (err) {
    if (err && err.code === "no_gateway") throw new Error("Gateway not configured.");
    throw err;
  }
}

async function _throwHttp(r) {
  throw new Error(`HTTP ${r.status}`);
}

function _withHttpStatus(text, message) {
  const status = String(message || "").match(/HTTP\s+(\d+)/);
  return status ? `${text} (HTTP ${status[1]})` : text;
}

/** Drawer partitions in loop order. CPC is leftover — not a taught stage. */
export const OUTPUT_PHASE_ORDER = [
  { value: "reference_condition_database", label: "RCD" },
  { value: "scene_distribution", label: "Scene Distribution" },
  { value: "controlled_prototyping_cycle", label: "CPC leftover", leftover: true },
  { value: "procurement_production_aggregation", label: "POs" },
  { value: "manufacturing", label: "Manufacturing" },
  { value: "field_learning", label: "Field Learning" },
];
const PHASE_ORDER = OUTPUT_PHASE_ORDER;

function _formatBytes(n) {
  if (!n && n !== 0) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${formatDecimal(n / 1024, 1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${formatDecimal(n / (1024 * 1024), 1)} MB`;
  return `${formatDecimal(n / (1024 * 1024 * 1024), 2)} GB`;
}

function _confidenceBand(c) {
  if (c == null || c === "") return "";
  const n = Number(c);
  if (!Number.isFinite(n)) return "";
  if (n >= 0.8) return "high";
  if (n >= 0.5) return "mid";
  return "low";
}

function _formatConfidence(c) {
  const band = _confidenceBand(c);
  if (band === "high") return tr("High confidence");
  if (band === "mid") return tr("Medium confidence");
  if (band === "low") return tr("Low confidence");
  return "";
}

function _formatTimestamp(ts) {
  return formatManilaDateTime(ts);
}

/**
 * @param {{
 *   panelEl: HTMLElement,
 *   toggleBtn: HTMLElement,
 *   getActivePrefix: () => string,
 *   hasRole?: (role: string) => boolean,
 * }} opts
 * @returns {{ open(): void, refresh(): Promise<void> }}
 */
export function mountOutputsPanel(opts) {
  const { panelEl, toggleBtn, getActivePrefix, hasRole } = opts;
  _outputsBid = () => resolveActiveBidPrefix(getActivePrefix);
  if (!panelEl) return { open() {}, refresh: async () => {} };
  panelEl.innerHTML = "";

  let activePhase = null; // null = all phases
  let lastEntries = [];
  let lastSummary = null;
  let _lastListBody = null;
  let refreshGen = 0;
  let downloadEpoch = 0;
  let boundPrefix = "";

  // Inject styles once.
  if (!document.getElementById("luxon-outputs-panel-styles")) {
    const style = document.createElement("style");
    style.id = "luxon-outputs-panel-styles";
    style.textContent = `.outputs-panel{padding:12px 16px;color:#e8e8e8;font-size:var(--lux-fs-xs,0.8rem)}.outputs-header{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}.outputs-header h4{margin:0;font-size:var(--lux-fs-md,1rem);color:#fff}.outputs-subtitle{color:#9a9da6;font-size:var(--lux-fs-xs,0.8rem);margin-bottom:10px}.outputs-summary-row{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:12px}.outputs-phase-tabs{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:10px;border-bottom:1px solid #3a3d45;padding-bottom:6px}.outputs-phase-tab,.outputs-refresh-btn{background:#2a2d35;border:1px solid #3a3d45;color:#9a9da6;padding:4px 10px;border-radius:4px;cursor:pointer;font-size:var(--lux-fs-xs,0.8rem)}.outputs-refresh-btn{color:#e8e8e8}.outputs-refresh-btn:hover{background:#3a3d45}.outputs-phase-tab.active{background:#4a6fa5;color:#fff;border-color:#4a6fa5}.outputs-table{width:100%;border-collapse:collapse;font-size:var(--lux-fs-xs,0.8rem)}.outputs-table th{text-align:left;color:#9a9da6;font-weight:500;padding:6px 8px;border-bottom:1px solid #3a3d45;font-size:var(--lux-fs-xs,0.8rem);text-transform:uppercase;letter-spacing:.04em}.outputs-table td{padding:7px 8px;border-bottom:1px solid #2a2d35;vertical-align:top}.outputs-table tr:hover td{background:#2a2d35}.outputs-fname{color:#fff;font-weight:500;word-break:break-all}.outputs-fmt{font-family:monospace;color:#7ab7ff;font-size:var(--lux-fs-xs,0.8rem)}.outputs-phase,.outputs-status,.outputs-three-monitors,.outputs-seal{font-size:var(--lux-fs-xs,0.8rem);color:#9a9da6}.outputs-status{margin-bottom:8px}.outputs-three-monitors{margin:0 0 10px}.outputs-seal{font-family:ui-monospace,monospace}.outputs-conf{font-size:var(--lux-fs-xs,0.8rem);padding:1px 5px;border-radius:3px;font-weight:600}.outputs-conf-high{background:#2d5a2d;color:#8f8}.outputs-conf-mid{background:#5a5a2d;color:#ff8}.outputs-conf-low{background:#5a2d2d;color:#f88}.outputs-dl{font-size:var(--lux-fs-xs,0.8rem);color:#7ab7ff;text-decoration:none;cursor:pointer}.outputs-dl:hover{text-decoration:underline}.outputs-empty{color:#9a9da6;font-style:italic;padding:20px;text-align:center}.outputs-error{color:#f88;font-size:var(--lux-fs-xs,0.8rem);padding:10px;background:#3a2020;border-radius:4px;margin-bottom:8px}.outputs-generation-glance{margin:0 0 10px;padding:8px 10px;border:1px solid #3a3d45;border-radius:6px;background:#1a1d24;font-size:var(--lux-fs-xs,0.8rem);color:#e8e8e8}.outputs-generation-glance .generation-glance-title{font-weight:600;margin-bottom:4px;color:#fff}.outputs-generation-glance .generation-glance-line{color:#c8ccd4;margin:2px 0}`;
    document.head.appendChild(style);
  }

  const header = el("div", { cls: "outputs-header" }, [
    el("h4", { text: "Downloads & outputs" }),
    el("button", {
      cls: "outputs-refresh-btn",
      text: "Refresh",
      attrs: { type: "button" },
    }),
  ]);
  panelEl.appendChild(header);

  const subtitle = el("div", {
    cls: "outputs-subtitle",
    text: `${tr("As of this run — what this bid generated")}. ${tr(GENERATION_GLANCE_DWG_HONESTY)}`,
  });
  panelEl.appendChild(subtitle);
  mountStepHandoffStrip(panelEl, { current: "outputs" });
  const glanceHost = el("div", { cls: "outputs-generation-glance" });
  panelEl.appendChild(glanceHost);
  panelEl.appendChild(
    el("div", {
      cls: "outputs-three-monitors",
      text: tr(THREE_MONITORS_FACE),
      attrs: { "data-three-monitors": "1" },
    }),
  );
  // Harness map S3: climb presence on the drawer (staged ◌ · seeds · need).
  const climbStrip = attachClimbStrip({ host: panelEl, getPrefix: () => resolveBidApiPrefix(getActivePrefix) });

  // Five tool-class → Luxon alternative outputs (finished seal — pathways only).
  const toolMap = el("div", {
    cls: "outputs-tool-class-map",
    attrs: {
      style:
        "margin:0 0 10px;padding:8px;border:1px solid var(--lux-border,#30343c);" +
        "border-radius:6px;background:var(--lux-bg-1,#16181d);font-size:var(--lux-fs-xs, 0.8rem)",
    },
  });
  toolMap.appendChild(
    el("div", {
      cls: "vlink-why",
      text: tr(
        "Tool-class alternatives — what AEP AI produces (inspect here; fab = Deliverables Withdraw).",
      ),
      attrs: { style: "margin:0 0 6px;font-weight:600" },
    }),
  );
  const toolActions = el("div", {
    attrs: { style: "display:flex;flex-wrap:wrap;gap:6px" },
  });
  toolActions.appendChild(
    el("span", {
      cls: "vlink-why",
      text: tr("AutoCAD → Outputs (RCD / IFC / PDF)"),
      attrs: { style: "padding:5px 7px" },
    }),
  );
  toolActions.appendChild(
    pathwayButton(tr("SolidWorks → STEP library"), { id: "components" }),
  );
  toolActions.appendChild(
    pathwayButton(tr("Primavera → Platform Command gap brief"), { id: "manufacturing" }),
  );
  toolActions.appendChild(
    pathwayButton(tr("Odoo → Purchase Orders ERP pack"), { id: "procurement" }),
  );
  toolActions.appendChild(
    pathwayButton(tr("PowerBI → Platform Command board"), { id: "manufacturing" }),
  );
  toolMap.appendChild(toolActions);
  // Sealed: brands above are instruments, not dependencies — deliverables open without a seat.
  toolMap.appendChild(
    el("div", {
      cls: "vlink-why",
      text: tr(NEUTRAL_ARTIFACT_FACE),
      attrs: { style: "margin:6px 0 0;opacity:.85", "data-neutral-artifact-face": "1" },
    }),
  );
  panelEl.appendChild(toolMap);

  const statusEl = el("div", { cls: "outputs-status", text: "" });
  panelEl.appendChild(statusEl);

  const errorEl = el("div", { cls: "outputs-error", attrs: { style: "display:none" } });
  panelEl.appendChild(errorEl);

  const summaryRow = el("div", { cls: "outputs-summary-row" });
  panelEl.appendChild(summaryRow);

  const phaseTabs = el("div", { cls: "outputs-phase-tabs" });
  panelEl.appendChild(phaseTabs);

  const tableWrap = el("div", { cls: "outputs-table-wrap" });
  panelEl.appendChild(tableWrap);

  function _setStatus(msg) {
    statusEl.textContent = msg || "";
  }

  function livePrefix() {
    return resolveActiveBidPrefix(getActivePrefix);
  }

  function isFresh(gen, prefix) {
    return gen === refreshGen && prefix === livePrefix();
  }

  function paintEmptyBid() {
    tableWrap.appendChild(
      (() => {
        const empty = el("div", {
          cls: "outputs-empty",
          text: "Open a published bid first — outputs are kept per bid.",
        });
        empty.appendChild(pathwayButton("Open Versions →", { id: "versions" }));
        return empty;
      })(),
    );
  }

  function clearCommitted({ emptyBid = false } = {}) {
    lastEntries = [];
    lastSummary = null;
    _lastListBody = null;
    activePhase = null;
    _setError("");
    _setStatus("");
    paintGenerationGlance(glanceHost, null);
    summaryRow.innerHTML = "";
    phaseTabs.innerHTML = "";
    tableWrap.innerHTML = "";
    document.getElementById("luxon-outputs-catch-join")?.remove();
    if (emptyBid) paintEmptyBid();
  }

  function invalidateContext(nextPrefix) {
    refreshGen += 1;
    downloadEpoch += 1;
    boundPrefix = String(nextPrefix || "");
    const parsed = resolveProjectBidFromPrefix(boundPrefix);
    clearCommitted({ emptyBid: !parsed?.project || !parsed?.bid });
    climbStrip.refresh();
  }

  async function refreshCatch(gen, prefix) {
    if (!isFresh(gen, prefix)) return null;
    return refreshCatchJoinOn(
      statusEl.parentElement || panelEl,
      owningBidApiPrefix(prefix),
      {
        id: "luxon-outputs-catch-join",
        role: "outputs-catch-join",
        remember: false,
        allowLast: false,
        stillCurrent: () => isFresh(gen, prefix),
      },
    );
  }

  function _setError(msg, pathways = []) {
    errorEl.replaceChildren();
    if (msg) {
      errorEl.appendChild(document.createTextNode(msg));
      for (const [label, payload] of pathways) {
        errorEl.appendChild(pathwayButton(label, payload));
      }
      errorEl.style.display = "block";
    } else {
      errorEl.style.display = "none";
    }
  }

  function _renderSummary(summary) {
    summaryRow.innerHTML = "";
    if (!summary) return;
    const chips = [
      { label: "Files", value: summary.entry_count ?? 0 },
      { label: "Size", value: _formatBytes(summary.total_bytes ?? 0) },
      { label: "Version", value: summary.version ?? 0 },
      { label: "Updated", value: _formatTimestamp(summary.last_updated) },
    ];
    for (const c of chips) {
      summaryRow.appendChild(
        el("div", { cls: "outputs-summary-tile" }, [
          document.createTextNode(`${c.label}: `),
          el("b", { text: String(c.value) }),
        ])
      );
    }
  }

  function _renderPhaseTabs(entries) {
    phaseTabs.innerHTML = "";
    // "All" tab
    const allTab = el("button", {
      cls: `outputs-phase-tab${activePhase === null ? " active" : ""}`,
      text: `All (${entries.length})`,
      attrs: { type: "button" },
    });
    allTab.addEventListener("click", () => {
      activePhase = null;
      _renderTable(lastEntries);
      _renderPhaseTabs(lastEntries);
    });
    phaseTabs.appendChild(allTab);

    // One tab per phase that has entries, in closed-loop order
    const phaseCounts = {};
    for (const e of entries) {
      phaseCounts[e.phase] = (phaseCounts[e.phase] || 0) + 1;
    }
    for (const ph of PHASE_ORDER) {
      if (!phaseCounts[ph.value]) continue;
      const tab = el("button", {
        cls: `outputs-phase-tab${activePhase === ph.value ? " active" : ""}`,
        text: `${ph.leftover ? tr(ph.label) : ph.label} (${phaseCounts[ph.value]})`,
        attrs: { type: "button" },
      });
      if (ph.leftover) {
        tab.title = tr(LOOP_PHASE_LEFTOVER_FACE);
        tab.dataset.leftover = "1";
      }
      tab.addEventListener("click", () => {
        activePhase = ph.value;
        _renderTable(lastEntries);
        _renderPhaseTabs(lastEntries);
      });
      phaseTabs.appendChild(tab);
    }
  }

  function _renderTable(entries) {
    tableWrap.innerHTML = "";
    const filtered = activePhase
      ? entries.filter((e) => e.phase === activePhase)
      : entries;

    if (!filtered.length) {
      // Honest branching: never say "Process first" when Process already ran.
      const totalCount = Number(_lastListBody?.total_count) || 0;
      const processed = Number(lastSummary?.version) > 0 || totalCount > 0;
      const glance = lastGeneration();
      const mintPresent = Boolean(glance && glance.present === true);
      const rbacHidden = totalCount > 0 && entries.length === 0;
      const phaseEmpty = Boolean(activePhase) && entries.length > 0;
      const empty = el("div", {
        cls: "outputs-empty",
        text: phaseEmpty
          ? tr("No files in this phase — switch to All, or another phase tab.")
          : rbacHidden
            ? tr("Files exist but none are visible to your role — ask your project admin for viewer access.")
            : processed && !mintPresent
              ? tr(GENERATION_GLANCE_ABSENT)
              : tr("No outputs yet for this bid — Request reprocess → Approve → Open."),
      });
      if (rbacHidden) {
        empty.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
        empty.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
      } else if (phaseEmpty) {
        const allBtn = el("button", {
          cls: "luxon-pathway-btn",
          text: tr("Show all phases →"),
        });
        allBtn.type = "button";
        allBtn.dataset.outputsShowAll = "1";
        allBtn.addEventListener("click", () => {
          activePhase = "";
          _renderTable(lastEntries);
          _renderPhaseTabs(lastEntries);
        });
        empty.appendChild(allBtn);
      } else if (!phaseEmpty) {
        const emptyEvidence = { outputsRows: 0 };
        if (doorHasWork("manufacturing", emptyEvidence)) {
          empty.appendChild(pathwayButton(tr(REVIEW_APPROVE_PLATFORM_LABEL), { id: "manufacturing" }));
        }
        if (snapshotAlreadyOpen()) {
          if (doorHasWork("decision_space", emptyEvidence)) {
            empty.appendChild(pathwayButton(tr("Open Decision Space →"), { id: "decision_space" }));
          }
        } else {
          if (doorHasWork("versions", emptyEvidence)) {
            empty.appendChild(pathwayButton(tr("Request reprocess / Open in Versions →"), { id: "versions" }));
          }
        }
        if (doorHasWork("loop_monitor", emptyEvidence)) {
          empty.appendChild(pathwayButton(tr("Open Loop Monitor →"), { id: "loop_monitor" }));
        }
        if (doorHasWork("withdraw", emptyEvidence)) {
          empty.appendChild(pathwayButton(tr("Open Deliverables →"), { id: "withdraw" }));
        }
        if (!empty.querySelector("[data-pathway]")) {
          empty.appendChild(pathwayButton(tr("Pull or add drawings →"), { id: "bid_upload" }));
        }
      }
      tableWrap.appendChild(empty);
      return;
    }

    const table = el("table", { cls: "outputs-table" });
    const thead = el("thead", {}, [
      el("tr", {}, [
        el("th", { text: "File" }),
        el("th", { text: "Phase" }),
        el("th", { text: "Category" }),
        el("th", { text: "Format" }),
        el("th", { text: "Conf." }),
        el("th", { text: "Size" }),
        el("th", { text: "Produced by" }),
        el("th", { text: "When" }),
        el("th", { text: "" }),
      ]),
    ]);
    table.appendChild(thead);

    const tbody = el("tbody");
    for (const e of filtered) {
      const phaseLabel = PHASE_ORDER.find((p) => p.value === e.phase)?.label || e.phase;
      const tr = el("tr", {}, [
        el("td", {}, [
          el("div", { cls: "outputs-fname", text: e.filename }),
          (() => {
            const view = sourceSealView({ checksum: e.checksum, status: "done" });
            if (!view.present) return null;
            return el("div", {
              cls: "outputs-seal",
              text: sourceSealShort(e.checksum),
              title: view.title,
              attrs: { "data-output-seal": "1" },
            });
          })(),
        ]),
        el("td", {}, [el("span", { cls: "outputs-phase", text: phaseLabel })]),
        el("td", {}, [el("span", { cls: "outputs-phase", text: e.category.replace(/_/g, " ") })]),
        el("td", {}, [el("span", { cls: "outputs-fmt", text: e.format })]),
        el("td", {}, [
          (() => {
            const band = _confidenceBand(e.confidence);
            return el("span", {
              cls: band ? `outputs-conf outputs-conf-${band}` : "outputs-conf",
              text: _formatConfidence(e.confidence),
            });
          })(),
        ]),
        el("td", {}, [el("span", { cls: "outputs-phase", text: _formatBytes(e.size_bytes) })]),
        el("td", {}, [el("span", { cls: "outputs-phase", text: e.produced_by || "—" })]),
        el("td", {}, [el("span", { cls: "outputs-phase", text: _formatTimestamp(e.produced_at) })]),
        el("td", {}, [
          (() => {
            const rowPrefix = boundPrefix;
            const dl = el("a", { cls: "outputs-dl", text: "Download", attrs: { href: "#" } });
            dl.addEventListener("click", async (ev) => {
              ev.preventDefault();
              await _downloadFile(e, rowPrefix);
            });
            return dl;
          })(),
        ]),
      ]);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    tableWrap.appendChild(table);
  }

  function downloadStillBound(epoch, prefix) {
    return epoch === downloadEpoch && prefix === livePrefix();
  }

  async function _downloadFile(entry, rowPrefix) {
    const epoch = downloadEpoch;
    const prefix = String(rowPrefix || "");
    if (!prefix || !downloadStillBound(epoch, prefix)) return;
    _setError("");
    try {
      setDownloadStatus(statusEl, "preparing", entry.filename);
      const parsed = resolveProjectBidFromPrefix(prefix);
      if (!parsed?.project || !parsed?.bid) {
        if (!downloadStillBound(epoch, prefix)) return;
        setDownloadStatus(statusEl, "failed", "No active bid.");
        return;
      }
      const r = await _gw(
        `/v1/projects/${encodeURIComponent(parsed.project)}/bids/${encodeURIComponent(parsed.bid)}/drawer/file?key=${encodeURIComponent(entry.s3_key)}&prefix=${encodeURIComponent(prefix)}`
      );
      if (!downloadStillBound(epoch, prefix)) return;
      if (!r.ok) {
        const phase = downloadFailurePhase(r);
        if (!downloadStillBound(epoch, prefix)) return;
        setDownloadStatus(statusEl, phase, phase === "failed" ? `HTTP ${r.status}` : "");
        return;
      }
      setDownloadStatus(statusEl, "ready", entry.filename);
      const blob = await r.blob();
      if (!downloadStillBound(epoch, prefix)) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = entry.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setDownloadStatus(statusEl, "completed");
      // Soft nudge — inspect download is done; fab release is Deliverables.
      const nudge = document.createElement("div");
      nudge.style.cssText = "margin-top:4px;font-size:var(--lux-fs-xs, 0.8rem);color:#9a9da6";
      nudge.appendChild(
        document.createTextNode(`${tr("Need fab signed URLs?")} `),
      );
      nudge.appendChild(pathwayButton(tr("Open Deliverables →"), { id: "withdraw" }));
      statusEl.appendChild(nudge);
    } catch (e) {
      if (!downloadStillBound(epoch, prefix)) return;
      setDownloadStatus(statusEl, "failed");
    }
  }

  async function refresh() {
    climbStrip.refresh();
    const prefix = livePrefix();
    const gen = ++refreshGen;
    if (prefix !== boundPrefix) {
      downloadEpoch += 1;
      boundPrefix = prefix;
      lastEntries = [];
      lastSummary = null;
      _lastListBody = null;
      activePhase = null;
      summaryRow.innerHTML = "";
      phaseTabs.innerHTML = "";
      tableWrap.innerHTML = "";
      paintGenerationGlance(glanceHost, null);
      document.getElementById("luxon-outputs-catch-join")?.remove();
    }
    const parsed = resolveProjectBidFromPrefix(prefix);
    if (!parsed?.project || !parsed?.bid) {
      if (!isFresh(gen, prefix)) return;
      _setError("");
      _setStatus("");
      paintGenerationGlance(glanceHost, null);
      summaryRow.innerHTML = "";
      phaseTabs.innerHTML = "";
      tableWrap.innerHTML = "";
      paintEmptyBid();
      await refreshCatch(gen, prefix);
      return;
    }

    _setError("");
    _setStatus("Loading outputs…");

    try {
      const [listRes, summaryRes, pack] = await Promise.all([
        _gw(
          `/v1/projects/${encodeURIComponent(parsed.project)}/bids/${encodeURIComponent(parsed.bid)}/drawer?prefix=${encodeURIComponent(prefix)}`
        ),
        _gw(
          `/v1/projects/${encodeURIComponent(parsed.project)}/bids/${encodeURIComponent(parsed.bid)}/drawer/summary?prefix=${encodeURIComponent(prefix)}`
        ),
        fetchLoopContext(prefix, _gw),
      ]);
      if (!isFresh(gen, prefix)) return;

      if (!listRes.ok) await _throwHttp(listRes);
      if (!isFresh(gen, prefix)) return;
      const listBody = await listRes.json();
      if (!isFresh(gen, prefix)) return;

      let summary = null;
      if (summaryRes.ok) {
        summary = await summaryRes.json();
        if (!isFresh(gen, prefix)) return;
      }

      noteGenerationFromLoopContext(pack);
      paintGenerationGlance(glanceHost, lastGeneration());
      _lastListBody = listBody;
      lastEntries = Array.isArray(listBody?.entries) ? listBody.entries : [];
      lastSummary = summary;
      // Reads prove the provenance — which door fed this bid, on the glance.
      paintFedByLine(glanceHost, summary?.referenced || null);

      _renderSummary(summary);
      _renderPhaseTabs(lastEntries);
      _renderTable(lastEntries);
      _setStatus(
        `${listBody?.entry_count ?? 0} of ${listBody?.total_count ?? 0} files visible to you`
      );
      await refreshCatch(gen, prefix);
    } catch (e) {
      if (!isFresh(gen, prefix)) return;
      const message = String(e?.message || e);
      const denied = message.includes("HTTP 401") || message.includes("HTTP 403");
      const flagOff = message.includes("HTTP 404");
      _setError(
        _withHttpStatus(
          denied
            ? "Outputs are read-only for your current project access. Ask your project admin for viewer access."
            : flagOff
              ? "The output drawer isn't published for this bid yet — run Process, or this publish predates the drawer."
              : tr("Outputs could not be loaded. Refresh the list."),
          message,
        ),
        denied
          ? [
              ["Open Help →", { id: "help" }],
              ["Open Versions →", { id: "versions" }],
            ]
          : flagOff
            ? snapshotAlreadyOpen()
              ? [
                  ["Open Decision Space →", { id: "decision_space" }],
                  ["Open Platform Command →", { id: "manufacturing" }],
                ]
              : [
                  ["Open Versions →", { id: "versions" }],
                  ["Open Help →", { id: "help" }],
                ]
            : snapshotAlreadyOpen()
              ? [
                  ["Open Platform Command →", { id: "manufacturing" }],
                  ["Open Chat settings →", { id: "chat" }],
                ]
              : [
                  ["Open Chat settings →", { id: "chat" }],
                  ["Open Versions →", { id: "versions" }],
                ],
      );
      _setStatus("");
      await refreshCatch(gen, prefix);
    }
  }

  // Wire refresh button
  header.querySelector(".outputs-refresh-btn").addEventListener("click", refresh);

  function open() {
    panelEl.classList.add("visible");
    refresh();
  }

  toggleBtn?.addEventListener("click", () => {
    const showing = panelEl.classList.toggle("visible");
    if (showing) refresh();
  });

  // Initial render
  refresh();

  const bus = typeof window !== "undefined" ? window.eventBus : null;
  if (bus && typeof bus.subscribe === "function") {
    bus.subscribe("bid:context_changed", () => {
      const next = livePrefix();
      if (next !== boundPrefix) invalidateContext(next);
    });
  }
  // Ingest / decision pulses still refresh only while visible.
  // Bid switch invalidates immediately (hidden or not) via the handler above.
  subscribeBidContext({
    isVisible: () => panelEl.classList.contains("visible"),
    refresh,
    also: ["ingest:row_added", "decision:row_added"],
  });

  return { open, refresh };
}
