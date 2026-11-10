/**
 * S11-5 — Decision History lane for the Governance panel.
 *
 * Renders the last 50 audit rows for the active bid: proposal
 * decisions (accept / reject / defer / hold), STEP handoff sign-offs,
 * and deliverable status changes. Each row collapses to a one-line
 * summary; clicking expands the row inline (no modal, same idiom as
 * the Proposals lane) to show the full audit record.
 *
 * Read-only. The accept / reject / defer / hold loop lives in the
 * Proposals lane; History is the recall surface. Pinned by
 * ``app/docs/UI_SURFACE_INVENTORY.md`` §4: the History lane is the
 * single place an operator reviews past decisions; the STEP-decisions
 * drawer panel is retired in favour of a `kind=step_handoff` filter
 * inside this lane.
 *
 * Pure DOM module — the gateway client lives in ea_panel.js, which
 * calls ``renderHistoryLane(host, decisions, opts)`` with the
 * already-fetched payload.
 */

import { pathwayButton } from "./pathway_button.js";

const _KIND_LABELS = {
  proposal_decision: "Proposal",
  step_handoff: "STEP",
  deliverable: "Deliverable",
  deliverable_audit: "Deliverable",
  decision_event: "Event",
  ingest: "Ingest",
};

const _DECISION_BADGE_BG = {
  accepted: "color-mix(in srgb, var(--lux-go, #5ec06d) 18%, transparent)",
  accept: "color-mix(in srgb, var(--lux-go, #5ec06d) 18%, transparent)",
  rejected: "color-mix(in srgb, var(--lux-act, #e95c5c) 18%, transparent)",
  reject: "color-mix(in srgb, var(--lux-act, #e95c5c) 18%, transparent)",
  deferred: "color-mix(in srgb, var(--lux-check, #f0a14b) 18%, transparent)",
  defer: "color-mix(in srgb, var(--lux-check, #f0a14b) 18%, transparent)",
  hold: "color-mix(in srgb, var(--lux-check, #f0a14b) 18%, transparent)",
  approved: "color-mix(in srgb, var(--lux-go, #5ec06d) 18%, transparent)",
  withdrawn: "color-mix(in srgb, var(--lux-text-muted, #9aa1ad) 18%, transparent)",
  revoked: "color-mix(in srgb, var(--lux-act, #e95c5c) 18%, transparent)",
};

const _AVAILABLE_FILTERS = [
  { id: "all", label: "All" },
  { id: "proposal_decision", label: "Proposals" },
  { id: "step_handoff", label: "STEP" },
  { id: "deliverable", label: "Deliverables" },
];

/**
 * Pure: filter a decisions list down to one kind. ``kind="all"``
 * (or a falsy value) returns the list unchanged. Deliverable rows
 * land under either ``deliverable`` or ``deliverable_audit`` kinds
 * depending on the JSONL source, so we coalesce both.
 *
 * @param {Array<{kind?: string}>} decisions
 * @param {string} kind
 * @returns {Array<{kind?: string}>}
 */
export function filterDecisionsByKind(decisions, kind) {
  const list = Array.isArray(decisions) ? decisions : [];
  const k = String(kind || "").trim();
  if (!k || k === "all") return list.slice();
  if (k === "deliverable") {
    return list.filter(
      (r) =>
        String(r?.kind || "").trim() === "deliverable" ||
        String(r?.kind || "").trim() === "deliverable_audit",
    );
  }
  return list.filter((r) => String(r?.kind || "").trim() === k);
}

/**
 * Pure: condense one audit row into a stable string id usable for
 * the "only one expanded at a time" invariant inside the History
 * lane (mirrors what the Proposals lane does with
 * ``dataset.proposalCardId``).
 */
export function historyRowId(row, index) {
  const ts = String(row?.timestamp || "").trim();
  const kind = String(row?.kind || "").trim();
  const rule = String(row?.rule_id || "").trim();
  const key = String(row?.target_row_key || "").trim();
  return `${index}:${ts}:${kind}:${rule}:${key}`;
}

