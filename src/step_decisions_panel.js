/**
 * STEP Decisions panel (AE-D3).
 *
 * Approver-only drawer that lists the rows queued in
 * ``<prefix>/_outputs/csv/step_review_queue.csv`` and offers two
 * sign-off actions per row:
 *
 *   * Confirm required  → ``POST /v1/projects/{p}/bids/{b}/step-decisions``
 *                          with ``decision="required"``
 *   * Waive             → ``POST /v1/projects/{p}/bids/{b}/step-decisions``
 *                          with ``decision="waived"``
 *
 * The panel renders read-only for viewers (no buttons) and is hidden
 * entirely for callers that lack the approver role on the active
 * project. RBAC is enforced both client-side (visual hint) and server
 * side (the POST route requires ``approver``).
 *
 * Data flow:
 *
 *   * Listing      — GET /v1/projects/{p}/bids/{b}/step-decisions
 *   * Sign-off     — POST /v1/projects/{p}/bids/{b}/step-decisions
 *
 * Both calls go through the gateway (CORS-friendly, bearer-protected)
 * not Spaces directly, because the POST must run server-side write
 * logic and the GET response already includes the full unified-schema
 * row shape (proposed_by, proposed_at_utc, step_handoff_decision,
 * decision, decided_by, decided_at_utc).
 */

import { onSettingsChange } from "./gateway_settings.js";
import { isBidMoved } from "./bid_scoped_fetch.js";
import { pathwayButton } from "./pathway_button.js";
import { resolveActiveBidPrefix } from "./active_bid_prefix.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { explainAction } from "./action_explain.js";
import { paintStepDecLuxonPill } from "./step_dec_luxon_pill.js";
import { paintStepDecisionsFace } from "./step_decisions_vacant.js";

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

function _projectAndBidFromPrefix(prefix) {
  const parts = String(prefix || "").replace(/\/+$/g, "").split("/").filter(Boolean);
  if (parts.length < 3) return { project: "", bid: "" };
  if (parts[0] === "luxon-bids" || parts[0] === "luxon") {
    return { project: String(parts[1] || ""), bid: String(parts[2] || "") };
  }
  return { project: String(parts[0] || ""), bid: String(parts[1] || "") };
}

let _stepBid = () => resolveActiveBidPrefix();

async function _gw(path, init = {}, opts = {}) {
  // On the call, so the entry graph does not take the gateway client.
  const { gatewayFetch } = await import("./gateway/client.js");
  try {
    return await gatewayFetch(path, init, opts);
  } catch (err) {
    if (err && err.code === "no_gateway") throw new Error("Gateway not configured.");
    throw err;
  }
}

