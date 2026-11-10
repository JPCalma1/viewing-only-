/**
 * Production schedule view — renders ``production_schedule.csv`` (the batched,
 * install-pulled fabrication order) into a host element.
 *
 * Pure DOM: no fetch, no globals, no timers. The Components panel owns loading
 * the CSV and passes parsed rows in, so this stays trivially testable and the
 * panel keeps the one data-flow it already has. Reuses the ``components-*``
 * styles so it sits inside the Components panel with no new CSS.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { showNextStep } from "./next_steps/index.js";
import {
  scheduleAcceptanceLine,
  scheduleHandoffLine,
  scheduleReturnLine,
  scheduleNeedsApprove,
  scheduleNeedsIdentity,
  scheduleNeedsProcurement,
  scheduleNeedsReuseDecision,
  scheduleNeedsWithdraw,
  scheduleRowContractLine,
} from "./production_command_schedule_contract.js";

const COLUMNS = [
  { key: "production_index", label: "#" },
  { key: "component_id", label: "Component" },
  { key: "ifc_type", label: "Type" },
  { key: "batch_id", label: "Batch" },
  { key: "install_sequence_index", label: "Install pull" },
  { key: "vendor_id", label: "Shop" },
  { key: "status", label: "Status" },
];

function el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  return node;
}

/**
 * Tiny rollup for the summary line. Pure.
 * @param {Array<Record<string, string>>} rows
 * @returns {{ total: number, batches: number, batched: number, withInstall: number }}
 */
export function summarizeSchedule(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const batchIds = new Set();
  let batched = 0;
  let withInstall = 0;
  for (const r of list) {
    batchIds.add(String(r.batch_id || ""));
    const size = Number(r.batch_size || "1");
    if (Number.isFinite(size) && size > 1) batched += 1;
    if (String(r.install_sequence_index || "").trim()) withInstall += 1;
  }
  return { total: list.length, batches: batchIds.size, batched, withInstall };
}

/**
 * Render the fabrication order into ``host``.
 *
 * @param {HTMLElement} host
 * @param {Array<Record<string, string>>} rows  parsed production_schedule.csv rows
 * @param {{ loading?: boolean, error?: unknown, emptyText?: string }} [opts]
 */
export function renderProductionSchedule(host, rows, opts = {}) {
  if (!host) return;
  host.innerHTML = "";

  if (opts.loading) {
    host.appendChild(el("div", { cls: "components-status", text: "Loading fabrication order…" }));
    return;
  }
  if (opts.error) {
    const errBox = el("div", { cls: "components-empty" });
    errBox.appendChild(document.createTextNode(String(opts.error) + " "));
    errBox.appendChild(
      pathwayButton(tr("Request reprocess or Open this bid in Versions →"), { id: "versions" }, {
        primary: true,
      }),
    );
    host.appendChild(errBox);
    return;
  }

  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) {
    const empty = el("div");
    showNextStep(empty, {
      id: "no_fab_order_yet",
      cls: "components-empty",
      message: opts.emptyText || undefined,
    });
    host.appendChild(empty);
    return;
  }

  const s = summarizeSchedule(list);
  // Defensive: render in production order even if the CSV arrives unsorted.
  const ordered = [...list].sort(
    (a, b) => (Number(a.production_index) || 0) - (Number(b.production_index) || 0),
  );
  host.appendChild(
    el("div", {
      cls: "components-status",
      text:
        `${s.total} item${s.total === 1 ? "" : "s"} · ` +
        `${s.batches} batch${s.batches === 1 ? "" : "es"} · ` +
        `${s.batched} batched for shared setup`,
    }),
  );
  const handoff = el("div", {
    cls: "components-status",
    text: scheduleHandoffLine(ordered[0]),
  });
  handoff.dataset.scheduleHandoff = "1";
  host.appendChild(handoff);
  const returnLine = scheduleReturnLine(ordered[0]);
  if (returnLine) {
    const returned = el("div", {
      cls: "components-status",
      text: returnLine,
    });
    returned.dataset.scheduleReturn = "1";
    host.appendChild(returned);
  }

  const table = el("table", { cls: "components-table schedule-table" });
  const thead = el("thead");
  const trh = el("tr");
  for (const c of COLUMNS) trh.appendChild(el("th", { text: c.label }));
  thead.appendChild(trh);
  table.appendChild(thead);

  const tbody = el("tbody");
  for (const r of ordered) {
    const tr = el("tr");
    tr.dataset.componentId = String(r.component_id || "");
    tr.dataset.batchId = String(r.batch_id || "");
    for (const c of COLUMNS) {
      const td = el("td");
      if (c.key === "batch_id") {
        const size = Number(r.batch_size || "1");
        td.textContent =
          Number.isFinite(size) && size > 1
            ? `${r.batch_id || ""} ×${size}`
            : String(r.batch_id || "");
      } else if (c.key === "install_sequence_index") {
        const raw = String(r.install_sequence_index || "").trim();
        td.textContent = raw || "—";
        if (!raw) td.title = "Not in the install sequence yet — fabricates after pulled items.";
      } else {
        td.textContent = String(r[c.key] ?? "");
      }
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
    const contract = el("tr");
    contract.dataset.scheduleContract = String(r.component_id || "");
    const cell = el("td", {
      cls: "components-status",
      text: scheduleRowContractLine(r),
    });
    cell.colSpan = COLUMNS.length;
    contract.appendChild(cell);
    tbody.appendChild(contract);
  }
  table.appendChild(tbody);
  host.appendChild(table);
  host.appendChild(
    el("div", {
      cls: "components-status",
      text: scheduleAcceptanceLine(ordered[0]),
    }),
  );
  if (ordered.some(scheduleNeedsIdentity)) {
    host.appendChild(pathwayButton(tr("Open RCD →"), { id: "rcd" }));
  }
  if (ordered.some(scheduleNeedsApprove) || ordered.some(scheduleNeedsReuseDecision)) {
    host.appendChild(pathwayButton(tr("Open Decision Space →"), { id: "decision_space" }));
  }
  if (ordered.some(scheduleNeedsWithdraw)) {
    host.appendChild(pathwayButton(tr("Open Withdraw →"), { id: "withdraw" }));
  }
  if (ordered.some(scheduleNeedsProcurement)) {
    host.appendChild(pathwayButton(tr("Open Purchase Orders →"), { id: "procurement" }));
  }
}
