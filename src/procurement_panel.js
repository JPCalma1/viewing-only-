/**
 * Purchase Orders panel (Issue group) — committed RFQ → PO ledger.
 * Confirm is durable on the gateway (`procurement_confirm_commit`); this
 * panel sends a stable Idempotency-Key and recovers with Check status.
 */

import { onSettingsChange } from "./gateway_settings.js";
import { procurementGatewayFetch as _gatewayFetch, procurementThrowHttp as _throwHttp } from "./procurement_panel_fetch.js";
import { isBidMoved } from "./bid_scoped_fetch.js";
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { pathwayButton } from "./pathway_button.js";
import { doThisPathwayLabel } from "./runtime_plain_labels.js";
import { resolveBidApiPrefix } from "./bid_api_prefix.js";
import { refreshCatchJoinOn } from "./tuesday_rail_catch_join.js";
import { attachClimbStrip } from "./climb_strip.js";
import { attachInterpreterFace } from "./procurement_interpreter_face.js";
import { tr } from "./i18n.js";
import { _money, renderOdooSection } from "./procurement_erp_section.js";
import {
  checkConfirmStatus,
  confirmPurchaseOrder,
  loadConfirmOperation,
  paintUncertainConfirm,
  recoverConfirmHint,
} from "./procurement_confirm_client.js";
import { dfmaState } from "./state/stores.js";
import { isSosPatternGreen, AS_BUILT_PROCUREMENT_FACE } from "./sos_doctrine.js";
import { appendUpstreamSafePathway } from "./sos_upstream_ux.js";
import { explainAction } from "./action_explain.js";
import { paintStepDecLuxonPill } from "./step_dec_luxon_pill.js";
import { paintVacant } from "./ui/vacant.js";
import { paintFault } from "./ui/fault.js";
import { paintError, paintRefused } from "./screen/index.js";
import { normalizeProcurementOrdersPayload } from "./gateway_viewer_payload.js";
import { paintProcurementOrderReview } from "./procurement_order_review.js";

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

/** GET orders for a bid → { orders, disabled }. ``disabled`` true on 404 (flag off). */
export async function _listOrders(prefix) {
  const r = await _gatewayFetch(`/v1/procurement/orders?prefix=${encodeURIComponent(prefix)}`);
  if (r.status === 404) return { orders: [], disabled: true };
  if (!r.ok) await _throwHttp(r);
  const body = await r.json();
  return { orders: normalizeProcurementOrdersPayload(body).orders, disabled: false };
}

export async function _createOrder(prefix, vendorId, lines) {
  const r = await _gatewayFetch("/v1/procurement/orders", {
    method: "POST",
    body: JSON.stringify({ key_prefix: prefix, vendor_id: vendorId || "", lines: lines || [] }),
  });
  if (!r.ok) await _throwHttp(r);
  return r.json();
}

async function _submitOrder(orderId, prefix) {
  const r = await _gatewayFetch(
    `/v1/procurement/orders/${encodeURIComponent(orderId)}/submit?prefix=${encodeURIComponent(prefix)}`,
    { method: "POST" },
  );
  if (!r.ok) await _throwHttp(r);
  return r.json();
}

async function _cancelOrder(orderId, prefix, reason) {
  const r = await _gatewayFetch(
    `/v1/procurement/orders/${encodeURIComponent(orderId)}/cancel?prefix=${encodeURIComponent(prefix)}`,
    { method: "POST", body: JSON.stringify({ reason: reason || "" }) },
  );
  if (!r.ok) await _throwHttp(r);
  return r.json();
}

function _statusPill(status) {
  const s = String(status || "").trim().toLowerCase();
  if (s === "confirmed") return { cls: "step-dec-pill step-dec-pill-decided", text: "confirmed" };
  if (s === "submitted") return { cls: "step-dec-pill step-dec-pill-proposed", text: "submitted" };
  if (s === "rfq_draft") return { cls: "step-dec-pill", text: "draft" };
  if (s === "cancelled") return { cls: "step-dec-pill", text: "cancelled" };
  return { cls: "step-dec-pill", text: s || "—" };
}

function _shortId(id) {
  const s = String(id || "");
  return s.length > 16 ? `${s.slice(0, 13)}…` : s;
}

