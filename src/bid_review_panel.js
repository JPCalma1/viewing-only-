/**
 * Bid-document review lanes — the PDF-only advisory extractors
 * (President's Hill gaps P1–P5) surfaced as read-only review tables, plus the
 * `bid_document_readiness.csv` roll-up.
 *
 * Advisory rows stay `raw` | `needs_human`. Contract terms apply via
 * `commercial_standard_ui.js`; RCD baseline candidates apply via
 * `POST /v1/rcd/apply-proposals` (draft only — machine never approves). LEED
 * accept stays approver-gated. Schedule BOQ candidate remains review-only.
 *
 * Data flow mirrors `commercial_standard_ui.js`: pure GET on the public artifact
 * URLs the manifest advertises under `viewer.outputArtifacts`, fetched through
 * the shared artifact cache and parsed client-side. The four proposal URLs are
 * siblings of the readiness/verify CSVs already plumbed into the EA `urls`
 * object, so they are *derived* here (see `laneArtifactUrl`) rather than needing
 * a new key threaded through the budget-frozen `main.js` / `ea_panel.js`.
 *
 * Fully fail-open: a missing / 404 CSV renders nothing for that lane, and an
 * empty package renders nothing at all (the section stays silent).
 */

import { geometryUrlInScope } from "./geometry_scope.js";
import { fetchArtifactText } from "./workspace/artifact_source.js";
import { parseDelimited } from "./lib/csv.js";
import { bidContext, setRcd } from "./state/stores.js";
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";
import { fetchDrawingIntel, xrefsFromSheet } from "./drawing_intel.js";
import { liveOpenBid } from "./live_open_bid.js";
import { mountPdfBoqReview } from "./pdf_boq_review_ui.js";
import { resolveProjectBidFromPrefix } from "./project_slug.js";
import { paintRcdVacuumYieldLine, splitRcdApplyRows, paintRcdApplyOnmHeldLine } from "./rcd_vacuum_yield_face.js";
import { fetchRuntimeState } from "./runtime_state_face.js";
import { paintStateRead } from "./state_read_face.js";
import { BID_REVIEW_CATCH_JOIN_ID, paintCatchJoinOn } from "./tuesday_rail_catch_join.js";
import { keyForRetryableWrite, settleRetryableWrite } from "./idempotency_header.js";

const CARD_MARK = "bid-review-lanes";

async function _gw(path, init = {}, opts = {}) {
  const { gatewayFetch } = await import("./gateway/client.js");
  return gatewayFetch(path, init, { panel: "bid_review", ...opts });
}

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

const _joined = (...vals) => vals.map((v) => String(v ?? "").trim()).filter(Boolean).join(" ");

// review_status -> chip kind. Advisory rows are always raw|needs_human; anything
// else (defensive) renders muted.
const _STATUS_KIND = { raw: "warn", needs_human: "warn", accepted: "ok", matched: "ok" };

/** A small review-state chip (data-kind ok|warn|muted), shared with the vacc styling. */
export function reviewStatusChip(status) {
  const s = String(status || "").trim().toLowerCase();
  return el("span", { cls: "luxon-pill", text: s || "—", attrs: { "data-vacc": "" } });
}
// data-* set after creation (el() has no attrs passthrough for these two).
function _chip(status) {
  const c = reviewStatusChip(status);
  const s = String(status || "").trim().toLowerCase();
  c.setAttribute("data-kind", _STATUS_KIND[s] || "muted");
  c.setAttribute("data-status", s);
  return c;
}

/**
 * One collapsible lane table from a column spec. Pure (no fetch); rows are
 * capped so a 200-door schedule cannot blow up the DOM.
 * @param {{heading: string, rows?: Array<object>, cols?: Array<{label:string,get:Function,chip?:boolean,max?:number}>, limit?: number}} lane
 */
