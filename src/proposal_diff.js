/**
 * S11-3 — inline proposal diff (no modal).
 *
 * Pure layer: takes a raw proposal row from ``openclaw_proposals.csv``
 * and returns a structured diff payload + a DOM element renderer that
 * is fully self-contained (no closures over the viewer, no fetches,
 * no SSE listeners). The caller (the Governance panel's
 * Proposals lane) decides where to attach the returned element and
 * supplies a small opts bag for optional behaviour (e.g. highlight
 * the entity in the 3D scene).
 *
 * Row-key shape comes from
 * ``app/cad_pipeline/intelligence/apply_proposals.py`` —
 * ``col1=val1|col2=val2|…`` — and is shared across every operational
 * CSV the proposer touches. The only field we lift specially is
 * ``ifc_global_id`` because it doubles as the xeokit entity handle
 * we hand to the optional ``onHighlightInScene`` callback.
 *
 * Contract: ``app/docs/UI_SURFACE_INVENTORY.md`` §4 (the lanes share
 * one expand idiom; no new panel, no modal).
 */

const _IFC_GLOBAL_ID_KEYS = ["ifc_global_id", "ifcGlobalId", "globalId", "global_id"];

/**
 * Parse a ``"col1=val1|col2=val2"`` row-key string into a key-value
 * map. Forgiving by design — a malformed segment is silently dropped
 * (the canonical ``parse_row_key`` in the Python pipeline raises, but
 * this is just the UI's rendering layer, so we degrade rather than
 * crash). Empty / nullish input -> ``{}``.
 *
 * @param {string} rowKey
 * @returns {Record<string, string>}
 */
