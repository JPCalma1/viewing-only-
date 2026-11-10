/** Master Production Sequence view — order/batches/install pull, not calendar Gantt. */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { snapshotAlreadyOpen } from "./opened_loop_guard.js";
import { summarizeScheduleExecution } from "./production_command_execution_state.js";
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

function el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.style) node.style.cssText = opts.style;
  return node;
}

export function summarizeCommandSequence(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const execution = summarizeScheduleExecution(list);
  return {
    rows: list.length,
    batches: new Set(list.map((row) => String(row?.batch_id || "")).filter(Boolean)).size,
    installPulled: list.filter((row) =>
      Boolean(String(row?.install_sequence_index || "").trim()),
    ).length,
    pending: execution.pending,
    accepted: execution.accepted,
    running: execution.running,
    failed: execution.failed,
    completed: execution.completed,
    shopExecuted: execution.shopExecuted,
  };
}

/** @param {HTMLElement} host @param {object|null} bid */
export function renderProductionCommandSchedule(host, bid) {
  if (!host) return;
  host.replaceChildren();
  host.dataset.productionCommandSchedule = "1";

  host.appendChild(
    el("div", { cls: "po-odoo-head", text: tr("Master Production Sequence") }),
  );
  host.appendChild(
    el("p", {
      cls: "vlink-why",
      text: tr(
        "Fabrication order, batches, and installation pull from the published schedule — not a calendar Gantt.",
      ),
    }),
  );

  const rows = Array.isArray(bid?.master_production_sequence)
    ? bid.master_production_sequence
    : [];
  if (!rows.length) {
    const noBid = !bid && !snapshotAlreadyOpen();
    host.appendChild(
      el("div", {
        cls: "vlink-why",
        text: noBid
          ? tr("No bid is open — Request reprocess / Open a snapshot before a production sequence can exist.")
          : tr(
              "No production sequence released for this bid yet. Finish Parts + Pattern. FFF gravity pulls what each F lacks. ONM stays silent unless a family is owed.",
            ),
      }),
    );
    const actions = el("div", {
      style: "display:flex;flex-wrap:wrap;gap:6px;margin-top:8px",
    });
    if (noBid) {
      actions.appendChild(pathwayButton(tr("Open Versions →"), { id: "versions" }));
    } else {
      actions.appendChild(pathwayButton(tr("Open Loop Monitor →"), { id: "loop_monitor" }));
      actions.appendChild(pathwayButton(tr("Open ONM →"), { id: "onm" }));
      actions.appendChild(pathwayButton(tr("Open RCD →"), { id: "rcd" }));
    }
    host.appendChild(actions);
    return;
  }

  const sum = summarizeCommandSequence(rows);
  host.appendChild(
    el("div", {
      cls: "vlink-why",
      text: `${sum.rows} ${tr("item(s)")} · ${sum.batches} ${tr("batch(es)")} · ${
        sum.installPulled
      } ${tr("installation-pulled")}`,
    }),
  );
  const pendingNote = el("p", {
    cls: "vlink-why",
    text: `${sum.pending} ${tr("pending")} · ${sum.completed} ${tr("completed")}. ${tr(
      "Pending is advisory until the shop records completion.",
    )}`,
  });
  pendingNote.dataset.sequenceExecution = sum.shopExecuted ? "evidenced" : "pending";
  host.appendChild(pendingNote);
  const handoff = el("p", {
    cls: "vlink-why",
    text: scheduleHandoffLine(rows[0]),
  });
  handoff.dataset.sequenceHandoff = "1";
  host.appendChild(handoff);
  const returnLine = scheduleReturnLine(rows[0]);
  if (returnLine) {
    const returned = el("p", {
      cls: "vlink-why",
      text: returnLine,
    });
    returned.dataset.sequenceReturn = "1";
    host.appendChild(returned);
  }

  const table = el("table", {
    cls: "components-table production-command-sequence",
    style: "width:100%;font-size:var(--lux-fs-xs, 0.8rem);margin-top:6px",
  });
  const head = el("thead");
  const headRow = el("tr");
  for (const label of [
    tr("#"),
    tr("Component"),
    tr("Batch"),
    tr("Shop"),
    tr("Install pull"),
    tr("Status"),
  ]) {
    headRow.appendChild(el("th", { text: label }));
  }
  head.appendChild(headRow);
  table.appendChild(head);
  const body = el("tbody");
  for (const item of rows) {
    const row = el("tr");
    row.dataset.sequenceRow = String(item?.schedule_row_id || "");
    for (const value of [
      item?.production_index,
      item?.component_id,
      item?.batch_id,
      item?.vendor_id,
      item?.install_sequence_index,
      item?.status,
    ]) {
      row.appendChild(el("td", { text: String(value || "—") }));
    }
    body.appendChild(row);
    const contract = el("tr");
    contract.dataset.sequenceContract = String(item?.schedule_row_id || "");
    const cell = el("td", {
      cls: "vlink-why",
      text: scheduleRowContractLine(item),
    });
    cell.colSpan = 6;
    contract.appendChild(cell);
    body.appendChild(contract);
  }
  table.appendChild(body);
  host.appendChild(table);
  const accept = el("p", {
    cls: "vlink-why",
    text: scheduleAcceptanceLine(rows[0]),
  });
  accept.dataset.sequenceAcceptance = "1";
  host.appendChild(accept);
  if (rows.some(scheduleNeedsIdentity)) {
    host.appendChild(pathwayButton(tr("Open RCD →"), { id: "rcd" }));
  }
  if (rows.some(scheduleNeedsApprove) || rows.some(scheduleNeedsReuseDecision)) {
    host.appendChild(pathwayButton(tr("Open Decision Space →"), { id: "decision_space" }));
  }
  if (rows.some(scheduleNeedsWithdraw)) {
    host.appendChild(pathwayButton(tr("Open Withdraw →"), { id: "withdraw" }));
  }
  if (rows.some(scheduleNeedsProcurement)) {
    host.appendChild(pathwayButton(tr("Open Purchase Orders →"), { id: "procurement" }));
  }
}
