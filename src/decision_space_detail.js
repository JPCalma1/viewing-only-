/**
 * Expanded Decision Space row — payload, source file, Validate / Reject.
 * Split from decision_space_panel.js so the panel stays under the 900-line budget.
 * Field UAT a field user D6: paint the source file before the gate buttons.
 */
import { pathwayButton } from "./pathway_button.js";
import { doorHasWork, EMPTY_CONTENT_HONEST } from "./door_has_work.js";
import { explainDecisionAction, explainDecisionState, DECISION_BASIS_LINE } from "./decision_explain.js";
import { decisionEntryBasisLine } from "./decision_entry_basis.js";
import { decisionRowLine } from "./decision_row_face.js";
import { paintPdfBoqAssemblyCard } from "./pdf_boq_assembly_card.js";
import { paintVendorRequirementComparison } from "./vendor_requirement_comparison.js";
import { MERIT_REQUIREMENT_KINDS, paintMeritRequirement } from "./merit_requirement_face.js";
import { decisionActionsFor } from "./decision_actions.js";
import {
  decisionConsumeAsOfLine,
  decisionConsumeBasisLine,
  decisionConsumePartLine,
  decisionConsumeSourceLine,
  decisionConsumeLaterMillLine,
  decisionConsumeLine,
  decisionConsumeStaleLine,
} from "./decision_consume_line.js";
import {
  decisionCitedCellLine,
  decisionSourceLine,
  decisionSourceDocId,
  decisionSourceWorkbookName,
} from "./decision_source_line.js";
import { renderTrace, traceHasLineage } from "./runtime_trace_ui.js";
import { renderMethodologyReading } from "./methodology_reading_face.js";
import { paintStepDecLuxonPill } from "./step_dec_luxon_pill.js";
import { renderWhyResult } from "./why_result_evidence.js";
import { tr } from "./i18n.js";