export function laneTable(lane = {}) {
  const rows = Array.isArray(lane.rows) ? lane.rows : [];
  const cols = Array.isArray(lane.cols) ? lane.cols : [];
  const limit = lane.limit || 200;
  const heading = lane.heading ?? lane.title ?? "Lane";
  const details = el("details", { cls: "vcat-form" }, [
    el("summary", { text: `${heading} (${rows.length})` }),
  ]);
  if (!rows.length || !cols.length) return details;
  const table = el("table", { cls: "vcat-table" });
  table.appendChild(el("thead", {}, [el("tr", {}, cols.map((c) => el("th", { text: c.label })))]));
  const tbody = el("tbody");
  for (const r of rows.slice(0, limit)) {
    const tds = cols.map((c) => {
      if (c.chip) return el("td", {}, [_chip(c.get(r))]);
      let v = String(c.get(r) ?? "");
      if (c.max && v.length > c.max) v = `${v.slice(0, c.max)}…`;
      const td = el("td", { text: v });
      if (c.sheet) {
        const links = sheetCalloutLinks(v, xrefsFromSheet({ xrefs: lane.xrefs }, v));
        if (links) td.appendChild(links);
      }
      return td;
    });
    tbody.appendChild(el("tr", {}, tds));
  }
  table.appendChild(tbody);
  details.appendChild(table);
  return details;
}

/**
 * Phase 23 W3 — "Open detail sheet" links under a Sheet cell, one per callout
 * edge leaving that sheet. Links open the target sheet's rendered page image;
 * an unresolved edge still names its target sheet. Never invents edges.
 * @param {string} sheetNo
 * @param {any[]} edges
 * @returns {DocumentFragment|null}
 */
export function sheetCalloutLinks(sheetNo, edges = []) {
  if (!edges.length) return null;
  const frag = document.createDocumentFragment();
  for (const edge of edges.slice(0, 3)) {
    const label = edge.detailRef
      ? tr("Open detail {detail} on {sheet}")
          .replace("{detail}", String(edge.detailRef))
          .replace("{sheet}", String(edge.toSheetNo))
      : tr("Open detail sheet {sheet}").replace("{sheet}", String(edge.toSheetNo));
    const node = edge.targetImageUrl
      ? el("a", { text: label, attrs: { href: edge.targetImageUrl, target: "_blank", rel: "noopener noreferrer" } })
      : el("span", { text: label, title: String(edge.targetSheetTitle || edge.toSheetNo || "") });
    node.classList.add("ds-xref-link");
    frag.appendChild(node);
  }
  return frag;
}

/** The readiness roll-up (`bid_document_readiness.csv`) as a metric/value grid. */
export function readinessSummary(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const grid = el("div", { cls: "vcat-param-grid" });
  for (const r of list) {
    const metric = String(r.metric || "").trim();
    if (!metric) continue;
    grid.appendChild(el("span", { cls: "vcat-param-k", text: metric.replace(/_/g, " ") }));
    grid.appendChild(el("span", { cls: "vcat-param-v", text: readinessValueText(r) }));
  }
  return grid.childNodes.length ? grid : null;
}

/** GLM honesty rows carry the cue-only / gate note so a miss is not silent. */
export function readinessValueText(row) {
  const value = String(row?.value ?? "");
  const metric = String(row?.metric || "");
  const notes = String(row?.notes || "").trim();
  if (
    (metric.endsWith("llm_engaged") ||
      metric === "rcd_llm_pages" ||
      metric === "pdf_table_rows" ||
      metric === "rcd_interiors_rows" ||
      metric === "ocr_pages") &&
    notes
  ) {
    return `${value} — ${notes}`;
  }
  return value;
}

