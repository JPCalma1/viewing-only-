/**
 * Merit on the Decide screen (Phase 37 V7/V8): a requirement's record — value ·
 * unit · test standard · truth — and, when the row has spawned an RFQ, the merit
 * comparison from GET /v1/procurement/orders/{id}/merit. Weights are visible and
 * the note stays literal: a comparison, not a choice — a named person verifies
 * and decides (POST /merit/verify, POST /merit/decide).
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";

export const MERIT_REQUIREMENT_KINDS = new Set([
  "engineering_requirement",
  "procurement_requirement",
]);

const DEFAULT_WEIGHTS = JSON.stringify({ performance: 1 });

function text(value) {
  return String(value == null ? "" : value).trim();
}

// W12: machine states in words a person reads (and Filipino through tr()); unknown codes pass through as said.
function stateWord(state) {
  const words = {
    unread: tr("no offer attached"),
    claimed: tr("claimed, not verified"),
    verified: tr("verified by a person"),
    decided: tr("decided"),
  };
  const s = text(state);
  return words[s] || s;
}

function truthWord(state) {
  const words = { unread: tr("unread"), claimed: tr("claimed, not verified"), decided: tr("decided"), committed: tr("committed") };
  const s = text(state);
  return words[s] || s;
}

function weightLabel(key) {
  const labels = { performance: tr("performance"), price: tr("price"), lead_time: tr("lead time") };
  return labels[key] || key;
}

function el(tag, opts = {}, doc = document) {
  const node = doc.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.attrs) for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  return node;
}

/** The requirement record an entry carries; absent basis is said, never guessed. */
export function meritRequirementRecord(entry) {
  const p = (entry && entry.payload) || {};
  const record = {
    value: text(p.value),
    unit: text(p.unit),
    test_standard: text(p.test_standard),
    kind: text(p.kind),
    source: text(p.source),
    truth_state: text(p.truth_state),
  };
  record.basis_state = record.test_standard ? "basis stated" : "basis unread";
  return record;
}

export function meritRequirementLine(record) {
  const r = record && typeof record === "object" ? record : {};
  const parts = [
    r.value ? `${tr("value")} ${r.value}` : "",
    r.unit ? `${tr("unit")} ${r.unit}` : "",
    r.test_standard ? `${tr("test standard")} ${r.test_standard}` : tr("basis unread"),
    r.truth_state ? `${tr("truth")}: ${truthWord(r.truth_state)}` : "",
  ].filter(Boolean);
  return parts.join(" · ");
}

export function meritOrderId(entry) {
  const p = (entry && entry.payload) || {};
  return text(p.order_id || (p.draft_rfq && p.draft_rfq.order_id));
}

function paintRequirementRecord(host, record, doc) {
  const line = meritRequirementLine(record);
  if (!line) return null;
  const node = el("div", { cls: "vlink-why ds-merit-requirement", text: line }, doc);
  node.dataset.meritRequirement = "1";
  host.appendChild(node);
  return node;
}