export function parseTargetRowKey(rowKey) {
  const text = String(rowKey ?? "").trim();
  if (!text) return {};
  /** @type {Record<string, string>} */
  const out = {};
  for (const segment of text.split("|")) {
    const eq = segment.indexOf("=");
    if (eq <= 0) continue;
    const k = segment.slice(0, eq).trim();
    const v = segment.slice(eq + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

/**
 * Build the structured diff payload for one proposal row. Pure; safe
 * to call in tests with a plain object.
 *
 * @param {Record<string, unknown>} proposalRow  one row from openclaw_proposals.csv
 * @returns {{
 *   targetCsv: string,
 *   targetColumn: string,
 *   targetRowKey: string,
 *   keyFields: Record<string, string>,
 *   oldValue: string,
 *   newValue: string,
 *   hasDiff: boolean,
 *   ifcGlobalId: string,
 *   ruleId: string,
 *   status: string,
 *   rejectionReason: string,
 * }}
 */
export function buildProposalDiffPayload(proposalRow) {
  const row = proposalRow && typeof proposalRow === "object" ? proposalRow : {};
  const targetCsv = String(row.target_csv ?? "").trim();
  const targetColumn = String(row.target_column ?? "").trim();
  const targetRowKey = String(row.target_row_key ?? "").trim();
  const oldValue = String(row.old_value ?? "");
  const newValue = String(row.new_value ?? "");
  const ruleId = String(row.rule_id ?? "").trim();
  const status = String(row.status ?? "").trim();
  const rejectionReason = String(row.rejection_reason ?? "").trim();
  const keyFields = parseTargetRowKey(targetRowKey);

  // Extract the IFC GlobalId if the row key carries one under any of
  // the historically-used names. We do not synthesise one from
  // ``component_id`` — components.csv carries the mapping but the
  // proposer's row key alone is not enough to look it up here.
  let ifcGlobalId = "";
  for (const k of _IFC_GLOBAL_ID_KEYS) {
    const v = keyFields[k];
    if (v) {
      ifcGlobalId = v;
      break;
    }
  }

  return {
    targetCsv,
    targetColumn,
    targetRowKey,
    keyFields,
    oldValue,
    newValue,
    hasDiff: oldValue !== newValue,
    ifcGlobalId,
    ruleId,
    status,
    rejectionReason,
  };
}

/**
 * Build the inline-expand detail element for one proposal. The
 * returned element is unattached; the caller appends it where it
 * wants (typically directly after the proposal card's header).
 *
 * Layout (read top-down):
 *
 *   ┌─────────────────────────────────────────────────────────┐
 *   │ Diff summary line: target_csv :: target_column           │
 *   │                                                          │
 *   │ Row identity table: each col=val from the row key        │
 *   │   ┌──────────┬──────────────┐                            │
 *   │   │ column   │ value        │                            │
 *   │   ├──────────┼──────────────┤                            │
 *   │   │ scene_id │ S01          │                            │
 *   │   │ …        │ …            │                            │
 *   │   └──────────┴──────────────┘                            │
 *   │                                                          │
 *   │ Value diff (Before / After cells, monospace, wrap)        │
 *   │                                                          │
 *   │ [Highlight in 3D] button — only when ifcGlobalId present │
 *   │                            AND opts.onHighlightInScene   │
 *   │                            is a function                 │
 *   │                                                          │
 *   │ [Vendor + vector recall — S11-4 placeholder]             │
 *   └─────────────────────────────────────────────────────────┘
 *
 * The "Highlight in 3D" button is the only mutation surface in this
 * slice; everything else is read-only metadata. The button's
 * pressed-state is the caller's responsibility — we just fire
 * ``opts.onHighlightInScene(ifcGlobalId)`` on click and let the
 * caller toggle highlight state in the xeokit scene.
 *
 * @param {ReturnType<typeof buildProposalDiffPayload>} payload
 * @param {{
 *   onHighlightInScene?: (ifcGlobalId: string) => void,
 *   highlightLabel?: string,
 * }} [opts]
 * @returns {HTMLElement}
 */
export function buildProposalDiffElement(payload, opts = {}) {
  const wrap = document.createElement("div");
  wrap.className = "ea-proposal-detail";
  wrap.setAttribute(
    "style",
    [
      "display:flex",
      "flex-direction:column",
      "gap:8px",
      "padding:10px",
      "margin-top:6px",
      "background:rgba(22,25,31,0.55)",
      "border:1px solid #2c2f36",
      "border-radius:var(--lux-r-card, 6px)",
      "font-size:var(--lux-fs-sm, 0.875rem)",
      "color:#d2d6dc",
    ].join(";"),
  );

  // Diff summary line.
  const summary = document.createElement("div");
  summary.className = "ea-proposal-detail-summary";
  summary.setAttribute("style", "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem)");
  const targetText =
    payload.targetCsv || payload.targetColumn
      ? `${payload.targetCsv || "—"}::${payload.targetColumn || "—"}`
      : "(target unknown)";
  summary.textContent = targetText;
  wrap.appendChild(summary);

  // Row identity table.
  const keyEntries = Object.entries(payload.keyFields || {});
  if (keyEntries.length) {
    const table = document.createElement("table");
    table.className = "ea-proposal-detail-keys";
    table.setAttribute(
      "style",
      "border-collapse:collapse;width:100%;background:transparent",
    );
    const tbody = document.createElement("tbody");
    for (const [k, v] of keyEntries) {
      const tr = document.createElement("tr");
      const tdK = document.createElement("td");
      tdK.textContent = k;
      tdK.setAttribute(
        "style",
        "padding:3px 6px;color:var(--lux-text-muted, #9aa1ad);border:1px solid #2c2f36;font-family:ui-monospace,monospace;font-size:var(--lux-fs-xs, 0.8rem)",
      );
      const tdV = document.createElement("td");
      tdV.textContent = v;
      tdV.setAttribute(
        "style",
        "padding:3px 6px;color:#e8eaed;border:1px solid #2c2f36;font-family:ui-monospace,monospace;font-size:var(--lux-fs-xs, 0.8rem);word-break:break-all",
      );
      tr.appendChild(tdK);
      tr.appendChild(tdV);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
  }

  // Value diff (Before / After). Side-by-side at desktop widths;
  // stacks at narrow widths because the cells are display:grid not
  // float, so a single-column layout falls out naturally.
  const diffGrid = document.createElement("div");
  diffGrid.className = "ea-proposal-detail-diff";
  diffGrid.setAttribute(
    "style",
    [
      "display:grid",
      "grid-template-columns:minmax(140px,1fr) minmax(140px,1fr)",
      "gap:8px",
    ].join(";"),
  );

  function _diffCell(label, value, accent) {
    const cell = document.createElement("div");
    cell.setAttribute(
      "style",
      [
        "padding:6px 8px",
        `background:${accent === "old" ? "rgba(192,84,84,0.10)" : "rgba(99,167,255,0.10)"}`,
        `border:1px solid ${accent === "old" ? "#c05454" : "#63a7ff"}`,
        "border-radius:var(--lux-r-ctl, 4px)",
        "overflow:hidden",
      ].join(";"),
    );
    const labelEl = document.createElement("div");
    labelEl.textContent = label;
    labelEl.setAttribute(
      "style",
      "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:3px",
    );
    const valueEl = document.createElement("pre");
    valueEl.textContent = value || "(empty)";
    valueEl.setAttribute(
      "style",
      [
        "margin:0",
        "color:#e8eaed",
        "font-family:ui-monospace,monospace",
        "font-size:var(--lux-fs-xs, 0.8rem)",
        "white-space:pre-wrap",
        "word-break:break-word",
      ].join(";"),
    );
    cell.appendChild(labelEl);
    cell.appendChild(valueEl);
    return cell;
  }

  diffGrid.appendChild(_diffCell("Before", payload.oldValue, "old"));
  diffGrid.appendChild(_diffCell("After", payload.newValue, "new"));
  wrap.appendChild(diffGrid);

  if (!payload.hasDiff) {
    const sameNote = document.createElement("div");
    sameNote.setAttribute("style", "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem);font-style:italic");
    sameNote.textContent =
      "Before and After are identical — this proposal would be a no-op. Likely from a deduped rule firing on a row that already matched.";
    wrap.appendChild(sameNote);
  }

  // Highlight in 3D button (only when both globalId + callback exist).
  if (payload.ifcGlobalId && typeof opts.onHighlightInScene === "function") {
    const btnRow = document.createElement("div");
    btnRow.setAttribute("style", "display:flex;gap:6px;align-items:center");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ea-proposal-detail-highlight";
    btn.textContent = opts.highlightLabel || "Highlight in 3D";
    btn.setAttribute(
      "style",
      [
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
        opts.onHighlightInScene(payload.ifcGlobalId);
      } catch (e) {
        // Swallow — the highlight is a UX nicety, not a critical path.
        console.warn("[luxon-proposal-diff] highlight callback threw:", e);
      }
    });
    btnRow.appendChild(btn);
    const gidPill = document.createElement("code");
    gidPill.textContent = payload.ifcGlobalId;
    gidPill.setAttribute(
      "style",
      "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem);font-family:ui-monospace,monospace",
    );
    btnRow.appendChild(gidPill);
    wrap.appendChild(btnRow);
  }

  // S11-4 — context anchor. Vendor + vector recall content is fetched
  // async by the caller (it owns the gateway client) and rendered into
  // this anchor via mountProposalContext(). Until that lands, show
  // an unobtrusive loading state. If the caller never calls
  // mountProposalContext, the anchor stays empty rather than
  // pretending the data is missing.
  const contextAnchor = document.createElement("div");
  contextAnchor.className = "ea-proposal-detail-context";
  contextAnchor.setAttribute(
    "style",
    "padding-top:4px;border-top:1px dashed #2c2f36;margin-top:4px",
  );
  const loading = document.createElement("div");
  loading.className = "ea-proposal-detail-context-loading";
  loading.setAttribute("style", "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem);font-style:italic");
  loading.textContent = "Loading vendor + past-decision context…";
  contextAnchor.appendChild(loading);
  wrap.appendChild(contextAnchor);

  return wrap;
}

/**
 * S11-4 — render a fetched :class:`ProposalContext` payload into
 * the anchor that :func:`buildProposalDiffElement` reserved.
 *
 * The payload shape mirrors
 * ``cad_pipeline.intelligence.proposal_context.proposal_context_to_dict``:
 *
 *   {
 *     vendor: { vendor_id, on_time_rate, total_rows, committed_rows, bid_count } | null,
 *     recall: [{ rule_id, status, target_csv, target_column, target_row_key, summary, distance }, ...]
 *   }
 *
 * Caller is responsible for the fetch. The host's gateway client is
 * the right place to issue the GET; this module stays pure DOM.
 *
 * @param {HTMLElement} detailEl  the element returned by buildProposalDiffElement
 * @param {{vendor: any, recall: any[]} | null} payload
 * @returns {boolean}  true if the anchor was found + rendered, false otherwise
 */
export function mountProposalContext(detailEl, payload) {
  if (!(detailEl instanceof HTMLElement)) return false;
  const anchor = detailEl.querySelector(".ea-proposal-detail-context");
  if (!(anchor instanceof HTMLElement)) return false;
  anchor.innerHTML = "";

  const data = payload && typeof payload === "object" ? payload : { vendor: null, recall: [] };
  const vendor = data.vendor && typeof data.vendor === "object" ? data.vendor : null;
  const recall = Array.isArray(data.recall) ? data.recall : [];

  if (!vendor && recall.length === 0) {
    const noData = document.createElement("div");
    noData.className = "ea-proposal-detail-context-empty";
    noData.setAttribute("style", "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem);font-style:italic");
    noData.textContent =
      "No vendor signal or past-decision context for this proposal yet.";
    anchor.appendChild(noData);
    return true;
  }

  if (vendor) {
    const v = document.createElement("div");
    v.className = "ea-proposal-detail-vendor";
    v.setAttribute(
      "style",
      "display:flex;align-items:center;gap:8px;padding:6px 8px;background:rgba(99,167,255,0.08);border:1px solid #2c5fb8;border-radius:var(--lux-r-ctl, 4px);margin-bottom:6px;font-size:var(--lux-fs-xs, 0.8rem)",
    );

    const rate = Number(vendor.on_time_rate ?? 0);
    const rateText = Number.isFinite(rate) ? `${Math.round(rate * 100)}%` : "—";
    const totalRows = Number(vendor.total_rows ?? 0);
    const committedRows = Number(vendor.committed_rows ?? 0);
    // Severity: a vendor delivering <60 % committed is "behind"; <80 % is
    // "watch"; >=80 % is "ok". The colour matches the DFMA badge palette.
    let severity = "ok";
    if (totalRows >= 3) {
      if (rate < 0.6) severity = "fail";
      else if (rate < 0.8) severity = "warning";
    } else {
      severity = "unknown";
    }
    const severityColor = {
      ok: "var(--lux-go, #5ec06d)",
      warning: "var(--lux-check, #f0a14b)",
      fail: "var(--lux-act, #e95c5c)",
      unknown: "var(--lux-text-muted, #9aa1ad)",
    }[severity];

    const label = document.createElement("strong");
    label.textContent = String(vendor.vendor_id || "(unknown vendor)");
    label.setAttribute("style", "color:#e8eaed;font-size:var(--lux-fs-xs, 0.8rem)");
    v.appendChild(label);

    const rateChip = document.createElement("span");
    rateChip.textContent = `${rateText} on-time`;
    rateChip.setAttribute(
      "style",
      `color:${severityColor};font-size:var(--lux-fs-xs, 0.8rem);font-weight:600`,
    );
    v.appendChild(rateChip);

    const counts = document.createElement("span");
    counts.textContent = `${committedRows} / ${totalRows} build-layer rows committed${
      vendor.bid_count > 1 ? ` · across ${vendor.bid_count} bids` : ""
    }`;
    counts.setAttribute("style", "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem);margin-left:auto");
    v.appendChild(counts);

    anchor.appendChild(v);
  }

  if (recall.length > 0) {
    const recallWrap = document.createElement("div");
    recallWrap.className = "ea-proposal-detail-recall";
    recallWrap.setAttribute(
      "style",
      "display:flex;flex-direction:column;gap:4px",
    );
    const head = document.createElement("div");
    head.textContent = "Most-similar past decisions";
    head.setAttribute(
      "style",
      "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:2px",
    );
    recallWrap.appendChild(head);

    for (const r of recall.slice(0, 3)) {
      const row = document.createElement("div");
      row.className = "ea-proposal-detail-recall-row";
      row.setAttribute(
        "style",
        "display:flex;align-items:flex-start;gap:6px;padding:4px 6px;background:rgba(22,25,31,0.55);border:1px solid #2c2f36;border-radius:var(--lux-r-ctl, 4px);font-size:var(--lux-fs-xs, 0.8rem)",
      );
      const statusPill = document.createElement("span");
      const recallStatus = String(r.status || "").toLowerCase();
      const statusBg = {
        accepted: "color-mix(in srgb, var(--lux-go, #5ec06d) 18%, transparent)",
        rejected: "color-mix(in srgb, var(--lux-act, #e95c5c) 18%, transparent)",
        deferred: "color-mix(in srgb, var(--lux-check, #f0a14b) 18%, transparent)",
        hold: "color-mix(in srgb, var(--lux-check, #f0a14b) 18%, transparent)",
      }[recallStatus] ||
        "color-mix(in srgb, var(--lux-text-muted, #9aa1ad) 18%, transparent)";
      statusPill.textContent = r.status || "?";
      statusPill.setAttribute(
        "style",
        `background:${statusBg};color:#e8eaed;padding:2px 6px;border-radius:var(--lux-r-ctl, 3px);font-size:var(--lux-fs-xs, 0.8rem);text-transform:uppercase;letter-spacing:0.05em;flex-shrink:0`,
      );
      row.appendChild(statusPill);

      const text = document.createElement("div");
      text.setAttribute("style", "flex:1;color:#d2d6dc;word-break:break-word");
      const ruleId = String(r.rule_id || "").trim();
      const summary = String(r.summary || "").trim();
      text.textContent = ruleId
        ? summary
          ? `${ruleId} — ${summary}`
          : ruleId
        : summary || "(no summary)";
      row.appendChild(text);

      const dist = Number(r.distance ?? 0);
      const distChip = document.createElement("span");
      distChip.textContent = Number.isFinite(dist) ? `d=${dist.toFixed(2)}` : "";
      distChip.setAttribute(
        "style",
        "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem);font-family:ui-monospace,monospace;flex-shrink:0",
      );
      row.appendChild(distChip);

      recallWrap.appendChild(row);
    }
    anchor.appendChild(recallWrap);
  }
  return true;
}

/**
 * Mark which proposal card is currently expanded by toggling a single
 * class on the matching child of ``listEl``. Caller passes ``""`` to
 * collapse everything. Returns the newly-active card element, or
 * ``null`` if no match (or all collapsed).
 *
 * Centralises the "only one card expanded at a time" invariant so the
 * Console's Proposals lane never accidentally lets two diff payloads
 * occupy the same scroll region.
 *
 * @param {HTMLElement} listEl
 * @param {string} cardId
 * @returns {HTMLElement|null}
 */
export function setExpandedCard(listEl, cardId) {
  if (!listEl || !(listEl instanceof HTMLElement)) return null;
  let active = null;
  const cards = listEl.querySelectorAll(".ea-proposal");
  for (const card of cards) {
    if (!(card instanceof HTMLElement)) continue;
    const id = card.dataset.proposalCardId || "";
    const isActive = id && id === cardId;
    card.classList.toggle("is-expanded", Boolean(isActive));
    if (isActive) active = card;
  }
  return active;
}
