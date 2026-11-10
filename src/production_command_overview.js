/** Executive overview for the SOS Production Command Center. Pure DOM. */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { snapshotAlreadyOpen } from "./opened_loop_guard.js";
import { heatCellPathwayId } from "./climb_blocker_face.js";
import { publish } from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { COMMAND_SOS_RUNGS, commandCapabilityRows } from "./production_command_model.js";
import {
  heatCellFace,
  heatCellColor,
  climbLineForBid,
  heatLegendLine,
  heatReadingFace,
} from "./constant_climb.js";

function el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.style) node.style.cssText = opts.style;
  return node;
}

function stat(label, value, detail = "") {
  const box = el("div", {
    cls: "production-command-stat",
    style:
      "min-width:110px;padding:9px;border-right:1px solid var(--lux-border,#30343c)",
  });
  box.appendChild(
    el("div", {
      text: label,
      style: "font-size:var(--lux-fs-xs, 0.8rem);text-transform:uppercase;color:var(--lux-text-muted,#9aa1ad)",
    }),
  );
  box.appendChild(
    el("strong", {
      text: value,
      style: "display:block;font-size:var(--lux-fs-md, 1rem);margin-top:3px;color:var(--lux-text,#e5e7eb)",
    }),
  );
  if (detail) {
    box.appendChild(
      el("div", {
        text: detail,
        style: "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#9aa1ad);margin-top:2px",
      }),
    );
  }
  return box;
}

// Cell marks/colors/titles live in constant_climb.js (heatCellFace /
// heatCellColor) — every dot names its first move; staged paints ◌.

/** @param {HTMLElement} host @param {ReturnType<import("./production_command_model.js").buildProductionCommandModel>} model */
export function renderProductionCommandOverview(host, model) {
  if (!host) return;
  host.replaceChildren();
  host.dataset.productionCommandOverview = "1";

  if (!model?.bids?.length) {
    const alreadyOpen = snapshotAlreadyOpen();
    host.appendChild(
      el("div", {
        cls: "vlink-why",
        text: alreadyOpen
          ? tr(
              "No production sequence released for this bid yet. Finish Parts + Pattern. FFF gravity pulls what each F lacks. ONM stays silent unless a family is owed.",
            )
          : tr("No bids in this project yet — Request reprocess / Open a bid before production control."),
      }),
    );
    host.appendChild(
      pathwayButton(
        alreadyOpen ? tr("Open Loop Monitor →") : tr("Open Versions →"),
        { id: alreadyOpen ? "loop_monitor" : "versions" },
      ),
    );
    return;
  }

  const summary = model.summary;
  const strip = el("div", {
    cls: "production-command-kpis",
    style:
      "display:flex;flex-wrap:wrap;margin:8px 0 12px;border:1px solid var(--lux-border,#30343c);" +
      "border-radius:7px;background:var(--lux-bg-1,#16181d);overflow:hidden",
  });
  strip.append(
    stat(
      tr("Zero Hold Points"),
      `${summary.zeroHoldPointBids}/${summary.totalBids}`,
      tr("No unresolved SOS blocker"),
    ),
    stat(tr("Production Released"), `${summary.bidsWithProductionData}/${summary.totalBids}`, tr("Bid(s) with sequence")),
  );
  if (model.showProductionMetrics) {
    strip.append(
      stat(tr("Production items"), String(summary.totalProductionItems)),
      stat(tr("Batches"), String(summary.totalBatches)),
      stat(tr("Aligned factories"), String(summary.totalAlignedFactories)),
    );
  } else {
    strip.appendChild(
      stat(tr("Production KPIs"), tr("Not released"), tr("Finish Parts + Pattern first")),
    );
  }
  host.appendChild(strip);

  host.appendChild(
    el("div", {
      cls: "po-odoo-head",
      text: tr("Portfolio Heat Map — bids × SOS gates"),
    }),
  );
  host.appendChild(
    el("div", {
      cls: "production-command-heat-legend",
      text: heatLegendLine(),
      style: "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#8a919d);margin:2px 0 4px",
    }),
  );
  // Field feedback 2026-08-27: the marks read as AI verdicts — say the fence.
  host.appendChild(
    el("div", {
      cls: "production-command-heat-reading-face",
      text: heatReadingFace(),
      style: "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#8a919d);margin:0 0 4px;font-style:italic",
    }),
  );
  const table = el("table", {
    cls: "components-table production-command-heatmap",
    style: "width:100%;margin-top:6px;font-size:var(--lux-fs-xs, 0.8rem)",
  });
  table.dataset.productionHeatmap = "1";
  const head = el("thead");
  const headRow = el("tr");
  headRow.appendChild(el("th", { text: tr("Bid") }));
  for (const rung of COMMAND_SOS_RUNGS) headRow.appendChild(el("th", { text: tr(rung.label) }));
  head.appendChild(headRow);
  table.appendChild(head);

  const body = el("tbody");
  for (const bid of model.bids) {
    const row = el("tr");
    row.dataset.bidId = String(bid?.bid_id || "");
    const bidCell = el("td", { text: String(bid?.bid_id || "—") });
    // The climb note (a reading the cadence writes) speaks on the bid name.
    bidCell.title = climbLineForBid(bid);
    row.appendChild(bidCell);
    for (const rung of COMMAND_SOS_RUNGS) {
      const face = heatCellFace(bid, rung.id);
      const cell = el("td", { text: face.mark });
      cell.dataset.sosRung = rung.id;
      cell.dataset.sosState = face.state;
      cell.style.color = heatCellColor(face.state);
      cell.title = face.title;
      const pathId = heatCellPathwayId(rung.id, face.state);
      if (pathId) {
        cell.dataset.pathway = pathId;
        cell.style.cursor = "pointer";
        cell.addEventListener("click", () => {
          try {
            publish(TOPICS.REQUEST_OPEN_PANEL || "request:open_panel", { id: pathId });
          } catch {
            /* open is best-effort */
          }
        });
      }
      row.appendChild(cell);
    }
    body.appendChild(row);
  }
  table.appendChild(body);
  host.appendChild(table);

  const capabilities = el("div", {
    cls: "production-command-capabilities",
    style: "display:flex;flex-wrap:wrap;gap:6px;margin:10px 0",
  });
  for (const item of commandCapabilityRows(model.capabilities)) {
    const chip = el("span", {
      text: `${item.available ? "●" : "○"} ${tr(item.label)} · ${
        item.available ? tr("live") : tr("not tracked")
      }`,
      style:
        "padding:3px 7px;border:1px solid var(--lux-border,#30343c);border-radius:999px;" +
        `font-size:var(--lux-fs-xs, 0.8rem);color:${
          item.available ? "var(--lux-go,#5ec06d)" : "var(--lux-text-muted,#8a919d)"
        }`,
    });
    chip.title = tr(item.detail);
    chip.dataset.capability = item.id;
    capabilities.appendChild(chip);
  }
  host.appendChild(capabilities);
}
