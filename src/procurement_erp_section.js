/**
 * Confirmed-PO ERP section — external handoff first; optional live Odoo hop.
 *
 * Luxon owns the vendor PO + fab/BOM. Odoo stays outside unless ODOO_* is set.
 * Split from procurement_panel.js to keep that file under the line budget.
 */

import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";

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

async function _gw(path, init = {}, getOpenBid = "") {
  const { gatewayFetch } = await import("./gateway/client.js");
  return gatewayFetch(path, init, { getOpenBid, panel: "procurement_erp" });
}

async function _throwHttp(r) {
  const detail = await r.text().catch(() => "");
  throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
}

export function _money(value, currency) {
  if (value == null || value === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return `${currency || "PHP"} ${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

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

function _triggerDownload(filename, blob, mime) {
  const url = URL.createObjectURL(new Blob([blob], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Odoo hop health — never 404s; UI uses odoo_configured to choose handoff vs live. */
export async function _odooHealth() {
  const r = await _gw("/v1/procurement/odoo/health");
  if (!r.ok) await _throwHttp(r);
  return r.json();
}

/** Manually push a confirmed PO to Odoo (idempotent). 404 = Odoo not configured. */
export async function _syncOrderToOdoo(orderId, prefix) {
  const r = await _gw(
    `/v1/procurement/odoo/orders/${encodeURIComponent(orderId)}/sync?prefix=${encodeURIComponent(prefix)}`,
    { method: "POST" },
    prefix,
  );
  if (r.status === 404) return { disabled: true };
  if (!r.ok) await _throwHttp(r);
  return { disabled: false, ...(await r.json()) };
}

/** Vendor bills from Odoo for a confirmed PO. 404 = Odoo not configured. */
export async function _listOdooBills(orderId, prefix) {
  const r = await _gw(
    `/v1/procurement/odoo/orders/${encodeURIComponent(orderId)}/bills?prefix=${encodeURIComponent(prefix)}`,
    {},
    prefix,
  );
  if (r.status === 404) return { disabled: true, bills: [] };
  if (!r.ok) await _throwHttp(r);
  return { disabled: false, ...(await r.json()) };
}

/** Download ERP handoff pack for external Odoo — no live Odoo I/O. */
export async function _downloadErpHandoff(orderId, prefix, format = "json") {
  const q = `prefix=${encodeURIComponent(prefix)}&format=${encodeURIComponent(format)}`;
  const r = await _gw(
    `/v1/procurement/orders/${encodeURIComponent(orderId)}/erp-handoff?${q}`,
    {},
    prefix,
  );
  if (r.status === 404) return { disabled: true };
  if (!r.ok) await _throwHttp(r);
  if (format === "csv") {
    return { disabled: false, format: "csv", text: await r.text() };
  }
  return { disabled: false, format: "json", pack: await r.json() };
}

/**
 * ERP section for a confirmed PO.
 *
 * Primary path: **external handoff** — Luxon owns the PO + fab/BOM; Odoo stays
 * outside. When ODOO_* is unset the section is "ERP handoff (external)" with a
 * Download CTA (no Push / bills). When live Odoo is configured, optional Push /
 * Fetch bills remain available.
 */
export function renderOdooSection(order, opts) {
  const wrap = el("div", { cls: "po-odoo" });
  const head = el("div", {
    cls: "po-odoo-head",
    text: tr("ERP handoff (external)"),
  });
  wrap.appendChild(head);
  const statusLine = el("div", { cls: "vlink-why" });
  wrap.appendChild(statusLine);
  const billsHost = el("div", { cls: "po-odoo-bills" });
  const row = el("div", { cls: "step-dec-actions" });

  const setStatus = (t, pathways = []) => {
    statusLine.textContent = t;
    for (const btn of pathways) {
      if (btn) statusLine.appendChild(btn);
    }
  };

  const downloadBtn = el("button", {
    cls: "step-dec-btn step-dec-btn-confirm",
    text: tr("Download ERP pack"),
    attrs: {
      type: "button",
      title: tr("Download PO + fab/BOM pack for import into external Odoo"),
      "data-erp-handoff": "1",
    },
  });
  _guardedClick(downloadBtn, async () => {
    setStatus(tr("Building ERP handoff pack…"));
    try {
      const res = await _downloadErpHandoff(order.order_id, opts.prefix, "json");
      if (res.disabled) {
        setStatus(tr("Procurement is disabled on this gateway."), [
          pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
          pathwayButton(tr("Open Help →"), { id: "help" }),
        ]);
        return;
      }
      const json = JSON.stringify(res.pack, null, 2);
      _triggerDownload(`${order.order_id}-erp-handoff.json`, json, "application/json");
      setStatus(
        tr(
          "Downloaded ERP pack (JSON). Import into external Odoo — AEP AI does not require live Odoo.",
        ),
      );
    } catch (e) {
      setStatus(`Handoff download failed: ${e?.message || e}`);
    }
  });
  row.appendChild(downloadBtn);

  // Async health probe: if live Odoo is configured, offer Push / bills too.
  void (async () => {
    try {
      const health = await _odooHealth();
      if (!health?.odoo_configured) {
        setStatus(
          tr(
            "Odoo is outside AEP AI. Download the ERP pack (PO + fab/BOM) and import it in Odoo.",
          ),
        );
        return;
      }
      head.textContent = tr("Odoo ERP");
      if (order.odoo_po_id) {
        setStatus(
          `Pushed to Odoo — purchase order #${order.odoo_po_id}. Handoff download still available.`,
        );
        const billsBtn = el("button", {
          cls: "step-dec-btn",
          text: tr("Fetch vendor bills"),
          attrs: {
            type: "button",
            title: tr("Pull Odoo vendor bills recorded against this PO"),
          },
        });
        _guardedClick(billsBtn, async () => {
          setStatus(tr("Loading bills from Odoo…"));
          billsHost.innerHTML = "";
          try {
            const res = await _listOdooBills(order.order_id, opts.prefix);
            if (res.disabled) {
              setStatus(
                tr(
                  "Live Odoo became unavailable. Use Download ERP pack for an external import.",
                ),
              );
              return;
            }
            const bills = Array.isArray(res.bills) ? res.bills : [];
            setStatus(
              bills.length
                ? `Pushed to Odoo — PO #${order.odoo_po_id} · ${bills.length} bill(s).`
                : `Pushed to Odoo — PO #${order.odoo_po_id} · no vendor bills yet.`,
            );
            for (const b of bills) {
              billsHost.appendChild(
                el("div", {
                  cls: "po-odoo-bill",
                  text: `${b.name || b.id} · ${b.invoice_date || "no date"} · ${_money(b.amount_total, order.currency)} · ${b.state || ""}${b.payment_state ? ` (${b.payment_state})` : ""}`,
                }),
              );
            }
          } catch (e) {
            setStatus(`Bills fetch failed: ${e?.message || e}`);
          }
        });
        row.appendChild(billsBtn);
      } else if (opts.canOperate) {
        setStatus(
          tr(
            "Live Odoo is configured. Push optionally, or download the ERP pack for external import.",
          ),
        );
        const pushBtn = el("button", {
          cls: "step-dec-btn",
          text: tr("Push to Odoo"),
          attrs: {
            type: "button",
            title: tr("Create this PO in Odoo (idempotent — safe to retry)"),
          },
        });
        _guardedClick(pushBtn, async () => {
          setStatus(tr("Pushing to Odoo…"));
          try {
            const res = await _syncOrderToOdoo(order.order_id, opts.prefix);
            if (res.disabled) {
              setStatus(
                tr(
                  "Live Odoo became unavailable. Use Download ERP pack for an external import.",
                ),
              );
              return;
            }
            order.odoo_po_id = res.odoo_po_id;
            setStatus(`Pushed to Odoo — purchase order #${res.odoo_po_id}.`);
            if (typeof opts.onOdooPushed === "function") opts.onOdooPushed(order);
          } catch (e) {
            setStatus(`Push failed: ${e?.message || e}`);
          }
        });
        row.appendChild(pushBtn);
      } else {
        setStatus(
          tr("Live Odoo is configured. Download the ERP pack, or ask an operator to push."),
        );
      }
    } catch {
      setStatus(
        tr(
          "Odoo is outside AEP AI. Download the ERP pack (PO + fab/BOM) and import it in Odoo.",
        ),
      );
    }
  })();

  wrap.appendChild(row);
  wrap.appendChild(billsHost);
  return wrap;
}
