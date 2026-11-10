/**
 * PDF→BOQ proposal review — human gate on the existing gateway lane.
 *
 * GET  /v1/bids/{key_prefix}/pdf-boq-proposals
 * POST /v1/bids/{key_prefix}/pdf-boq-proposals/decision
 *
 * Mounted into the bid-review card (candidate-BOQ area). Server is the
 * authority; this surface only lists rows and shapes Approve / Reject.
 */

import { resolveGatewayAuth } from "./gateway_settings.js";
import { bidContext } from "./state/stores.js";
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { fetchFailureText, fetchWithDeadline } from "./fetch_deadline.js";

const CARD = "pdf-boq-review";
const DECIDABLE = new Set(["matched", "needs_human", "raw", "approved", "rejected", ""]);

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.style) node.style.cssText = opts.style;
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

function _statusKind(status) {
  const s = String(status || "").trim().toLowerCase();
  if (s === "approved" || s === "matched") return "ok";
  if (s === "needs_human" || s === "raw") return "warn";
  if (s === "rejected") return "muted";
  return "muted";
}

export function activeBidPrefix(ctx = {}) {
  if (typeof ctx.getPrefix === "function") {
    const fromFn = String(ctx.getPrefix() || "").trim();
    if (fromFn) return fromFn;
  }
  const bid = bidContext.get?.() || {};
  return String(bid.keyPrefix || bid.key_prefix || bid.prefix || "").trim();
}

/** Shared gateway GET/POST (same shape as procurement / bid-review host). */
export async function defaultPdfBoqGatewayFetch(path, init = {}) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) throw new Error("Gateway not configured.");
  const url = auth.gatewayUrl.replace(/\/+$/, "") + path;
  return fetchWithDeadline(url, {
    mode: "cors",
    cache: "no-store",
    ...init,
    headers: {
      Authorization: auth.authorization,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers || {}),
    },
  });
}

export function pdfBoqProposalsPath(prefix) {
  return `/v1/bids/${String(prefix || "").replace(/^\/+|\/+$/g, "")}/pdf-boq-proposals`;
}

/**
 * One-line result after a decision POST.
 * @param {{ action?: string, proposal_id?: string, new_status?: string, promoted_boq_line_ids?: string[], summary?: object }} data
 */
export function formatPdfBoqDecision(data = {}) {
  const id = String(data.proposal_id || "").trim() || "—";
  const status = String(data.new_status || data.action || "").trim() || "—";
  const promoted = Array.isArray(data.promoted_boq_line_ids)
    ? data.promoted_boq_line_ids.filter(Boolean)
    : [];
  const summary = data.summary && typeof data.summary === "object" ? data.summary : {};
  const bits = [
    tr("PDF→BOQ {id} is now {status}.")
      .replace("{id}", id)
      .replace("{status}", status),
  ];
  if (promoted.length) {
    bits.push(tr("Promoted into BOQ: {ids}.").replace("{ids}", promoted.join(", ")));
  } else if (String(data.action || "").toLowerCase() === "approve") {
    bits.push(tr("Confirmed match — no new BOQ line."));
  }
  const need = summary.needs_human;
  const approved = summary.approved;
  if (need != null || approved != null) {
    bits.push(
      tr("Queue: {approved} approved · {needs} needs human.")
        .replace("{approved}", String(approved ?? "—"))
        .replace("{needs}", String(need ?? "—")),
    );
  }
  return bits.join(" ");
}

function _chip(status) {
  const s = String(status || "").trim().toLowerCase() || "—";
  const node = el("span", { cls: "luxon-pill", text: s });
  node.setAttribute("data-vacc", "");
  node.setAttribute("data-kind", _statusKind(s));
  node.setAttribute("data-status", s === "—" ? "" : s);
  return node;
}

function _message(statusEl, text, ...pathways) {
  statusEl.replaceChildren();
  if (text) statusEl.appendChild(document.createTextNode(text));
  for (const pathway of pathways) {
    if (!pathway) continue;
    statusEl.appendChild(document.createTextNode(" "));
    statusEl.appendChild(pathway);
  }
}