/**
 * Pure DOM: render a collapsed history row. Caller attaches the
 * returned element wherever it wants and wires the click handler
 * (we expose ``data-history-row-id`` on the returned element).
 *
 * Visual contract:
 *   ┌────────┬─────┬─────────────────────────────────────────────────┐
 *   │ TS     │ KND │ summary text (truncates with CSS)                │
 *   │        │ DEC │ actor                                            │
 *   └────────┴─────┴─────────────────────────────────────────────────┘
 */
export function buildHistoryRowElement(row, opts = {}) {
  const index = Number.isInteger(opts.index) ? opts.index : 0;
  const el = document.createElement("div");
  el.className = "ea-history-row";
  el.dataset.historyRowId = historyRowId(row, index);
  el.dataset.historyKind = String(row?.kind || "").trim();
  // The row toggles an inline detail panel, so expose it as a real control to
  // the keyboard + AT (it was a click-only <div>).
  el.setAttribute("role", "button");
  el.setAttribute("tabindex", "0");
  el.setAttribute("aria-expanded", "false");
  el.setAttribute(
    "style",
    [
      "display:grid",
      "grid-template-columns:78px 70px minmax(0,1fr)",
      "gap:6px",
      "align-items:start",
      "padding:6px 8px",
      "margin-bottom:4px",
      "border:1px solid #2c2f36",
      "border-radius:var(--lux-r-ctl, 4px)",
      "background:rgba(22,25,31,0.6)",
      "cursor:pointer",
      "font-size:var(--lux-fs-xs, 0.8rem)",
      "line-height:1.4",
    ].join(";"),
  );

  const ts = String(row?.timestamp || "—");
  const tsShort = ts.length > 16 ? ts.slice(11, 16) : ts;
  const tsEl = document.createElement("span");
  tsEl.textContent = tsShort;
  tsEl.title = ts;
  tsEl.setAttribute(
    "style",
    "color:var(--lux-text-muted, #9aa1ad);font-family:ui-monospace,monospace;font-size:var(--lux-fs-xs, 0.8rem)",
  );
  el.appendChild(tsEl);

  const kindLabel = _KIND_LABELS[String(row?.kind || "").trim()] || "—";
  const decision = String(row?.decision || "").trim().toLowerCase();
  const kindEl = document.createElement("span");
  kindEl.setAttribute("style", "display:flex;flex-direction:column;gap:2px");
  const kindPill = document.createElement("span");
  kindPill.textContent = kindLabel;
  kindPill.setAttribute(
    "style",
    "color:#e8eaed;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;text-transform:uppercase;letter-spacing:0.04em",
  );
  kindEl.appendChild(kindPill);
  if (decision) {
    const decPill = document.createElement("span");
    decPill.textContent = decision;
    const bg =
      _DECISION_BADGE_BG[decision] ||
      "color-mix(in srgb, var(--lux-text-muted, #9aa1ad) 18%, transparent)";
    decPill.setAttribute(
      "style",
      `background:${bg};color:#e8eaed;padding:1px 5px;border-radius:var(--lux-r-ctl, 3px);font-size:var(--lux-fs-xs, 0.8rem);text-transform:uppercase;letter-spacing:0.04em;align-self:flex-start`,
    );
    kindEl.appendChild(decPill);
  }
  el.appendChild(kindEl);

  const body = document.createElement("div");
  body.setAttribute("style", "min-width:0;overflow:hidden");
  const summary = String(
    row?.summary ||
      row?.rule_id ||
      row?.target_row_key ||
      "(no summary)",
  );
  const summaryEl = document.createElement("div");
  summaryEl.textContent = summary;
  summaryEl.setAttribute(
    "style",
    "color:#d2d6dc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis",
  );
  body.appendChild(summaryEl);

  const actor = String(row?.actor || row?.accepted_by || "").trim();
  if (actor) {
    const actorEl = document.createElement("div");
    actorEl.textContent = actor;
    actorEl.setAttribute("style", "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem)");
    body.appendChild(actorEl);
  }
  el.appendChild(body);

  return el;
}

/**
 * Pure DOM: render the expanded view for one audit row. Shows every
 * known field as a key/value table; if the row has the proposal
 * shape (rule_id + target_csv + target_row_key) we also surface a
 * "Jump to Proposals lane" hint so the operator can find the
 * matching live row.
 */