/**
 * Attach a click handler that disables the button while its (async) action is
 * in flight, so a double-click can't fire duplicate procurement POSTs (submit /
 * confirm / cancel / create are all approver- or operator-scoped mutations).
 * Re-enables on settle; a successful action usually re-renders the row anyway.
 * @param {HTMLButtonElement} btn
 * @param {() => unknown} run
 */
function _guardedClick(btn, run) {
  btn.addEventListener("click", async () => {
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      await Promise.resolve(run());
    } finally {
      btn.disabled = false;
    }
  });
}

function _refLabel(line) {
  if (line.description) return line.description;
  const kind = String(line.ref_kind || "");
  if (kind === "freetext") return "(freetext)";
  if (kind === "vendor_only") return "(vendor item)";
  return `${kind}: ${line.ref_id || ""}`;
}

/** Renders the line detail + lifecycle actions for one expanded order. */
export function renderOrderDetail(host, order, opts) {
  host.innerHTML = "";
  const lines = Array.isArray(order.lines) ? order.lines : [];

  // S12 c6 — the vendor on an order deep-links to its master-data record
  // (was: vendor_id rendered as inert text — a dead-end).
  if (order.vendor_id) {
    const vrow = el("div", { cls: "po-vendor-row" });
    vrow.appendChild(el("span", { cls: "vlink-why", text: `Vendor: ${order.vendor_id}` }));
    const openVendor = el("button", {
      cls: "step-dec-btn",
      text: "Open Vendors →",
      attrs: { type: "button", title: "Open the vendor catalog (master data + price options)" },
    });
    openVendor.addEventListener("click", () => {
      try {
        // U3-a: vendorId rides along so the catalog lands on (and expands)
        // this order's vendor row instead of dropping the operator at the top.
        window.eventBus?.publish?.("request:open_panel", {
          id: "vendor_catalog",
          vendorId: String(order.vendor_id || ""),
        });
      } catch {
        /* deep-link is best-effort */
      }
    });
    vrow.appendChild(openVendor);
    host.appendChild(vrow);
  }
  paintProcurementOrderReview(host, order, opts);

  if (lines.length) {
    const table = el("table", { cls: "step-dec-table po-lines" });
    const thead = el("thead");
    const thr = el("tr");
    for (const label of ["Item", "Qty", "UOM", "Unit", "Total", "Maturity"]) thr.appendChild(el("th", { text: label }));
    thead.appendChild(thr);
    table.appendChild(thead);
    const tbody = el("tbody");
    for (const ln of lines) {
      const tr = el("tr");
      const itemTd = el("td", {}, [el("div", { text: _refLabel(ln) })]);
      if ((ln.ref_kind === "part_type" || ln.ref_kind === "boq_line") && ln.ref_id) {
        itemTd.appendChild(el("div", { cls: "vlink-why", text: `${ln.ref_kind}: ${ln.ref_id}` }));
        // U3-a — PO line → vendor catalog seam: jump to this order's vendor
        // row; part_type lines additionally surface the cross-vendor declared
        // prices for the part, so "is this line priced right?" is one click.
        if (order.vendor_id) {
          const lineVendor = el("button", {
            cls: "step-dec-btn po-line-vendor",
            text: "Vendor options →",
            attrs: {
              type: "button",
              title: "Open the vendor catalog on this order's vendor — declared prices for this line",
            },
          });
          lineVendor.addEventListener("click", () => {
            try {
              window.eventBus?.publish?.("request:open_panel", {
                id: "vendor_catalog",
                vendorId: String(order.vendor_id),
                partTypeId: ln.ref_kind === "part_type" ? String(ln.ref_id) : "",
              });
            } catch {
              /* deep-link is best-effort */
            }
          });
          itemTd.appendChild(lineVendor);
        }
      }
      tr.appendChild(itemTd);
      tr.appendChild(el("td", { text: String(ln.qty ?? "") }));
      tr.appendChild(el("td", { text: ln.uom || "—" }));
      tr.appendChild(el("td", { text: _money(ln.unit_price_php, order.currency) }));
      tr.appendChild(el("td", { text: _money(ln.line_total_php, order.currency) }));
      const mat = String(ln.maturity_at_draft || "");
      tr.appendChild(el("td", {}, [mat ? paintStepDecLuxonPill({ text: mat }) : document.createTextNode("—")]));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    host.appendChild(table);
  } else {
    const vacant = paintVacant({
      does: "No lines on this order.",
      basis: "honest vacant",
      pathway: pathwayButton(doThisPathwayLabel("decision_space"), { id: "decision_space" }),
      document,
    });
    if (vacant) host.appendChild(vacant);
  }

  if (Array.isArray(order.gates_unread) && order.gates_unread.length) {
    const unread = order.gates_unread
      .filter((row) => row && typeof row.part === "string" && row.part)
      .map((row) => `${tr(row.part)} (${String(row.code || "unread")})`);
    if (unread.length) {
      host.appendChild(
        el("div", { cls: "po-warn", attrs: { "data-gates-unread": "1" } }, [
          document.createTextNode(
            tr("Gate unread: {gates}. The order is confirmed.").replace("{gates}", unread.join(", ")),
          ),
        ]),
      );
    }
  }
  if (Array.isArray(order.maturity_warnings) && order.maturity_warnings.length) {
    host.appendChild(
      el("div", { cls: "po-warn" }, [
        el("strong", { text: "Confirmed over soft-gate warnings: " }),
        document.createTextNode(order.maturity_warnings.join("; ")),
      ]),
    );
  }
  if (order.override_notes) {
    host.appendChild(el("div", { cls: "po-note", text: `Override note: ${order.override_notes}` }));
  }
  if (order.gate_snapshot) {
    host.appendChild(el("div", { cls: "vlink-why", text: `Release gate at confirm: ${order.gate_snapshot}` }));
  }

  const actions = el("div", { cls: "step-dec-actions po-actions" });
  const status = String(order.status || "");
  if (status === "rfq_draft" && opts.canOperate) {
    const submit = el("button", {
      cls: "step-dec-btn step-dec-btn-confirm",
      text: "Submit",
      attrs: { type: "button", title: explainAction("po_submit") },
    });
    _guardedClick(submit, () => opts.onSubmit(order));
    actions.appendChild(submit);
  }
  if (status === "submitted" && opts.canApprove) {
    const rec = loadConfirmOperation(opts.prefix, order.order_id);
    const busy = rec && (rec.status === "in_progress" || rec.status === "uncertain");
    const confirm = el("button", {
      cls: "step-dec-btn step-dec-btn-confirm",
      text: busy ? tr("Confirming…") : "Confirm",
      attrs: { type: "button", title: explainAction("po_confirm") },
    });
    if (busy) confirm.disabled = true;
    else _guardedClick(confirm, () => opts.onConfirm(order));
    actions.appendChild(confirm);
  }
  if (status !== "cancelled" && status !== "confirmed" && opts.canAdmin) {
    const cancel = el("button", {
      cls: "step-dec-btn step-dec-btn-waive",
      text: "Cancel",
      attrs: { type: "button", title: explainAction("po_cancel") },
    });
    _guardedClick(cancel, () => opts.onCancel(order));
    actions.appendChild(cancel);
  }
  if (actions.childNodes.length) host.appendChild(actions);
  // A confirmed PO is the hand-off point to fabrication: carry the path to
  // Deliverables so the order → deliverable chain is one click, not a manual
  // hop across the Issue group. (Pairs with Deliverables' "Purchase Orders →".)
  if (status === "confirmed") {
    host.appendChild(pathwayButton("Open Deliverables →", { id: "withdraw" }));
    host.appendChild(renderOdooSection(order, opts));
  }
  // U4-a — the order is waiting on a role this user doesn't have; say which
  // one instead of rendering an actionable-looking row with no actions.
  if (!actions.childNodes.length) {
    if (status === "rfq_draft" && !opts.canOperate) {
      host.appendChild(
        el("div", {
          cls: "step-dec-rbac-hint",
          text: "Read-only view — the operator role submits this draft to the vendor.",
        }),
      );
      host.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
    } else if (status === "submitted" && !opts.canApprove) {
      host.appendChild(
        el("div", {
          cls: "step-dec-rbac-hint",
          text: "Read-only view — the approver role confirms this order.",
        }),
      );
      host.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
    }
  }
}

/** Collapsible create-draft form with a small multi-line builder (operator+). */
function buildCreateForm(onCreate) {
  const pending = [];
  const wrap = el("details", { cls: "po-form" });
  wrap.appendChild(el("summary", { text: "+ New RFQ draft" }));

  const vendorIn = el("input", { cls: "po-input", attrs: { type: "text", placeholder: "vendor_id (optional — soliciting)" } });
  wrap.appendChild(vendorIn);

  const kindSel = el("select", { cls: "po-input" });
  for (const k of ["freetext", "part_type", "boq_line", "vendor_only"]) kindSel.appendChild(el("option", { text: k, attrs: { value: k } }));
  const refIn = el("input", { cls: "po-input", attrs: { type: "text", placeholder: "ref_id (part_type_id / boq_line_id)" } });
  const descIn = el("input", { cls: "po-input", attrs: { type: "text", placeholder: "description" } });
  const qtyIn = el("input", { cls: "po-input po-input-sm", attrs: { type: "number", placeholder: "qty", step: "any" } });
  const uomIn = el("input", { cls: "po-input po-input-sm", attrs: { type: "text", placeholder: "uom" } });
  const priceIn = el("input", { cls: "po-input po-input-sm", attrs: { type: "number", placeholder: "unit price", step: "any" } });

  const refRow = el("div", { cls: "po-form-row" }, [kindSel, refIn]);
  const syncRef = () => {
    refIn.style.display = kindSel.value === "part_type" || kindSel.value === "boq_line" ? "" : "none";
  };
  kindSel.addEventListener("change", syncRef);
  syncRef();
  wrap.appendChild(refRow);
  wrap.appendChild(descIn);
  wrap.appendChild(el("div", { cls: "po-form-row" }, [qtyIn, uomIn, priceIn]));

  const pendingHost = el("div", { cls: "po-pending" });
  const renderPending = () => {
    pendingHost.innerHTML = "";
    if (!pending.length) return;
    pendingHost.appendChild(el("div", { cls: "vcat-form-hint", text: `${pending.length} line(s) staged:` }));
    pending.forEach((ln, i) => {
      const row = el("div", { cls: "po-pending-row" }, [
        document.createTextNode(`${_refLabel(ln)} · ${ln.qty ?? 0}${ln.uom ? ` ${ln.uom}` : ""} × ${ln.unit_price_php ?? 0}`),
      ]);
      const rm = el("button", { cls: "vcat-unlink-btn", text: "×", attrs: { type: "button", title: "Remove line" } });
      rm.addEventListener("click", () => {
        pending.splice(i, 1);
        renderPending();
      });
      row.appendChild(rm);
      pendingHost.appendChild(row);
    });
  };

  const addBtn = el("button", { cls: "step-dec-btn", text: "+ Add line", attrs: { type: "button" } });
  addBtn.addEventListener("click", () => {
    const kind = kindSel.value;
    const line = {
      ref_kind: kind,
      ref_id: kind === "part_type" || kind === "boq_line" ? refIn.value.trim() : "",
      description: descIn.value.trim(),
      uom: uomIn.value.trim(),
      qty: qtyIn.value === "" ? 0 : Number(qtyIn.value),
      unit_price_php: priceIn.value === "" ? null : Number(priceIn.value),
    };
    if (!line.description && !line.ref_id) return;
    pending.push(line);
    refIn.value = "";
    descIn.value = "";
    qtyIn.value = "";
    uomIn.value = "";
    priceIn.value = "";
    renderPending();
  });
  const createBtn = el("button", { cls: "step-dec-btn step-dec-btn-approve", text: "Create draft", attrs: { type: "button" } });
  createBtn.addEventListener("click", async () => {
    if (!pending.length || createBtn.disabled) return;
    // In-flight guard: creating a draft PO is a mutation — a double-click must
    // not create two drafts.
    createBtn.disabled = true;
    try {
      await Promise.resolve(
        onCreate(vendorIn.value.trim(), pending.slice(), () => {
          pending.length = 0;
          vendorIn.value = "";
          renderPending();
          wrap.open = false;
        }),
      );
    } finally {
      createBtn.disabled = false;
    }
  });
  wrap.appendChild(el("div", { cls: "po-form-row" }, [addBtn, createBtn]));
  wrap.appendChild(pendingHost);

  // Prefill hook: a "Create RFQ" deep-link from a Component/part stages a line
  // here and opens the form, so the part → order seam is one click (the
  // operator still reviews + clicks Create draft — we never auto-submit).
  wrap.prefill = (data = {}) => {
    if (!data || typeof data !== "object") return;
    if (data.vendor_id) vendorIn.value = String(data.vendor_id);
    const ln = data.line || data;
    if (ln && (ln.ref_id || ln.description)) {
      const kind = ln.ref_kind || (ln.ref_id ? "boq_line" : "freetext");
      pending.push({
        ref_kind: kind,
        ref_id: ln.ref_id ? String(ln.ref_id) : "",
        description: ln.description ? String(ln.description) : "",
        uom: ln.uom ? String(ln.uom) : "",
        qty: ln.qty == null || ln.qty === "" ? 0 : Number(ln.qty),
        unit_price_php:
          ln.unit_price_php == null || ln.unit_price_php === "" ? null : Number(ln.unit_price_php),
      });
      kindSel.value = ["freetext", "part_type", "boq_line", "vendor_only"].includes(kind)
        ? kind
        : "freetext";
      syncRef();
      renderPending();
    }
    wrap.open = true;
    try {
      scrollIntoViewRespectingMotion(wrap, { block: "nearest" });
    } catch {
      /* scroll is best-effort */
    }
  };
  return wrap;
}

/**
 * Mount the Purchase Orders panel.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl
 * @param {HTMLButtonElement} [opts.toggleBtn]
 * @param {() => string} opts.getActivePrefix
 * @param {(role: string) => boolean} [opts.hasRole]
 * @returns {{ open(): void, refresh(): Promise<void> }}
 */
export function mountProcurementPanel(opts) {
  const { panelEl, toggleBtn, getActivePrefix, hasRole } = opts;
  if (!panelEl) return { open() {}, refresh: async () => {} };
  panelEl.innerHTML = "";

  const header = el("div", { cls: "step-dec-header" });
  header.appendChild(el("h4", { text: "Purchase Orders" }));
  panelEl.appendChild(header);
  panelEl.appendChild(
    el("div", {
      cls: "step-dec-subtitle",
      text:
        "Committed RFQ → PO ledger for this bid (survives re-publish). Draft and submit as operator, " +
        "confirm as approver. Confirming a stale/boq-only line warns and asks for a note — it never blocks.",
    }),
  );
  panelEl.appendChild(
    el("p", { cls: "po-asbuilt-tip", text: tr(AS_BUILT_PROCUREMENT_FACE) }),
  );
  // Harness map S5: climb presence (seeds land here as machine proposals).
  const climbStrip = attachClimbStrip({ host: panelEl, getPrefix: () => resolveBidApiPrefix(getActivePrefix) });
  const interpreterFace = attachInterpreterFace({
    host: panelEl,
    getPrefix: () => resolveBidApiPrefix(getActivePrefix),
  });

  const status = el("div", { cls: "step-dec-status" });
  panelEl.appendChild(status);
  const body = el("div", { cls: "step-dec-body" });
  panelEl.appendChild(body);

  function _setStatus(text, kind = "info") {
    status.textContent = text || "";
    status.dataset.kind = kind;
    // No dead ends: a refused mutation names its fix in the sentence and
    // carries the door to act on it (vendor + quote live in the catalog).
    if (kind === "error") {
      const doc = status.ownerDocument || document;
      status.appendChild(doc.createTextNode(" "));
      status.appendChild(
        pathwayButton(doThisPathwayLabel("vendor_catalog"), { id: "vendor_catalog" }, { document: doc }),
      );
    }
  }

  async function refreshCatch() {
    return refreshCatchJoinOn(
      status.parentElement || panelEl,
      resolveBidApiPrefix(getActivePrefix),
      { id: "luxon-procurement-catch-join", role: "procurement-catch-join" },
    );
  }

  const role = (r) => (typeof hasRole === "function" ? Boolean(hasRole(r)) : true);

  function renderEmpty(message, pathways = [], kind = "vacant", basis) {
    body.innerHTML = "";
    const doc = body.ownerDocument || document;
    const paint = kind === "fault" ? paintFault : paintVacant;
    const node = paint({
      does: message,
      basis: basis || (kind === "fault" ? "unread" : "honest vacant"),
      pathway: pathways.map(([label, payload]) =>
        pathwayButton(label, payload, { document: doc }),
      ),
      document: doc,
    });
    if (node) body.appendChild(node);
  }

  // S12 c3 — join the decision pulse: purchase-order lifecycle moves publish
  // the same `decision:row_added` contract EA/STEP use, so the strip, register
  // and timeline refresh instantly instead of waiting out their polls.
  function _publishDecisionPulse(kind, orderId, prefix) {
    try {
      window.eventBus?.publish?.("decision:row_added", {
        source: "procurement_panel",
        kind,
        order_id: orderId || null,
        key_prefix: prefix || null,
        at: Date.now(),
      });
    } catch {
      /* pulse is best-effort */
    }
  }

  async function finishConfirmCheck(order, prefix) {
    const got = await checkConfirmStatus(order.order_id, prefix);
    if (got.ok && got.order?.status === "confirmed") {
      _setStatus(`${tr("Order confirmed. Next: Deliverables.")} ${_shortId(order.order_id)}`, "ok");
      _publishDecisionPulse("po_confirmed", order.order_id, prefix);
      await refresh();
      return;
    }
    if (got.denied) {
      _setStatus(`Confirm status: HTTP ${got.status}`, "error");
      return;
    }
    if (got.ok && got.operation?.status === "in_progress") {
      _setStatus(tr("Confirm still in progress on this PO."), "info");
      return;
    }
    _setStatus(tr("Confirm failed before the order was committed — you can confirm again."), "info");
  }

  async function doConfirm(order, prefix, notes) {
    _setStatus(`${tr("Confirming…")} ${_shortId(order.order_id)}`);
    const res = await confirmPurchaseOrder(order.order_id, prefix, notes || "");
    if (res.uncertain) {
      paintUncertainConfirm(status, {
        document: status.ownerDocument || document,
        onCheck: () => finishConfirmCheck(order, prefix),
      });
      return;
    }
    if (!res.ok && res.requiresNotes) {
      const note = window.prompt(
        tr("This order references a stale or boq-only line (soft gate). Enter an override note to confirm:"),
      );
      if (!note || !note.trim()) {
        _setStatus(tr("Confirm cancelled — an override note is required for warned lines."), "info");
        return;
      }
      return doConfirm(order, prefix, note.trim());
    }
    if (!res.ok && res.failedBeforeCommit) {
      _setStatus(tr("Confirm failed before the order was committed — you can confirm again."), "error");
      return;
    }
    if (!res.ok) {
      _setStatus(`Confirm failed: ${res.detail}`, "error");
      return;
    }
    const op = res.order?.confirm_operation;
    if (op?.status === "reconcile" || op?.erp_reconcile) {
      _setStatus(tr("ERP receipt pending — the order is confirmed. Retry the ERP pack, not Confirm."), "ok");
    } else {
      _setStatus(`${tr("Order confirmed. Next: Deliverables.")} ${_shortId(order.order_id)}`, "ok");
    }
    _publishDecisionPulse("po_confirmed", order.order_id, prefix);
    await refresh();
  }

  function _orderActions(prefix) {
    return {
      prefix,
      fetcher: _gatewayFetch,
      onOdooPushed: (order) => {
        _publishDecisionPulse("po_odoo_pushed", order.order_id, prefix);
        void refresh();
      },
      canOperate: role("operator"),
      canApprove: role("approver"),
      canAdmin: role("admin"),
      onSubmit: async (order) => {
        _setStatus(`Submitting ${_shortId(order.order_id)}…`);
        try {
          await _submitOrder(order.order_id, prefix);
          _setStatus("Submitted.", "ok");
          _publishDecisionPulse("po_submitted", order.order_id, prefix);
          await refresh();
        } catch (e) {
          _setStatus(`Failed: ${e?.message || e}`, "error");
        }
      },
      onConfirm: (order) => doConfirm(order, prefix, ""),
      onCancel: async (order) => {
        const reason = window.prompt("Cancel this order? Optional reason:", "");
        if (reason === null) return;
        _setStatus(`Cancelling ${_shortId(order.order_id)}…`);
        try {
          await _cancelOrder(order.order_id, prefix, reason.trim());
          _setStatus("Cancelled.", "ok");
          _publishDecisionPulse("po_cancelled", order.order_id, prefix);
          await refresh();
        } catch (e) {
          _setStatus(`Failed: ${e?.message || e}`, "error");
        }
      },
    };
  }

  function renderOrders(prefix, orders) {
    body.innerHTML = "";
    if (role("operator")) {
      const form = buildCreateForm((vendorId, lines, reset) => {
        _setStatus("Creating draft…");
        _createOrder(prefix, vendorId, lines)
          .then(() => {
            pendingPrefill = null;
            _setStatus("Draft created.", "ok");
            _publishDecisionPulse("po_draft_created", null, prefix);
            if (typeof reset === "function") reset();
            return refresh();
          })
          .catch((e) => _setStatus(`Create failed: ${e?.message || e}`, "error"));
      });
      body.appendChild(form);
      // A "Create RFQ" deep-link staged a line before the form existed — apply
      // it now that the form is built, then clear so a later refresh is clean.
      if (pendingPrefill) {
        try {
          form.prefill(pendingPrefill);
          _setStatus("Drafted from a part — review the line and click Create draft.", "info");
        } catch {
          /* prefill is best-effort */
        }
        // Sticky until create succeeds or the bid switches: the drawer's own
        // open() fires a second refresh on the same click, and clearing here
        // let that rebuild wipe the staged line (field UAT dead end).
      }
    } else if (pendingPrefill) {
      pendingPrefill = null;
      _setStatus("Read-only view — the operator role drafts purchase orders.", "info");
    }

    const counts = orders.reduce((acc, o) => {
      acc[o.status] = (acc[o.status] || 0) + 1;
      return acc;
    }, {});
    body.appendChild(
      el("div", {
        cls: "step-dec-summary",
        text: `${orders.length} order(s) · ${counts.rfq_draft || 0} draft · ${counts.submitted || 0} submitted · ${counts.confirmed || 0} confirmed · ${counts.cancelled || 0} cancelled`,
      }),
    );

    if (!orders.length) {
      let patternGreen = false;
      try {
        patternGreen = isSosPatternGreen(dfmaState.get()?.sosLadder);
      } catch {
        /* optional */
      }
      const vacant = paintVacant({
        does: role("operator")
          ? tr(
              "No orders yet — Decision Space proposals → draft RFQ above. Request reprocess / Open + parts + Pattern can already be live; this is not a lock.",
            )
          : tr(
              "No purchase orders for this bid yet. Operators create them after Request reprocess / Open and approved proposals.",
            ),
        basis: "honest vacant",
        document,
      });
      if (!vacant) return;
      vacant.appendChild(
        pathwayButton(tr("Request reprocess / Open in Versions →"), { id: "versions" }),
      );
      vacant.appendChild(pathwayButton(tr("Open STEP library →"), { id: "components" }));
      vacant.appendChild(pathwayButton(tr("Open Loop Monitor →"), { id: "loop_monitor" }));
      if (patternGreen) {
        vacant.appendChild(
          pathwayButton(tr("Do this: Open Vendors →"), { id: "vendor_catalog" }, {
            next: true,
            primary: true,
          }),
        );
      } else {
        appendUpstreamSafePathway(vacant, {
          panelId: "loop_monitor",
          label: tr("Open Loop Monitor →"),
          patternGreen,
          pathwayButton,
          gatedLabel: tr("Do this: Finish Pattern in Loop Monitor →"),
          next: true,
          primary: true,
        });
      }
      vacant.appendChild(pathwayButton(tr("Open Decision Space →"), { id: "decision_space" }));
      body.appendChild(vacant);
      return;
    }

    const actions = _orderActions(prefix);
    for (const order of orders) {
      const wrap = el("div", { cls: "po-order" });
      const pill = _statusPill(order.status);
      const headRow = el("button", { cls: "po-order-head", attrs: { type: "button", "aria-expanded": "false" } });
      headRow.appendChild(el("code", { cls: "po-order-id", text: _shortId(order.order_id), title: order.order_id }));
      headRow.appendChild(el("span", { cls: "po-order-vendor", text: order.vendor_id || "(no vendor)" }));
      headRow.appendChild(paintStepDecLuxonPill(pill));
      headRow.appendChild(el("span", { cls: "po-order-total", text: _money(order.subtotal_php, order.currency) }));
      headRow.appendChild(el("span", { cls: "po-order-count", text: `${(order.lines || []).length} line(s)` }));
      wrap.appendChild(headRow);

      const detail = el("div", { cls: "po-order-detail", attrs: { hidden: "hidden" } });
      headRow.addEventListener("click", () => {
        const show = detail.hidden;
        detail.hidden = !show;
        headRow.setAttribute("aria-expanded", String(show));
        if (show) renderOrderDetail(detail, order, actions);
      });
      wrap.appendChild(detail);
      body.appendChild(wrap);
    }
  }

  async function refresh() {
    climbStrip.refresh();
    interpreterFace.refresh();
    const prefix = resolveBidApiPrefix(getActivePrefix);
    if (!prefix) {
      renderEmpty("Open a published bid first — purchase orders are kept per bid.", [
        ["Open Versions →", { id: "versions" }],
      ]);
      _setStatus("");
      await refreshCatch();
      return;
    }
    _setStatus("Loading orders…");
    try {
      const { orders, disabled } = await _listOrders(prefix);
      if (disabled) {
        renderEmpty(
          "Procurement is disabled on this gateway (OPENCLAW_PROCUREMENT_ENABLED).",
          [
            ["Open Help →", { id: "help" }],
            ["Open Outputs →", { id: "outputs" }],
          ],
          "fault",
          "feature off",
        );
        _setStatus("");
        await refreshCatch();
        return;
      }
      renderOrders(prefix, orders);
      const hint = recoverConfirmHint(prefix, orders);
      if (hint?.kind === "confirmed") {
        _setStatus(`${tr("Order confirmed. Next: Deliverables.")} ${_shortId(hint.order.order_id)}`, "ok");
      } else if (hint?.kind === "uncertain" || hint?.kind === "in_progress") {
        paintUncertainConfirm(status, {
          document: status.ownerDocument || document,
          text:
            hint.kind === "in_progress" ? tr("Confirm still in progress on this PO.") : undefined,
          onCheck: () => finishConfirmCheck(hint.order, prefix),
        });
      } else {
        _setStatus("");
      }
      await refreshCatch();
    } catch (e) {
      if (isBidMoved(e)) return;
      const msg = String(e?.message || e);
      const doc = body.ownerDocument || document;
      body.innerHTML = "";
      if (/HTTP (401|403)/i.test(msg)) {
        const node = paintRefused({
          view: "Purchase Orders",
          bid: prefix,
          owner: "Project Owner",
          panelId: "procurement",
          document: doc,
          onAsk: () => window.eventBus?.publish?.("request:open_panel", { id: "help", source: "refused_ask_role" }),
        });
        if (node) body.appendChild(node);
      } else {
        const uncfg = /gateway not configured/i.test(msg);
        const node = paintError({
          code: uncfg ? "Gateway not configured — open Chat settings to connect." : `Failed to load orders: ${msg}`,
          basis: "unread",
          panelId: "procurement",
          pathway: uncfg
            ? [pathwayButton("Open Chat settings →", { id: "chat" }, { document: doc })]
            : [pathwayButton("Open Chat settings →", { id: "chat" }, { document: doc }), pathwayButton("Open Versions →", { id: "versions" }, { document: doc })],
          document: doc,
        });
        if (node) body.appendChild(node);
      }
      _setStatus("");
      await refreshCatch();
    }
  }

  let didLoad = false;
  // Set by a "Create RFQ" deep-link (request:open_panel { id:"procurement",
  // draftLine }); consumed when renderOrders builds the operator create form.
  let pendingPrefill = null;

  // Parts → procurement seam: a Component/part can stage an RFQ line here.
  window.eventBus?.subscribe?.("request:open_panel", (p) => {
    if (String(p?.id || p?.panel || "") !== "procurement") return;
    const pre = p?.draftLine || p?.prefill || null;
    if (!pre) return;
    pendingPrefill = pre;
    panelEl.classList.add("visible");
    didLoad = true;
    void refresh();
  });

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

  // S12 c4 — refetch when the active bid switches while the panel is open.
  // A staged RFQ line belongs to the bid it was drafted from — drop it.
  subscribeBidContext({
    isVisible: () => panelEl.classList.contains("visible"),
    refresh: () => {
      pendingPrefill = null;
      return refresh();
    },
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