// Lane display specs. `get(row) -> string`; `chip` renders the review-state
// badge; `max` truncates long prose. Columns are curated subsets of each
// extractor's *_PROPOSAL_FIELDNAMES (see app/cad_pipeline/transform).
export const LANE_SPECS = [
  {
    mark: "contract_terms",
    heading: "Contract terms — FIDIC / Appendix",
    urlKey: "contractTermsProposalsCsv",
    file: "contract_terms_proposals.csv",
    cols: [
      { label: "Term", get: (r) => r.term_label || r.term_key },
      { label: "Value", get: (r) => _joined(r.proposed_value, r.value_unit) },
      { label: "FIDIC", get: (r) => r.fidic_subclause },
      { label: "Conf", get: (r) => r.confidence },
      { label: "Engine", get: (r) => r.engine },
      { label: "Status", get: (r) => r.review_status, chip: true },
    ],
  },
  {
    mark: "schedule_takeoff",
    heading: "Schedule takeoff",
    urlKey: "scheduleTakeoffProposalsCsv",
    file: "schedule_takeoff_proposals.csv",
    cols: [
      { label: "Type", get: (r) => r.schedule_type },
      { label: "Sheet", get: (r) => r.sheet_no, sheet: true },
      { label: "Mark", get: (r) => r.item_mark },
      { label: "Description", get: (r) => r.description, max: 56 },
      { label: "Qty", get: (r) => r.qty },
      { label: "UoM", get: (r) => r.uom },
      { label: "Conf", get: (r) => r.confidence },
      { label: "Status", get: (r) => r.review_status, chip: true },
    ],
  },
  {
    mark: "sustainability",
    heading: "Sustainability compliance — LEED / WELL",
    urlKey: "sustainabilityComplianceProposalsCsv",
    file: "sustainability_compliance_proposals.csv",
    cols: [
      { label: "Program", get: (r) => r.program },
      { label: "Type", get: (r) => r.requirement_type },
      { label: "Subject", get: (r) => r.subject, max: 36 },
      { label: "Requirement", get: (r) => r.requirement_text, max: 56 },
      { label: "Conf", get: (r) => r.confidence },
      { label: "Status", get: (r) => r.review_status, chip: true },
    ],
  },
  {
    mark: "rcd_baseline",
    heading: "RCD baseline candidates",
    urlKey: "rcdBaselineProposalsCsv",
    file: "rcd_baseline_proposals.csv",
    cols: [
      { label: "Group", get: (r) => r.rcd_group },
      { label: "Parameter", get: (r) => r.parameter },
      { label: "Value", get: (r) => _joined(r.value, r.unit) },
      { label: "Statement", get: (r) => r.statement, max: 56 },
      { label: "Conf", get: (r) => r.confidence },
      { label: "Status", get: (r) => r.review_status, chip: true },
    ],
  },
  {
    // P5 — boq_lines-shaped candidate derived from the takeoff. Promote via the
    // gate to boq_lines.csv (then the placeholder-IFC bridge gives geometry).
    mark: "schedule_boq_candidate",
    heading: "Candidate BOQ — promote to price",
    urlKey: "scheduleBoqCandidateCsv",
    file: "schedule_boq_candidate.csv",
    cols: [
      { label: "Type", get: (r) => r.element_tag },
      { label: "Sheet", get: (r) => r.level_hint, sheet: true },
      { label: "Code", get: (r) => r.item_code },
      { label: "Description", get: (r) => r.description, max: 56 },
      { label: "Qty", get: (r) => r.total_qty || r.num_units },
      { label: "UoM", get: (r) => r.uom },
      { label: "Conf", get: (r) => r.confidence },
      { label: "Status", get: (r) => r.review_status, chip: true },
    ],
  },
];

/** `dir/foo.csv` + `bar.csv` -> `dir/bar.csv`; "" when there is no usable anchor. */
export function siblingArtifactUrl(anchorUrl, fileName) {
  const s = String(anchorUrl || "").trim();
  const i = s.lastIndexOf("/");
  return i > 0 ? `${s.slice(0, i + 1)}${fileName}` : "";
}

/**
 * Resolve a lane CSV URL: prefer an explicit manifest key, else derive it as a
 * sibling of whatever publish CSV the EA `urls` object already carries (all live
 * under the same `…/csv/` prefix).
 */
export function laneArtifactUrl(urls = {}, directKey, fileName) {
  const direct = String((urls && urls[directKey]) || "").trim();
  if (direct) return direct;
  const anchor =
    (urls &&
      (urls.transformerReadinessReportCsv ||
        urls.publishOutputVerifyCsv ||
        urls.commercialTermsCsv ||
        urls.scopeMatrixCsv ||
        urls.boqLinesCsv)) ||
    "";
  return siblingArtifactUrl(anchor, fileName);
}

