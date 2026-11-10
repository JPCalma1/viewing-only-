/** Runtime execution plan + fast gap-report controls for Production Command. */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { JOURNEY_NEXT_ATTR, journeyNextLine } from "./journey_next_step.js";
import { doorHasWork, EMPTY_CONTENT_HONEST } from "./door_has_work.js";
import { snapshotAlreadyOpen } from "./opened_loop_guard.js";
import { buildProductionGapReport } from "./production_command_model.js";
import {
  executionActorLine,
  issuedExecutionLine,
} from "./production_command_execution_state.js";

function el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.style) node.style.cssText = opts.style;
  return node;
}

function safeSlug(value) {
  return String(value || "project")
    .trim()
    .replace(/[^a-z0-9._-]+/gi, "-")
    .replace(/^-+|-+$/g, "") || "project";
}

export function runtimeReportArtifact(model) {
  return {
    name: `sos-runtime-gap-report-${safeSlug(model?.project)}-${safeSlug(
      model?.activeBidId || "portfolio",
    )}.md`,
    contentText: buildProductionGapReport(model),
  };
}

function triggerDownload(host, artifact) {
  const blob = new Blob([artifact.contentText], { type: "text/markdown;charset=utf-8" });
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return false;
  const url = URL.createObjectURL(blob);
  const link = el("a");
  link.href = url;
  link.download = artifact.name;
  (host.ownerDocument?.body || host).appendChild(link);
  link.click();
  link.remove();
  if (typeof URL.revokeObjectURL === "function") {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  return true;
}

/** @param {HTMLElement} host @param {object} model */
export function renderProductionCommandRuntime(host, model) {
  if (!host) return;
  host.replaceChildren();
  host.dataset.productionCommandRuntime = "1";
  const plan = model?.runtimePlan;

  host.appendChild(
    el("div", { cls: "po-odoo-head", text: tr("Runtime Execution Plan") }),
  );
  host.appendChild(
    el("p", {
      cls: "vlink-why",
      text: tr(
        "Recalculated from the latest command evidence on refresh. It orders constraints and next actions; it does not invent dates or resources.",
      ),
    }),
  );
  if (!plan || plan.state === "no_data") {
    const alreadyOpen = snapshotAlreadyOpen();
    host.appendChild(
      el("div", {
        cls: "vlink-why",
        text: alreadyOpen
          ? tr("Production metrics wait on Pattern green. Next: finish the pattern in Loop Monitor.")
          : tr("No runtime plan is available until a bid is Processed / Opened."),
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

  const strip = el("div", {
    style:
      "display:flex;flex-wrap:wrap;gap:8px;padding:8px;border:1px solid var(--lux-border,#30343c);" +
      "border-radius:7px;background:var(--lux-bg-1,#16181d);font-size:var(--lux-fs-xs, 0.8rem)",
  });
  strip.dataset.planState = plan.state;
  strip.dataset.shopExecuted = plan.execution?.shopExecuted ? "1" : "0";
  for (const [label, value] of [
    [tr("Plan state"), tr(plan.state)],
    [tr("Evidence revision"), plan.revision],
    [tr("Recalculation"), tr("on refresh")],
    [tr("Known holds"), String(plan.coverage?.knownExecutionHolds ?? 0)],
    [tr("Capability gaps"), String(plan.coverage?.unavailableCapabilities ?? 0)],
  ]) {
    const cell = el("div", { style: "min-width:110px" });
    cell.append(
      el("span", {
        text: label,
        style: "display:block;color:var(--lux-text-muted,#9aa1ad);text-transform:uppercase",
      }),
      el("strong", { text: value }),
    );
    strip.appendChild(cell);
  }
  host.appendChild(strip);

  const honesty = el("p", {
    cls: "vlink-why",
    text: tr(plan.honesty || issuedExecutionLine(plan.execution)),
  });
  honesty.dataset.executionHonesty = "1";
  host.appendChild(honesty);
  const exe = plan.execution || {};
  const counts = el("p", {
    cls: "vlink-why",
    text: [
      `${Number(exe.pending) || 0} ${tr("pending")}`,
      `${Number(exe.accepted) || 0} ${tr("accepted")}`,
      `${Number(exe.running) || 0} ${tr("running")}`,
      `${Number(exe.failed) || 0} ${tr("failed")}`,
      `${Number(exe.completed) || 0} ${tr("completed")}`,
    ].join(" · "),
  });
  counts.dataset.executionCounts = "1";
  host.appendChild(counts);
  host.appendChild(
    el("p", {
      cls: "vlink-why",
      text: tr(executionActorLine()),
    }),
  );

  const graph = el("div", {
    cls: "production-command-dependency-graph",
    style: "display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin:9px 0",
  });
  graph.dataset.dependencyGraph = "1";
  plan.dependencies.forEach((dep, index) => {
    if (index) graph.appendChild(el("span", { text: "→", style: "color:#737b88" }));
    const node = el("span", {
      text: `${dep.label} · ${tr(dep.state)}`,
      style:
        "padding:4px 7px;border:1px solid var(--lux-border,#30343c);border-radius:5px;font-size:var(--lux-fs-xs, 0.8rem)",
    });
    node.dataset.dependencyState = dep.state;
    node.dataset.dependencyId = dep.id;
    node.title = dep.blockedBy
      ? `${tr("Blocked by")} ${dep.blockedBy}`
      : tr("No upstream dependency hold");
    graph.appendChild(node);
  });
  host.appendChild(graph);

  // K3: the journey's one next step, above this board's own risk queue.
  const journey = journeyNextLine();
  if (journey) {
    const line = el("p", { cls: "vlink-why", text: journey });
    line.setAttribute(JOURNEY_NEXT_ATTR, "1");
    host.appendChild(line);
  }
  host.appendChild(el("div", { cls: "po-odoo-head", text: tr("Next best actions") }));
  const actions = el("div", { cls: "production-command-runtime-actions" });
  for (const item of plan.nextActions) {
    const row = el("div", {
      style: "padding:7px 0;border-bottom:1px solid var(--lux-border,#30343c);font-size:var(--lux-fs-xs, 0.8rem)",
    });
    row.dataset.runtimeAction = item.id;
    row.append(
      el("strong", { text: `${item.order}. ${tr(item.title)}` }),
      el("div", { text: tr(item.action), style: "margin-top:3px" }),
      el("div", {
        text: `${tr("Evidence")}: ${item.evidence}`,
        style: "margin-top:2px;color:var(--lux-text-muted,#9aa1ad)",
      }),
    );
    if (item.panelId) {
      if (doorHasWork(item.panelId)) {
        row.appendChild(pathwayButton(tr("Open next action →"), { id: item.panelId }));
      } else {
        const note = el("div", { text: tr(EMPTY_CONTENT_HONEST) });
        note.dataset.doorHonest = item.panelId;
        row.append(note, pathwayButton(tr("Pull or add drawings →"), { id: "bid_upload" }));
      }
    }
    actions.appendChild(row);
  }
  host.appendChild(actions);

  const reportActions = el("div", {
    cls: "step-dec-actions",
    style: "display:flex;flex-wrap:wrap;gap:6px;margin-top:9px",
  });
  const generate = el("button", {
    cls: "step-dec-refresh",
    text: tr("Generate gap report"),
  });
  generate.type = "button";
  const download = el("button", {
    cls: "step-dec-refresh",
    text: tr("Download Markdown"),
  });
  download.type = "button";
  const copy = el("button", { cls: "step-dec-refresh", text: tr("Copy report") });
  copy.type = "button";
  const reportStatus = el("span", { cls: "vlink-why" });
  const preview = el("pre", {
    cls: "production-command-report-preview",
    style:
      "display:none;max-height:260px;overflow:auto;white-space:pre-wrap;padding:9px;" +
      "border:1px solid var(--lux-border,#30343c);font-size:var(--lux-fs-xs, 0.8rem)",
  });
  preview.dataset.runtimeReport = "1";

  const generateArtifact = () => {
    const artifact = runtimeReportArtifact(model);
    preview.textContent = artifact.contentText;
    preview.style.display = "block";
    reportStatus.textContent = tr("Generated from the current evidence revision.");
    return artifact;
  };
  generate.addEventListener("click", generateArtifact);
  download.addEventListener("click", () => {
    const artifact = generateArtifact();
    reportStatus.textContent = triggerDownload(host, artifact)
      ? tr("Markdown report downloaded.")
      : tr("Download is not available in this browser.");
  });
  copy.addEventListener("click", async () => {
    const artifact = generateArtifact();
    try {
      await navigator.clipboard.writeText(artifact.contentText);
      reportStatus.textContent = tr("Report copied.");
    } catch {
      reportStatus.textContent = tr("Copy is blocked — use Download Markdown.");
    }
  });
  reportActions.append(generate, download, copy, reportStatus);
  host.append(reportActions, preview);
}