export function shortDecisionId(id) {
  const s = String(id || "");
  return s.length > 16 ? `${s.slice(0, 13)}…` : s;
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

// Every control that posts a transition on one row: inline Validate/Reject, the
// prior-ruling apply, and the detail drawer's action buttons.
const ROW_ACTION_CONTROLS = "[data-ds-inline], [data-precedent-apply], .po-order-detail .step-dec-btn";

function _guardedClick(btn, run) {
  btn.addEventListener("click", async () => {
    if (btn.disabled) return;
    // One transition per row at a time: a rapid second click on another action
    // of the same row must not post a competing transition.
    const wrap = btn.closest("[data-decision-entry]") || btn.parentElement;
    const actions = wrap ? [...wrap.querySelectorAll(ROW_ACTION_CONTROLS)] : [btn];
    if (!actions.includes(btn)) actions.push(btn);
    for (const control of actions) control.disabled = true;
    try {
      await Promise.resolve(run());
    } finally {
      for (const control of actions) control.disabled = false;
    }
  });
}

/**
 * @param {HTMLElement} host
 * @param {object} entry
 * @param {{ hasRole?: Function, onAction?: Function, prefix?: string, fetchTrace?: Function }} opts
 */
export function openDecisionEntryIds(body) {
  const ids = new Set();
  body?.querySelectorAll("[data-decision-entry]").forEach((row) => {
    if (row.querySelector(".po-order-head")?.getAttribute("aria-expanded") === "true") {
      ids.add(row.getAttribute("data-decision-entry"));
    }
  });
  return ids;
}

export function restoreDecisionEntry(detail, head, entry, opts, openIds) {
  if (!openIds?.has(String(entry?.entry_id || ""))) return;
  detail.hidden = false;
  head.setAttribute("aria-expanded", "true");
  renderEntryDetail(detail, entry, opts);
}

export function renderEntryDetail(host, entry, opts) {
  host.innerHTML = "";
  const p = entry.payload || {};

  const meta = el("div", { cls: "ds-meta" });
  meta.appendChild(el("span", { cls: "vlink-why", text: `interpreter: ${entry.interpreter || "—"}` }));
  const gate = p.gate;
  if (gate && gate.tier) meta.appendChild(paintStepDecLuxonPill({ text: `gate: ${gate.tier}` }));
  if (p.signals && p.signals.reuse_ratio != null) {
    meta.appendChild(el("span", { cls: "vlink-why", text: `reuse: ${p.signals.reuse_ratio}` }));
  }
  host.appendChild(meta);
  const evidenceView = renderWhyResult(host, entry, {
    ...opts, context: { key_prefix: opts.prefix || entry.key_prefix, run_id: entry.compute_run_id },
  });

  const sourceLine = decisionSourceLine(entry);
  if (sourceLine) {
    const source = el("div", { cls: "vlink-why ds-source-line", text: sourceLine, title: sourceLine });
    source.dataset.dsSource = "1";
    host.appendChild(source);
  }
  const citedLine = decisionCitedCellLine(entry);
  if (citedLine && (!sourceLine || !sourceLine.includes(citedLine.slice("From: ".length)))) {
    const cited = el("div", { cls: "vlink-why ds-source-line", text: citedLine, title: citedLine });
    cited.dataset.dsSource = "1";
    cited.dataset.dsCitedCell = "1";
    host.appendChild(cited);
    const choice = el("div", { cls: "ds-cited-choice" });
    for (const label of ["Accept", "Refuse"]) {
      const btn = el("button", {
        text: label,
        attrs: { type: "button", "aria-pressed": "false" },
      });
      btn.dataset.dsChoice = label.toLowerCase();
      choice.appendChild(btn);
    }
    host.appendChild(choice);
  }
  const consumeLine = decisionConsumeLine(entry);
  if (consumeLine) {
    const consume = el("div", {
      cls: "vlink-why ds-consume-line",
      text: consumeLine,
      title: consumeLine,
    });
    consume.dataset.dsConsume = "1";
    host.appendChild(consume);
  }
  const consumeStale = decisionConsumeStaleLine(entry);
  if (consumeStale) {
    const stale = el("div", {
      cls: "vlink-why ds-consume-stale-line",
      text: consumeStale,
      title: consumeStale,
    });
    stale.dataset.dsConsumeStale = "1";
    host.appendChild(stale);
  }
  const consumeLaterMill = decisionConsumeLaterMillLine(entry);
  if (consumeLaterMill) {
    const laterMill = el("div", {
      cls: "vlink-why ds-consume-later-mill-line",
      text: consumeLaterMill,
      title: consumeLaterMill,
    });
    laterMill.dataset.dsConsumeLaterMill = "1";
    host.appendChild(laterMill);
  }
  const consumeBasis = decisionConsumeBasisLine(entry);
  if (consumeBasis) {
    const basis = el("div", {
      cls: "vlink-why ds-consume-basis-line",
      text: consumeBasis,
      title: consumeBasis,
    });
    basis.dataset.dsConsumeBasis = "1";
    host.appendChild(basis);
  }
  const consumeAsOf = decisionConsumeAsOfLine(entry);
  if (consumeAsOf) {
    const clock = el("div", {
      cls: "vlink-why ds-consume-as-of-line",
      text: consumeAsOf,
      title: consumeAsOf,
    });
    clock.dataset.dsConsumeAsOf = "1";
    host.appendChild(clock);
  }
  const consumeSource = decisionConsumeSourceLine(entry);
  if (consumeSource) {
    const sourceMoved = el("div", {
      cls: "vlink-why ds-consume-source-line",
      text: consumeSource,
      title: consumeSource,
    });
    sourceMoved.dataset.dsConsumeSource = "1";
    host.appendChild(sourceMoved);
  }
  const consumePart = decisionConsumePartLine(entry);
  if (consumePart) {
    const partMoved = el("div", {
      cls: "vlink-why ds-consume-part-line",
      text: consumePart,
      title: consumePart,
    });
    partMoved.dataset.dsConsumePart = "1";
    host.appendChild(partMoved);
  }
  const docId = decisionSourceDocId(entry);
  if (docId) {
    if (doorHasWork("docs")) {
      host.appendChild(
        pathwayButton("Open drawing in Document Control →", { id: "docs", docId }),
      );
    } else {
      const missing = el("div", { cls: "vlink-why", text: tr(EMPTY_CONTENT_HONEST) });
      missing.dataset.doorHonest = "docs";
      host.appendChild(missing);
      host.appendChild(pathwayButton(tr("Pull or add drawings →"), { id: "bid_upload" }));
    }
  }
  const workbookName = decisionSourceWorkbookName(entry);
  if (workbookName) {
    host.appendChild(
      pathwayButton("Open workbook in Files →", { id: "files", filename: workbookName }),
    );
  }

  if (p.method_generation?.method) {
    const show = el("button", { text: "View generated method and section", attrs: { type: "button" } });
    const packageHost = document.createElement("div");
    host.append(show, packageHost);
    _guardedClick(show, async () => {
      const { renderMethodPackage } = await import("./method_generation_face.js");
      packageHost.replaceChildren();
      renderMethodPackage(packageHost, { ...p.method_generation, entry_id: entry.entry_id, decision_state: entry.state,
        context: p.basis_case?.context, basis_case: p.basis_case }, opts);
    });
  }

  const facts = el("div", { cls: "ds-facts" });
  if (entry.entry_kind === "procurement_requirement") {
    if (p.make_or_buy) facts.appendChild(el("div", { text: `make/buy: ${p.make_or_buy}` }));
    if (p.recommended_vendor_id) {
      facts.appendChild(el("div", { text: `vendor: ${p.recommended_vendor_id}` }));
      facts.appendChild(
        pathwayButton("Open in Vendors →", {
          id: "vendor_catalog",
          vendorId: String(p.recommended_vendor_id),
        }),
      );
    }
    if (p.order_id) {
      facts.appendChild(el("div", { text: `order: ${p.order_id}` }));
      facts.appendChild(pathwayButton("Open Purchase Orders →", { id: "procurement" }));
    }
  } else if (entry.entry_kind === "manufacturing_strategy") {
    facts.appendChild(el("div", { text: `instances: ${p.instance_count ?? "—"} · sections: ${p.section_count ?? "—"}` }));
  } else if (entry.entry_kind === "assembly_candidate") {
    facts.appendChild(el("div", { text: `members: ${(p.member_types || []).join(", ")}` }));
  } else if (entry.entry_kind === "optimization_proposal") {
    const d = p.delta || {};
    facts.appendChild(el("div", { text: `reuse Δ: ${d.reuse_ratio ?? "—"} (baseline ${p.baseline_signals?.reuse_ratio ?? "—"} → ${p.proposed_signals?.reuse_ratio ?? "—"})` }));
    if (Array.isArray(p.merged_types) && p.merged_types.length) {
      facts.appendChild(el("div", { cls: "vlink-why", text: `standardize: ${p.merged_types.join(", ")} → ${p.target_type || "?"}` }));
    }
  }
  if (p.rationale || p.proposal_rationale) {
    facts.appendChild(el("div", { cls: "vlink-why", text: String(p.rationale || p.proposal_rationale) }));
  }
  if (facts.childNodes.length) host.appendChild(facts);

  if (MERIT_REQUIREMENT_KINDS.has(String(entry.entry_kind || ""))) {
    const meritHost = el("div", { cls: "ds-merit-host" });
    host.appendChild(meritHost);
    void paintMeritRequirement(meritHost, entry, opts);
  }

  if (Array.isArray(entry.blocking_warnings) && entry.blocking_warnings.length) {
    host.appendChild(
      el("div", { cls: "po-warn" }, [
        el("strong", { text: "Soft-gate warnings: " }),
        document.createTextNode(entry.blocking_warnings.join("; ")),
      ]),
    );
  }
  if (entry.override_notes) {
    host.appendChild(el("div", { cls: "po-note", text: `Override note: ${entry.override_notes}` }));
  }

  const actions = el("div", { cls: "step-dec-actions po-actions" });
  let hasValidate = false;
  for (const a of decisionActionsFor(entry, opts.hasRole)) {
    const explain = explainDecisionAction(a.id);
    const btn = el("button", {
      cls: `step-dec-btn step-dec-btn-${a.cls}`,
      text: a.label,
      attrs: explain ? { type: "button", title: explain } : { type: "button" },
    });
    _guardedClick(btn, () => opts.onAction(entry, a));
    actions.appendChild(btn);
    if (a.id === "validate") hasValidate = true;
  }
  if (actions.childNodes.length) host.insertBefore(actions, evidenceView.root);
  const entryBasis = decisionEntryBasisLine(entry);
  if (hasValidate || entryBasis) {
    host.appendChild(el("div", { cls: "vlink-why ds-basis", text: entryBasis || DECISION_BASIS_LINE }));
  }
  const rowRichness = decisionRowLine(entry);
  if (rowRichness) host.appendChild(el("div", { cls: "vlink-why ds-row-richness", text: rowRichness }));
  paintPdfBoqAssemblyCard(host, entry);
  paintVendorRequirementComparison(host, entry.payload || entry);
  const stateLine = explainDecisionState(entry.state);
  if (stateLine) {
    host.appendChild(el("div", { cls: "vlink-why ds-basis", text: stateLine }));
  }

  if (typeof opts.fetchTrace === "function") {
    const traceHost = el("div", { cls: "ds-trace-host" });
    host.appendChild(traceHost);
    const current = () => (!opts.isCurrent || opts.isCurrent()) && host.contains(traceHost);
    const readTrace = async () => {
      if (!current()) return;
      traceHost.replaceChildren();
      try {
        const trace = await opts.fetchTrace(entry.entry_id, opts.prefix);
        if (!current()) return;
        if (!trace || (trace.entry?.entry_id && trace.entry.entry_id !== entry.entry_id) ||
          (trace.entry?.compute_run_id && entry.compute_run_id && trace.entry.compute_run_id !== entry.compute_run_id)) {
          throw new Error(tr("Decision trace does not match this saved row."));
        }
        renderMethodologyReading(traceHost, trace, { ...opts, evidenceView, context: { key_prefix: opts.prefix || entry.key_prefix, run_id: entry.compute_run_id } });
        if (traceHasLineage(trace)) traceHost.appendChild(renderTrace(trace, { onOpen: (entryId) => {
          if (current()) pathwayButton("Open linked decision", { id: "decision_space", prefix: opts.prefix || entry.key_prefix,
            run: entry.compute_run_id, entry_id: entryId }).click();
        } }));
        if (trace.coverage?.complete === false) {
          traceHost.appendChild(el("p", { text: tr("Some decision links were not read. Refresh the trace to inspect missing or bounded lineage.") }));
          const retry = el("button", { text: tr("Refresh decision trace"), attrs: { type: "button" } });
          _guardedClick(retry, readTrace); traceHost.appendChild(retry);
        }
      } catch (error) {
        if (!current()) return;
        traceHost.replaceChildren();
        traceHost.appendChild(el("p", { text: `${tr("Decision evidence could not be read. Retry the trace or open Versions to check the snapshot.")} ${String(error?.message || error)}` }));
        const retry = el("button", { text: tr("Retry decision trace"), attrs: { type: "button" } });
        _guardedClick(retry, readTrace); traceHost.append(retry,
          pathwayButton("Open Versions", { id: "versions", prefix: opts.prefix || entry.key_prefix, run: entry.compute_run_id }));
      }
    };
    void readTrace();
  }
}

export default { renderEntryDetail };