function paintOptions(host, merit, opts, doc) {
  const weights = merit.weights && typeof merit.weights === "object" ? merit.weights : {};
  const weightText = Object.entries(weights)
    .map(([k, v]) => `${weightLabel(k)} (${tr("weight")} ${v})`)
    .join(" · ");
  const table = el("div", { cls: "ds-merit-comparison" }, doc);
  table.dataset.meritComparison = "1";
  table.appendChild(
    el("div", {
      cls: "vlink-why ds-merit-weights",
      text: `${tr("Weights")}: ${weightText || tr("unread")}`,
    }, doc),
  );
  const decision = merit.decision && typeof merit.decision === "object" ? merit.decision : null;
  if (decision && text(decision.option)) {
    const who = text(decision.by) || tr("an unnamed person");
    const why = text(decision.reason);
    const chosen = el("div", {
      cls: "vlink-why ds-merit-decision",
      text: `${tr("Chosen:")} ${text(decision.option)} ${tr("by")} ${who}${why ? ` — ${why}` : ""}`,
    }, doc);
    chosen.dataset.meritDecision = text(decision.option);
    table.appendChild(chosen);
  } else if (text(merit.decision_unread)) {
    table.appendChild(el("div", {
      cls: "vlink-why",
      text: tr("Whether a choice was recorded is unread right now — the ledger did not answer."),
    }, doc));
  }
  const options = Array.isArray(merit.options) ? merit.options : [];
  if (!options.length) {
    table.appendChild(
      el("div", {
        cls: "vlink-why",
        text: tr("No quotes on this RFQ yet — quotes attach by the RFQ tag."),
      }, doc),
    );
  }
  for (const option of options) {
    const row = el("div", { cls: "ds-merit-option" }, doc);
    row.dataset.meritOption = text(option.quote_id || option.option);
    const score = option.score == null ? tr("not scored") : String(option.score);
    const truth = text(option.truth_state);
    const claim = text(option.claim_state);
    const state = [claim && claim !== truth ? stateWord(claim) : "", stateWord(truth)].filter(Boolean).join(" · ");
    const declared = declaredLine(option.requirement);
    const isChosen = Boolean(decision && text(decision.option) && text(decision.option) === text(option.option));
    if (isChosen) row.dataset.meritChosen = "1";
    row.appendChild(
      el("div", {
        text: [
          text(option.option) || tr("unnamed option"),
          option.comparable ? tr("comparable") : tr("not comparable"),
          state,
          `${tr("score")}: ${score}`,
          isChosen ? tr("chosen") : "",
        ].filter(Boolean).join(" · "),
      }, doc),
    );
    if (declared) row.appendChild(el("div", { cls: "vlink-why", text: declared }, doc));
    if (typeof opts.paintOptionAction === "function") opts.paintOptionAction(row, option);
    table.appendChild(row);
  }
  table.appendChild(
    el("div", {
      cls: "vlink-why ds-merit-note",
      text: tr("A comparison, not a choice: a named person decides with a reason."),
    }, doc),
  );
  host.appendChild(table);
  return table;
}

/** W12: the vendor's declared value · unit · test standard, or that it declared none. */
function declaredLine(requirement) {
  const r = requirement && typeof requirement === "object" ? requirement : {};
  const parts = [
    text(r.value) ? `${tr("value")} ${text(r.value)}` : "",
    text(r.unit) ? `${tr("unit")} ${text(r.unit)}` : "",
    text(r.test_standard) ? `${tr("test standard")} ${text(r.test_standard)}` : "",
  ].filter(Boolean);
  return parts.length
    ? `${tr("Declared:")} ${parts.join(" · ")}`
    : tr("Declared: nothing — the quote names no value, unit or test standard.");
}

/** W12: a refusal body's `.detail`, else its text, else the HTTP status. */
function refusalDetail(body, status) {
  const raw = text(body);
  try {
    const parsed = JSON.parse(raw);
    const detail = parsed && typeof parsed === "object" ? parsed.detail : "";
    if (typeof detail === "string" && detail.trim()) return detail.trim();
    if (detail && typeof detail === "object") return text(detail.message || detail.reason || JSON.stringify(detail));
  } catch {
    // not JSON — the text itself is the message
  }
  return raw || `HTTP ${status}`;
}

function retryButton(doc, onRetry) {
  const b = doc.createElement("button");
  b.type = "button";
  b.className = "luxon-pathway-btn luxon-pathway-btn--quiet";
  b.textContent = tr("Retry");
  b.addEventListener("click", onRetry);
  return b;
}