/** Compose the section from already-resolved rows (pure; no fetch). De-dups on re-render. */
export function renderBidReviewLanes(host, data = {}) {
  if (!host) return null;
  const prev = host.querySelector(`[data-card="${CARD_MARK}"]`);
  if (prev) prev.remove();
  const lanes = (data.lanes || []).filter((l) => Array.isArray(l.rows) && l.rows.length);
  const readinessRows = data.readinessRows || [];
  if (!lanes.length && !readinessRows.length) return null; // nothing -> stay silent

  const card = el("div", { cls: "vcat-accreditation ea-bid-review-card" });
  card.setAttribute("data-card", CARD_MARK);
  card.appendChild(el("div", { cls: "vcat-acc-subhead", text: "Bid-document review lanes (advisory)" }));
  const rcdYieldRows = (data.lanes || []).find((l) => l.mark === "rcd_baseline")?.rows || [];
  paintRcdVacuumYieldLine(card, readinessRows, rcdYieldRows, {
    tr,
    pathwayButton,
    planRows: data.planRows,
    state: data.state,
  });
  paintCatchJoinOn(card, data.state, {
    id: BID_REVIEW_CATCH_JOIN_ID,
    role: "bid-review-catch-join",
    document: card.ownerDocument,
    tr,
  });
  const summary = readinessSummary(readinessRows);
  if (summary) card.appendChild(summary);
  for (const lane of lanes) card.appendChild(laneTable({ ...lane, xrefs: data.xrefs }));

  const sust = lanes.find((l) => l.mark === "sustainability");
  if (sust && sust.rows.length) {
    const actions = el("div", { cls: "ea-leed-accept" });
    actions.appendChild(
      el("p", {
        cls: "vcat-hint",
        text: tr(
          "Approvers can accept these LEED/WELL material needs into committed requirements so STEP library → LEED can measure evidence coverage.",
        ),
      }),
    );
    const btn = el("button", {
      cls: "vcat-btn",
      text: tr("Accept LEED material needs"),
      attrs: { type: "button" },
    });
    const status = el("div", { cls: "vcat-hint" });
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      status.textContent = tr("Accepting…");
      try {
        const ctx = bidContext.get?.() || null;
        const prefix = String(
          ctx?.prefix || ctx?.keyPrefix || ctx?.key_prefix || ctx?.spacesKeyPrefix || "",
        ).trim();
        if (!prefix) {
          status.textContent = "";
          status.appendChild(
            document.createTextNode(tr("Open a published bid first (Versions).") + " "),
          );
          status.appendChild(pathwayButton(tr("Open Versions →"), { id: "versions" }));
          btn.disabled = false;
          return;
        }
        const needs = sust.rows
          .map((r) => ({
            proposal_id: String(r.proposal_id || ""),
            program: String(r.program || "LEED"),
            requirement_type: String(r.requirement_type || ""),
            subject: String(r.subject || ""),
            requirement_text: String(r.requirement_text || ""),
          }))
          .filter((n) => n.requirement_type && n.subject);
        const leedFp = `leed-accept:${prefix}:${JSON.stringify(needs)}`;
        const r = await _gw(
          "/v1/leed/requirements/accept",
          {
            method: "POST",
            body: JSON.stringify({ key_prefix: prefix, needs }),
          },
          { getOpenBid: () => prefix, idempotencyKey: keyForRetryableWrite(leedFp) },
        );
        settleRetryableWrite(leedFp, r.status);
        if (r.status === 404) {
          status.textContent = "";
          status.appendChild(
            document.createTextNode(
              tr("LEED coverage is turned off for this site. Ask your admin to turn it on.") + " ",
            ),
          );
          status.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
        } else if (r.status === 403) {
          status.textContent = "";
          status.appendChild(
            document.createTextNode(tr("Approver role required to accept LEED needs.") + " "),
          );
          status.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
        } else if (!r.ok) {
          status.textContent = "";
          status.appendChild(document.createTextNode(`HTTP ${r.status} `));
          status.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
        } else {
          const body = await r.json();
          status.textContent = `Accepted ${body.need_count || needs.length} LEED need(s). Open STEP library → LEED to see coverage.`;
          try {
            window.eventBus?.publish?.("decision:row_added", {
              source: "bid_review",
              kind: "leed_accept",
              needCount: body.need_count || needs.length,
              keyPrefix: prefix,
            });
          } catch {
            /* pulse is best-effort */
          }
          actions.appendChild(
            pathwayButton(tr("Open STEP library →"), { id: "components", view: "leed" }),
          );
        }
      } catch (e) {
        status.textContent = String(e?.message || e);
      } finally {
        btn.disabled = false;
      }
    });
    actions.append(btn, status);
    card.appendChild(actions);
  }

  const rcdLane = lanes.find((l) => l.mark === "rcd_baseline");
  if (rcdLane && rcdLane.rows.length) {
    const { apply: applyRows, heldTypical } = splitRcdApplyRows(rcdLane.rows);
    const actions = el("div", { cls: "ea-rcd-apply" });
    actions.appendChild(
      el("p", {
        cls: "vcat-hint",
        text: tr(
          "Process finds these RCD¹ candidates in the bid's PDFs and in the bound RCD folder. Apply one as a draft to update the RCD counts — a person still approves it. Machine never auto-approves.",
        ),
      }),
    );
    paintRcdApplyOnmHeldLine(actions, heldTypical.length, { tr, pathwayButton });
    const btn =
      applyRows.length > 0
        ? el("button", {
            cls: "vcat-btn",
            text: tr("Apply {n} RCD proposals (draft)").replace("{n}", String(applyRows.length)),
            attrs: { type: "button", "data-rcd-apply-proposals": "1" },
          })
        : null;
    const status = el("div", { cls: "vcat-hint" });
    if (btn) {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      status.textContent = tr("Applying draft RCD¹…");
      try {
        const ctx = bidContext.get?.() || null;
        const prefix = String(
          ctx?.prefix || ctx?.keyPrefix || ctx?.key_prefix || ctx?.spacesKeyPrefix || "",
        ).trim();
        const { project } = resolveProjectBidFromPrefix(prefix);
        if (!project) {
          status.textContent = "";
          status.appendChild(
            document.createTextNode(tr("Open a published bid first (Versions).") + " "),
          );
          status.appendChild(pathwayButton(tr("Open Versions →"), { id: "versions" }));
          btn.disabled = false;
          return;
        }
        const proposals = applyRows.map((r) => ({
          proposal_id: String(r.proposal_id || ""),
          rcd_group: String(r.rcd_group || ""),
          parameter: String(r.parameter || ""),
          value: String(r.value || ""),
          unit: String(r.unit || ""),
          statement: String(r.statement || ""),
          source_ref: String(r.source_ref || ""),
          confidence: String(r.confidence || ""),
        }));
        const rcdFp = `rcd-apply:${project}:${JSON.stringify(proposals)}`;
        const r = await _gw(
          "/v1/rcd/apply-proposals",
          {
            method: "POST",
            body: JSON.stringify({ project_slug: project, proposals }),
          },
          { getOpenBid: () => prefix, idempotencyKey: keyForRetryableWrite(rcdFp) },
        );
        settleRetryableWrite(rcdFp, r.status);
        if (r.status === 403) {
          status.textContent = "";
          status.appendChild(
            document.createTextNode(tr("Operator role required to apply RCD proposals.") + " "),
          );
          status.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
        } else if (r.status === 422) {
          const detail = await r.json().catch(() => ({}));
          status.textContent = String(detail.detail || tr("No recognised RCD proposals to apply."));
        } else if (!r.ok) {
          status.textContent = "";
          status.appendChild(document.createTextNode(`HTTP ${r.status} `));
          status.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
        } else {
          const body = await r.json();
          if (body?.descriptor) {
            try {
              setRcd(body.descriptor);
            } catch {
              /* store refresh is best-effort */
            }
          }
          const n = body?.applied?.proposal_count || proposals.length;
          const groups = Array.isArray(body?.applied?.groups)
            ? body.applied.groups.join(", ")
            : "";
          status.textContent = tr(
            "Applied {n} RCD proposal(s) as draft{groups}. Open RCD to review counts — you still approve.",
          )
            .replace("{n}", String(n))
            .replace("{groups}", groups ? ` (${groups})` : "");
          actions.appendChild(pathwayButton(tr("Open RCD →"), { id: "rcd" }));
          try {
            window.eventBus?.publish?.("decision:row_added", {
              source: "bid_review",
              kind: "rcd_apply_proposals",
              proposalCount: n,
              project,
            });
          } catch {
            /* pulse is best-effort */
          }
        }
      } catch (e) {
        status.textContent = String(e?.message || e);
      } finally {
        btn.disabled = false;
      }
    });
      actions.append(btn, status);
    } else {
      actions.appendChild(status);
    }
    card.appendChild(actions);
  }

  card.appendChild(el("div", { attrs: { "data-pdf-boq-review-host": "1" } }));
  host.appendChild(card);
  return card;
}