async function _listQueue(project, bid) {
  const r = await _gw(
    `/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(bid)}/step-decisions`,
    {},
    { getOpenBid: () => _stepBid() },
  );
  // 404 = route off (a missing CSV returns { rows: [] } with 200) — name the
  // flag instead of painting a fake empty queue.
  if (r.status === 404) return { rows: [], key: "", disabled: true };
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

async function _postDecision(project, bid, decisions) {
  const r = await _gw(
    `/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(bid)}/step-decisions`,
    {
      method: "POST",
      body: JSON.stringify(decisions),
    },
  );
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

function _statusLabel(row) {
  if ((row.decision || "").trim()) {
    return { text: `decided: ${row.decision}`, cls: "step-dec-pill step-dec-pill-decided" };
  }
  if ((row.proposed_by || "").trim()) {
    return {
      text: `proposed: ${row.step_handoff_decision || "required"}`,
      cls: "step-dec-pill step-dec-pill-proposed",
    };
  }
  return { text: "queued", cls: "step-dec-pill" };
}

function renderEmpty(host, message, pathways = [], kind = "vacant", basis) {
  paintStepDecisionsFace(host, { does: message, pathways, kind, basis, document });
}

function renderRows(host, rows, opts) {
  host.innerHTML = "";
  const summary = el("div", { cls: "step-dec-summary" });
  const undecided = rows.filter((r) => !(r.decision || "").trim()).length;
  const decided = rows.length - undecided;
  summary.textContent =
    `${rows.length} queued rows · ${undecided} awaiting sign-off · ${decided} signed off`;
  host.appendChild(summary);

  if (!opts.canApprove) {
    const hint = el("div", { cls: "step-dec-rbac-hint" });
    hint.appendChild(
      document.createTextNode(
        "Read-only view — approver role on this project is required to confirm or waive. ",
      ),
    );
    hint.appendChild(pathwayButton("Open Help →", { id: "help" }));
    host.appendChild(hint);
  }

  const table = el("table", { cls: "step-dec-table" });
  const thead = el("thead");
  const thr = el("tr");
  for (const label of [
    "IFC global ID",
    "BOQ line",
    "Description",
    "Proposed by",
    "Status",
    opts.canApprove ? "Sign off" : "",
  ]) {
    if (!label) continue;
    thr.appendChild(el("th", { text: label }));
  }
  thead.appendChild(thr);
  table.appendChild(thead);
  const tbody = el("tbody");
  for (const row of rows) {
    const tr = el("tr");
    const idCell = el("td", {}, [el("code", { text: row.ifc_global_id || "" })]);
    // S12 c6 — STEP rows deep-link to the 3D entity they sign off (same
    // highlight path the Governance proposal diff uses), so the approver can
    // see WHAT they are releasing instead of a bare id.
    if (row.ifc_global_id && typeof opts.onHighlight === "function") {
      const seeBtn = el("button", {
        cls: "step-dec-btn",
        text: "3D",
        attrs: { type: "button", title: "Highlight this entity in the 3D scene" },
      });
      seeBtn.addEventListener("click", () => {
        try {
          opts.onHighlight(String(row.ifc_global_id));
        } catch {
          /* highlight is best-effort */
        }
      });
      idCell.appendChild(seeBtn);
    }
    tr.appendChild(idCell);
    tr.appendChild(el("td", { text: row.boq_line_id || "" }));
    tr.appendChild(el("td", { text: row.description || "" }));
    tr.appendChild(
      el("td", { text: row.proposed_by || "(out of band)", title: row.evidence || "" }),
    );
    const status = _statusLabel(row);
    const statusTd = el("td", {}, [paintStepDecLuxonPill(status)]);
    if ((row.decided_by || "").trim()) {
      statusTd.appendChild(
        el("div", {
          cls: "step-dec-decided-by",
          text: `by ${row.decided_by} @ ${row.decided_at_utc || ""}`,
        }),
      );
    }
    tr.appendChild(statusTd);
    if (opts.canApprove) {
      const actionsTd = el("td", { cls: "step-dec-actions" });
      if ((row.decision || "").trim()) {
        actionsTd.appendChild(el("span", { cls: "step-dec-locked", text: "✓" }));
      } else {
        const confirmBtn = el("button", {
          cls: "step-dec-btn step-dec-btn-confirm",
          text: "Confirm",
          attrs: { type: "button", title: explainAction("step_confirm") },
        });
        const waiveBtn = el("button", {
          cls: "step-dec-btn step-dec-btn-waive",
          text: "Waive",
          attrs: { type: "button", title: explainAction("step_waive") },
        });
        // In-flight guard: STEP sign-off is an approver mutation — disable both
        // choices while one is posting so a double-click can't duplicate it.
        const runDecision = async (decision) => {
          if (confirmBtn.disabled || waiveBtn.disabled) return;
          confirmBtn.disabled = true;
          waiveBtn.disabled = true;
          try {
            await Promise.resolve(opts.onDecision(row, decision));
          } finally {
            confirmBtn.disabled = false;
            waiveBtn.disabled = false;
          }
        };
        confirmBtn.addEventListener("click", () => runDecision("required"));
        waiveBtn.addEventListener("click", () => runDecision("waived"));
        actionsTd.appendChild(confirmBtn);
        actionsTd.appendChild(waiveBtn);
      }
      tr.appendChild(actionsTd);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  host.appendChild(table);
}

/**
 * Mount the STEP Decisions panel.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl
 * @param {HTMLButtonElement} opts.toggleBtn
 * @param {() => string} opts.getActivePrefix
 * @param {(role: string) => boolean} opts.hasRole
 * @returns {{open(): void, refresh(): Promise<void>}}
 */
export function mountStepDecisionsPanel(opts) {
  const { panelEl, toggleBtn, getActivePrefix, hasRole, onHighlight } = opts;
  _stepBid = () => resolveActiveBidPrefix(getActivePrefix);
  panelEl.innerHTML = "";

  const header = el("div", { cls: "step-dec-header" });
  header.appendChild(el("h4", { text: "STEP Decisions" }));
  panelEl.appendChild(header);

  const subtitle = el("div", { cls: "step-dec-subtitle" });
  subtitle.textContent =
    "Factory handoff sign-off (Issue stage) — confirm or waive STEP rows after Process has produced parts. Empty queue = nothing to sign yet, not a broken panel. For the parts list, use Understand → STEP library.";
  panelEl.appendChild(subtitle);

  const status = el("div", { cls: "step-dec-status" });
  panelEl.appendChild(status);

  const body = el("div", { cls: "step-dec-body" });
  panelEl.appendChild(body);

  function _setStatus(text, kind = "info") {
    status.textContent = text || "";
    status.dataset.kind = kind;
  }

  async function refresh() {
    const prefix = resolveActiveBidPrefix(getActivePrefix);
    const { project, bid } = _projectAndBidFromPrefix(prefix);
    if (!project || !bid) {
      renderEmpty(body, "Open a published bid first — STEP decisions are kept per bid.", [
        ["Open Versions →", { id: "versions" }],
        ["Open STEP library →", { id: "components" }],
      ]);
      _setStatus("");
      return;
    }
    _setStatus("Loading STEP review queue…");
    try {
      const data = await _listQueue(project, bid);
      const rows = Array.isArray(data?.rows) ? data.rows : [];
      const canApprove = typeof hasRole === "function" ? Boolean(hasRole("approver")) : true;
      if (data?.disabled) {
        renderEmpty(
          body,
          "STEP decisions are not enabled on this gateway — not an empty queue. Ask ops, or continue on Deliverables.",
          [
            ["Open Chat settings →", { id: "chat" }],
            ["Open Help →", { id: "help" }],
            ["Open Deliverables →", { id: "withdraw" }],
          ],
          "fault",
          "feature off",
        );
      } else if (!rows.length) {
        renderEmpty(
          body,
          "No STEP rows queued on this bid yet. Usual order: Versions (Request reprocess / Open) → STEP library (parts) → Loop Monitor (pattern) → return here for factory handoff. Leftover Governance is Menu-only.",
          [
            ["Request reprocess / Open in Versions →", { id: "versions" }],
            ["Open STEP library →", { id: "components" }],
            ["Open Loop Monitor →", { id: "loop_monitor" }],
            ["Open Platform Command →", { id: "manufacturing" }],
          ],
        );
      } else {
        renderRows(body, rows, {
          canApprove,
          onHighlight,
          onDecision: async (row, decision) => {
            const note = window.prompt(
              `Optional note for ${row.ifc_global_id || row.boq_line_id} (${decision}):`,
              "",
            );
            if (note === null) return;
            _setStatus(`Submitting ${decision} for ${row.ifc_global_id || row.boq_line_id}…`);
            try {
              await _postDecision(project, bid, [
                {
                  ifc_global_id: String(row.ifc_global_id || ""),
                  boq_line_id: String(row.boq_line_id || ""),
                  decision,
                  notes: String(note || ""),
                },
              ]);
              _setStatus("Decision recorded.", "ok");
              // Join the decide-loop. Publish the same cross-box
              // `decision:row_added` contract EA proposals use so an approver
              // signing off a STEP handoff also advances the first-run guide,
              // scorecard, and orchestration timeline — instead of silently
              // updating only this drawer (the gap that left this panel
              // looking orphaned from the runtime loop).
              try {
                window.eventBus?.publish?.("decision:row_added", {
                  source: "step_decisions_panel",
                  decisionId: `${row.ifc_global_id || row.boq_line_id || "step"}:${decision}`,
                  decision,
                  kind: decision,
                  ifc_global_id: row.ifc_global_id ?? null,
                  boq_line_id: row.boq_line_id ?? null,
                  key_prefix: prefix,
                  notes: String(note || ""),
                  at: Date.now(),
                });
              } catch {
                /* telemetry publish is best-effort */
              }
              await refresh();
            } catch (e) {
              _setStatus(`Failed: ${e?.message || e}`, "error");
            }
          },
        });
      }
      _setStatus("");
    } catch (e) {
      if (isBidMoved(e)) return;
      const msg = String(e?.message || e);
      const denied = /HTTP 40[13]/.test(msg);
      renderEmpty(
        body,
        denied
          ? "Approver role is required for STEP decisions — browse read-only or ask an approver."
          : `Failed to load queue: ${msg}`,
        denied
          ? [
              ["Open Help →", { id: "help" }],
              ["Open Chat settings →", { id: "chat" }],
            ]
          : [
              ["Open Chat settings →", { id: "chat" }],
              ["Open Versions →", { id: "versions" }],
            ],
        "fault",
        denied ? "role" : "unread",
      );
      _setStatus("");
    }
  }

  let didLoad = false;
  toggleBtn?.addEventListener("click", async () => {
    panelEl.classList.toggle("visible");
    if (panelEl.classList.contains("visible")) {
      didLoad = true;
      await refresh();
    }
  });

  onSettingsChange(() => {
    if (didLoad && panelEl.classList.contains("visible")) {
      void refresh();
    }
  });

  // S12 c4 — refetch when the active bid switches while the panel is open
  // (every open already refetches; this closes the open-and-stale gap).
  subscribeBidContext({
    isVisible: () => panelEl.classList.contains("visible"),
    refresh,
    also: ["decision:row_added", "ingest:row_added"],
  });

  return {
    open() {
      panelEl.classList.add("visible");
      didLoad = true;
      void refresh();
    },
    refresh,
  };
}