function paintRefusal(host, message, status, doc, onRetry) {
  const fault = el("div", { cls: "ds-merit-fault" }, doc);
  fault.dataset.meritFault = "1";
  if (status === 404) {
    fault.appendChild(
      el("div", {
        text: tr("Merit comparison is off or the requirement is not on this bid. Open Purchase Orders or re-check the RFQ."),
      }, doc),
    );
    fault.appendChild(pathwayButton(tr("Open Purchase Orders →"), { id: "procurement" }, { document: doc }));
  } else if (status === 401 || status === 403) {
    fault.appendChild(
      el("div", {
        text: tr("Merit comparison needs an operator or approver seat — open Chat settings to sign in."),
      }, doc),
    );
    fault.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }, { document: doc }));
  } else {
    fault.appendChild(el("div", { text: `${tr("Merit comparison unread:")} ${message}` }, doc));
    if (typeof onRetry === "function") fault.appendChild(retryButton(doc, onRetry));
    fault.appendChild(pathwayButton(tr("Open Purchase Orders →"), { id: "procurement" }, { document: doc }));
  }
  host.appendChild(fault);
  return fault;
}

/** W9: an unread basis gets its door (lazy) — an operator states value · unit · test standard, then the face re-reads. */
function mountBasisDoor(host, entry, opts, doc) {
  const slot = el("div", { cls: "ds-merit-basis-host" }, doc);
  host.appendChild(slot);
  const canEdit = typeof opts.hasRole === "function" && Boolean(opts.hasRole("operator"));
  void import("./merit_requirement_basis.js").then(({ paintRequirementBasis }) => {
    paintRequirementBasis(slot, entry, {
      prefix: text(opts.prefix || entry.key_prefix),
      fetcher: typeof opts.fetcher === "function" ? opts.fetcher : null,
      canEdit,
      onDone: (updated) => { host.innerHTML = ""; void paintMeritRequirement(host, updated || entry, opts); },
    });
  });
}

/**
 * Paint the requirement record and — when the row names an RFQ — fetch the merit
 * comparison. Never throws: an unread comparison is said with its fix.
 *
 * @param {HTMLElement} host
 * @param {object} entry a Decision Space row (requirement kind)
 * @param {{ fetcher?: Function, prefix?: string, weights?: string, canDecide?: boolean, onAction?: Function }} opts
 */
export async function paintMeritRequirement(host, entry, opts = {}) {
  if (!host) return null;
  const doc = host.ownerDocument || document;
  const record = meritRequirementRecord(entry);
  paintRequirementRecord(host, record, doc);
  if (record.basis_state === "basis unread") mountBasisDoor(host, entry, opts, doc);
  const orderId = meritOrderId(entry);
  const fetcher = typeof opts.fetcher === "function" ? opts.fetcher : null;
  const prefix = text(opts.prefix || entry.key_prefix);
  if (!orderId || !fetcher || !prefix) return null;

  const loading = el("div", { cls: "vlink-why ds-merit-loading", text: tr("Reading merit comparison…") }, doc);
  host.appendChild(loading);
  const weights = text(opts.weights) || DEFAULT_WEIGHTS;
  const path =
    `/v1/procurement/orders/${encodeURIComponent(orderId)}/merit` +
    `?prefix=${encodeURIComponent(prefix)}` +
    `&requirement_entry_id=${encodeURIComponent(text(entry.entry_id))}` +
    `&weights=${encodeURIComponent(weights)}`;
  const repaint = () => { host.innerHTML = ""; void paintMeritRequirement(host, entry, opts); };
  try {
    const r = await fetcher(path);
    loading.remove();
    if (!r.ok) {
      const detail = await r.text().catch(() => "");
      return paintRefusal(host, refusalDetail(detail, r.status).slice(0, 160), r.status, doc, repaint);
    }
    const merit = await r.json();
    let actOpts = opts;
    if (typeof opts.paintOptionAction !== "function" && opts.canDecide) {
      // V8: an approver verifies and decides from the comparison (lazy; the server checks the role again).
      const { meritOptionActions } = await import("./merit_option_actions.js");
      actOpts = { ...opts, paintOptionAction: meritOptionActions({ fetcher, prefix, orderId, requirement: merit.requirement || record,
        decision: merit.decision || null, onDone: repaint }) };
    }
    return paintOptions(host, merit, actOpts, doc);
  } catch (error) {
    loading.remove();
    return paintRefusal(host, String((error && error.message) || error).slice(0, 160), 0, doc, repaint);
  }
}

export default { meritRequirementRecord, meritRequirementLine, meritOrderId, paintMeritRequirement };