export function buildHistoryRowDetailElement(row, opts = {}) {
  const wrap = document.createElement("div");
  wrap.className = "ea-history-row-detail";
  wrap.setAttribute(
    "style",
    [
      "padding:8px 10px",
      "margin-top:-2px",
      "margin-bottom:4px",
      "background:rgba(22,25,31,0.85)",
      "border:1px solid #2c2f36",
      "border-top:none",
      "border-radius:0 0 4px 4px",
      "font-size:var(--lux-fs-xs, 0.8rem)",
    ].join(";"),
  );

  // We render every non-empty field as kv table rows so audit
  // surfaces stay forensic — no "convenient" summarisation that hides
  // a field the operator might need for compliance later.
  const fields = [
    "timestamp",
    "kind",
    "decision",
    "rule_id",
    "target_csv",
    "target_column",
    "target_row_key",
    "actor",
    "accepted_by",
    "notes",
    "summary",
    "status",
    "request_id",
    "compute_run_id",
    "actor_subject_hash",
  ];
  const table = document.createElement("table");
  table.setAttribute(
    "style",
    "border-collapse:collapse;width:100%;background:transparent",
  );
  const tbody = document.createElement("tbody");
  let rowsRendered = 0;
  for (const f of fields) {
    const v = row?.[f];
    if (v == null || String(v).trim() === "") continue;
    const tr = document.createElement("tr");
    const tdK = document.createElement("td");
    tdK.textContent = f;
    tdK.setAttribute(
      "style",
      "padding:3px 6px;color:var(--lux-text-muted, #9aa1ad);border-bottom:1px solid #2c2f36;font-family:ui-monospace,monospace;font-size:var(--lux-fs-xs, 0.8rem);vertical-align:top;min-width:120px",
    );
    const tdV = document.createElement("td");
    tdV.textContent = String(v);
    tdV.setAttribute(
      "style",
      "padding:3px 6px;color:#e8eaed;border-bottom:1px solid #2c2f36;font-family:ui-monospace,monospace;font-size:var(--lux-fs-xs, 0.8rem);word-break:break-all",
    );
    tr.appendChild(tdK);
    tr.appendChild(tdV);
    tbody.appendChild(tr);
    rowsRendered += 1;
  }
  table.appendChild(tbody);
  wrap.appendChild(table);

  if (rowsRendered === 0) {
    const empty = document.createElement("div");
    empty.textContent = "(no extra audit fields)";
    empty.setAttribute("style", "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem);font-style:italic");
    wrap.appendChild(empty);
  }

  // If this is a proposal_decision row and the host wired
  // ``opts.onJumpToProposal(ruleId, rowKey)``, expose a button. We
  // do not silently switch lanes — the operator clicks deliberately.
  if (
    (row?.kind === "proposal_decision" || row?.kind === "decision_event") &&
    row?.rule_id &&
    typeof opts.onJumpToProposal === "function"
  ) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Find in Proposals lane";
    btn.setAttribute(
      "style",
      [
        "margin-top:6px",
        "background:#22262e",
        "color:#e8eaed",
        "border:1px solid #2c5fb8",
        "border-radius:var(--lux-r-ctl, 4px)",
        "padding:4px 10px",
        "font:inherit",
        "font-size:var(--lux-fs-xs, 0.8rem)",
        "cursor:pointer",
      ].join(";"),
    );
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      try {
        opts.onJumpToProposal(String(row.rule_id), String(row.target_row_key || ""));
      } catch (e) {
        console.warn("[luxon-history-lane] onJumpToProposal threw:", e);
      }
    });
    wrap.appendChild(btn);
  }

  return wrap;
}

/**
 * Render the full History lane into ``host``: filter chips +
 * scrollable list of collapsed rows. Caller is responsible for the
 * actual decisions fetch.
 *
 * @param {HTMLElement} host
 * @param {Array<object>} decisions
 * @param {{
 *   onJumpToProposal?: (ruleId: string, rowKey: string) => void,
 *   activeFilter?: string,
 *   onFilterChange?: (filter: string) => void,
 *   loading?: boolean,
 *   error?: string,
 * }} [opts]
 */