async function _laneRows(fetchText, url) {
  if (!url) return [];
  try {
    const res = await fetchText(url);
    if (!res || !res.ok || !res.text) return [];
    return parseDelimited(res.text, { maxRows: 5000 }).rows || [];
  } catch {
    return [];
  }
}

/**
 * Fetch + render the review lanes (+ readiness) into `host`.
 * Fully fail-open. `ctx` = { urls, fetchText? }.
 */
export async function mountBidReviewLanes(host, ctx = {}) {
  if (!host) return null;
  const urls = ctx.urls || {};
  const fetchText = ctx.fetchText || ((u) => fetchArtifactText(u));
  const ctxNow = bidContext.get?.() || null;
  const prefix = String(
    (typeof ctx.getPrefix === "function" && ctx.getPrefix()) ||
      ctxNow?.prefix ||
      ctxNow?.keyPrefix ||
      ctxNow?.key_prefix ||
      ctxNow?.spacesKeyPrefix ||
      "",
  ).trim();
  const inBid = (url) => (geometryUrlInScope(url, prefix) ? url : "");
  let card = null;
  try {
    const lanes = [];
    for (const spec of LANE_SPECS) {
      const url = inBid(laneArtifactUrl(urls, spec.urlKey, spec.file));
      const rows = await _laneRows(fetchText, url);
      lanes.push({ mark: spec.mark, heading: spec.heading, cols: spec.cols, rows });
    }
    const readyUrl = inBid(laneArtifactUrl(urls, "bidDocumentReadinessCsv", "bid_document_readiness.csv"));
    const readinessRows = await _laneRows(fetchText, readyUrl);
    const planUrl = inBid(laneArtifactUrl(urls, "planIndexCsv", "plan_index.csv"));
    const planRows = await _laneRows(fetchText, planUrl);
    let state = null;
    if (prefix) {
      try {
        const fetchState =
          typeof ctx.fetchRuntimeState === "function" ? ctx.fetchRuntimeState : fetchRuntimeState;
        state = await fetchState(prefix, { gatewayJson: ctx.gatewayJson });
      } catch {
        state = null;
      }
    }
    const getOpenBid = typeof ctx.getPrefix === "function"
      ? () => String(ctx.getPrefix() || "").trim() || liveOpenBid()
      : liveOpenBid;
    const intel = prefix ? await fetchDrawingIntel(prefix, { gatewayJson: ctx.gatewayJson, getOpenBid }) : null;
    card = renderBidReviewLanes(host, { lanes, readinessRows, planRows, state, xrefs: intel?.xrefs });
    if (card && state) paintStateRead(card, state);
  } catch {
    card = null; // additive section; never break Governance
  }
  const pdfHost = card?.querySelector("[data-pdf-boq-review-host]") || host;
  if (ctx.mountPdfBoqReview !== false) {
    try {
      await mountPdfBoqReview(pdfHost, {
        gatewayFetch: ctx.gatewayFetch || _gw,
        getPrefix: ctx.getPrefix,
        onDecided: ctx.onPdfBoqDecided,
      });
    } catch {
      /* PDF→BOQ lane is additive — never break the advisory card */
    }
  }
  return card;
}

export default { mountBidReviewLanes, renderBidReviewLanes, laneTable, readinessSummary, readinessValueText, laneArtifactUrl };