/**
 * @param {HTMLElement} host
 * @param {{
 *   gatewayFetch?: (path: string, init?: object) => Promise<Response>,
 *   getPrefix?: () => string,
 *   onDecided?: (result: object) => void,
 * }} [opts]
 */
export async function mountPdfBoqReview(host, opts = {}) {
  if (!host) return null;
  const prev = host.querySelector(`[data-pdf-boq-review="1"]`);
  if (prev) prev.remove();

  const gatewayFetch = opts.gatewayFetch || defaultPdfBoqGatewayFetch;
  const prefix = activeBidPrefix(opts);
  const card = el("div", { cls: "vcat-accreditation ea-pdf-boq-review" });
  card.setAttribute("data-pdf-boq-review", "1");
  card.setAttribute("data-card", CARD);
  card.appendChild(
    el("div", { cls: "vcat-acc-subhead", text: tr("PDF→BOQ proposals") }),
  );
  card.appendChild(
    el("p", {
      cls: "vcat-hint",
      text: tr("Approvers decide PDF schedule rows before they become BOQ lines."),
    }),
  );
  const statusEl = el("div", { cls: "vcat-hint" });
  const bodyEl = el("div");
  card.append(statusEl, bodyEl);
  host.appendChild(card);

  if (!prefix) {
    _message(
      statusEl,
      tr("Open a published bid first (Versions)."),
      pathwayButton(tr("Open Versions →"), { id: "versions" }),
    );
    return card;
  }

  const paintList = async (resultNote) => {
    statusEl.replaceChildren();
    if (resultNote) statusEl.appendChild(el("div", { cls: "vcat-hint", text: resultNote }));
    bodyEl.replaceChildren();
    let r;
    try {
      r = await gatewayFetch(pdfBoqProposalsPath(prefix));
    } catch (e) {
      const raw = String(e?.message || e);
      const msg = fetchFailureText("gateway", e);
      if (/Gateway not configured/i.test(raw)) {
        _message(
          statusEl,
          tr("Gateway not configured — open Chat settings to connect."),
          pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
        );
        return;
      }
      _message(
        statusEl,
        `${tr("Could not load PDF→BOQ proposals.")} ${msg}`.trim(),
        pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
        pathwayButton(tr("Open Versions →"), { id: "versions" }),
      );
      return;
    }
    if (r.status === 404) {
      _message(
        statusEl,
        tr("PDF→BOQ review is not enabled on this gateway."),
        pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
      );
      return;
    }
    if (r.status === 401 || r.status === 403) {
      _message(
        statusEl,
        tr("Viewer role required to list PDF→BOQ proposals."),
        pathwayButton(tr("Open Help →"), { id: "help" }),
        pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
      );
      return;
    }
    if (!r.ok) {
      const detail = await r.text().catch(() => "");
      _message(
        statusEl,
        `${tr("Could not load PDF→BOQ proposals.")} HTTP ${r.status}${detail ? `: ${detail.slice(0, 160)}` : ""}`,
        pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
        pathwayButton(tr("Open Versions →"), { id: "versions" }),
      );
      return;
    }
    const data = await r.json().catch(() => ({}));
    const proposals = Array.isArray(data?.proposals) ? data.proposals : [];
    const summary = data?.summary && typeof data.summary === "object" ? data.summary : {};
    if (!proposals.length) {
      _message(
        statusEl,
        tr("No PDF→BOQ proposals — publish with PDF table export on."),
        pathwayButton(tr("Open Versions →"), { id: "versions" }),
      );
      return;
    }
    const stale = data?.stale ? ` ${tr("These may predate the latest BOQ lines (rematch failed: {code}). Process again to refresh.").replace("{code}", String(data.stale))}` : "";
    const counts = el("p", {
      cls: "vcat-hint",
      text: tr("Queue: {approved} approved · {needs} needs human.")
        .replace("{approved}", String(summary.approved ?? 0))
        .replace("{needs}", String(summary.needs_human ?? 0)) + stale,
    });
    const table = el("table", { cls: "vcat-table" });
    table.appendChild(
      el("thead", {}, [
        el("tr", {}, [
          el("th", { text: tr("Proposal") }),
          el("th", { text: tr("Snippet") }),
          el("th", { text: tr("Suggested BOQ") }),
          el("th", { text: tr("Confidence") }),
          el("th", { text: tr("Status") }),
          el("th", { text: tr("Decide") }),
        ]),
      ]),
    );
    const tbody = el("tbody");
    for (const row of proposals.slice(0, 200)) {
      const id = String(row.proposal_id || "").trim();
      const snippet = String(row.cell_text_snippet || "").trim();
      const shown = snippet.length > 56 ? `${snippet.slice(0, 56)}…` : snippet || "—";
      const actions = el("td", { cls: "pdf-boq-review-actions" });
      const canDecide = DECIDABLE.has(String(row.review_status || "").trim().toLowerCase());
      if (id && canDecide) {
        for (const [action, label, variant] of [
          ["approve", tr("Approve"), "approve"],
          ["reject", tr("Reject"), "waive"],
        ]) {
          const btn = el("button", {
            cls: `step-dec-btn step-dec-btn-${variant}`,
            text: label,
            attrs: { type: "button", "data-pdf-boq-action": action, "data-proposal-id": id },
          });
          btn.addEventListener("click", () => {
            void (async () => {
              btn.disabled = true;
              _message(statusEl, action === "approve" ? tr("Approving…") : tr("Rejecting…"));
              try {
                const posted = await gatewayFetch(`${pdfBoqProposalsPath(prefix)}/decision`, {
                  method: "POST",
                  body: JSON.stringify({ proposal_id: id, action, notes: "" }),
                });
                if (posted.status === 404) {
                  _message(
                    statusEl,
                    tr("PDF→BOQ review is not enabled on this gateway."),
                    pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
                  );
                  return;
                }
                if (posted.status === 401 || posted.status === 403) {
                  _message(
                    statusEl,
                    tr("Approver role required to decide PDF→BOQ proposals."),
                    pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
                    pathwayButton(tr("Open Help →"), { id: "help" }),
                  );
                  return;
                }
                if (!posted.ok) {
                  const detail = await posted.text().catch(() => "");
                  _message(
                    statusEl,
                    `${tr("Could not decide this PDF→BOQ proposal.")} HTTP ${posted.status}${detail ? `: ${detail.slice(0, 160)}` : ""}`,
                    pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
                    pathwayButton(tr("Open Help →"), { id: "help" }),
                  );
                  return;
                }
                const result = await posted.json().catch(() => ({}));
                const note = formatPdfBoqDecision(result);
                try {
                  eventBus.publish?.(TOPICS.DECISION_ROW_ADDED, {
                    source: "pdf_boq_review",
                    kind: "pdf_boq_decision",
                    proposalId: id,
                    action,
                    keyPrefix: prefix,
                  });
                } catch {
                  /* pulse is best-effort */
                }
                if (typeof opts.onDecided === "function") opts.onDecided(result);
                await paintList(note);
              } catch (e) {
                _message(
                  statusEl,
                  `${tr("Could not decide this PDF→BOQ proposal.")} ${fetchFailureText("gateway", e)}`.trim(),
                  pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
                  pathwayButton(tr("Open Help →"), { id: "help" }),
                );
              } finally {
                btn.disabled = false;
              }
            })();
          });
          actions.appendChild(btn);
        }
      } else {
        actions.appendChild(el("span", { cls: "vcat-unlinked", text: "—" }));
      }
      tbody.appendChild(
        el("tr", { attrs: { "data-proposal-id": id } }, [
          el("td", { text: id || "—" }),
          el("td", { text: shown }),
          el("td", { text: String(row.suggested_boq_line_id || "—") }),
          el("td", { text: String(row.match_confidence || "—") }),
          el("td", {}, [_chip(row.review_status)]),
          actions,
        ]),
      );
    }
    table.appendChild(tbody);
    bodyEl.append(counts, table);
  };

  await paintList("");
  return card;
}

export default { mountPdfBoqReview, formatPdfBoqDecision, pdfBoqProposalsPath };