export function renderHistoryLane(host, decisions, opts = {}) {
  if (!(host instanceof HTMLElement)) return;
  host.innerHTML = "";

  const list = Array.isArray(decisions) ? decisions : [];
  const activeFilter = String(opts.activeFilter || "all").trim() || "all";

  // Filter chips.
  const chipsRow = document.createElement("div");
  chipsRow.className = "ea-history-filter-row";
  chipsRow.setAttribute(
    "style",
    "display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px",
  );
  for (const f of _AVAILABLE_FILTERS) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.textContent = f.label;
    chip.dataset.filter = f.id;
    const isActive = f.id === activeFilter;
    chip.setAttribute(
      "style",
      [
        `background:${isActive ? "var(--lux-move-strong, #2c5fb8)" : "transparent"}`,
        `color:${isActive ? "var(--lux-text, #e8eaed)" : "var(--lux-text-muted, #9aa1ad)"}`,
        `border:1px solid ${isActive ? "var(--lux-move-strong, #2c5fb8)" : "var(--lux-border-subtle, #2c2f36)"}`,
        "border-radius:var(--lux-r-pill, 12px)",
        "padding:2px 10px",
        "font:inherit",
        "font-size:var(--lux-fs-xs, 0.8rem)",
        "cursor:pointer",
      ].join(";"),
    );
    chip.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (typeof opts.onFilterChange === "function") opts.onFilterChange(f.id);
    });
    chipsRow.appendChild(chip);
  }
  host.appendChild(chipsRow);

  // Loading / error states take precedence over content.
  if (opts.loading) {
    const stub = document.createElement("div");
    stub.textContent = "Loading recent decisions…";
    stub.setAttribute("style", "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem);font-style:italic;padding:8px 0");
    host.appendChild(stub);
    return;
  }
  if (opts.error) {
    const err = document.createElement("div");
    err.textContent = `Decision feed unavailable: ${opts.error}`;
    err.setAttribute("style", "color:var(--lux-act, #e95c5c);font-size:var(--lux-fs-xs, 0.8rem);padding:8px 0");
    host.appendChild(err);
    return;
  }

  const filtered = filterDecisionsByKind(list, activeFilter);
  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.textContent =
      activeFilter === "all"
        ? "No decisions recorded for this bid yet."
        : "No decisions of this kind yet — try the All filter.";
    empty.setAttribute("style", "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem);font-style:italic;padding:8px 0");
    host.appendChild(empty);
    // No dead ends: the first decisions usually come from accepting
    // vendor link proposals, so the empty bid carries that pathway.
    if (activeFilter === "all") {
      host.appendChild(
        pathwayButton("Decide on Vendor Links →", { id: "vendor_links" }),
      );
    }
    return;
  }

  const rowsWrap = document.createElement("div");
  rowsWrap.className = "ea-history-rows";
  rowsWrap.setAttribute("style", "display:flex;flex-direction:column;gap:0");
  host.appendChild(rowsWrap);

  // "One expanded row at a time" invariant — we track the active
  // row id in closure rather than going through a separate
  // setExpandedCard helper because the History rows are not cards
  // and don't share the .ea-proposal class structure.
  let activeRowId = "";
  for (let i = 0; i < filtered.length; i++) {
    const row = filtered[i];
    const rowEl = buildHistoryRowElement(row, { index: i });
    rowsWrap.appendChild(rowEl);

    let detail = null;
    const toggleRow = () => {
      const wasActive = activeRowId === rowEl.dataset.historyRowId;
      // Collapse the currently-active row (if any) by removing its
      // detail element from the DOM. We re-create the detail on each
      // expand rather than hide-and-show because the detail content
      // is cheap to render and keeping the DOM minimal avoids stale
      // listeners.
      const prevDetail = rowsWrap.querySelector(".ea-history-row-detail");
      if (prevDetail) prevDetail.remove();
      // Reset every row's expanded state, then mark this one (one-at-a-time).
      for (const r of rowsWrap.querySelectorAll(".ea-history-row")) {
        r.setAttribute("aria-expanded", "false");
      }
      activeRowId = wasActive ? "" : rowEl.dataset.historyRowId;
      if (!wasActive) {
        rowEl.setAttribute("aria-expanded", "true");
        detail = buildHistoryRowDetailElement(row, {
          onJumpToProposal: opts.onJumpToProposal,
        });
        rowEl.insertAdjacentElement("afterend", detail);
      }
    };
    rowEl.addEventListener("click", toggleRow);
    rowEl.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        toggleRow();
      }
    });
  }
}
