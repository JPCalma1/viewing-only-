/** Pattern → Form · Formless · Fix — Platform Command modality detail. */

import { tr } from "./i18n.js";
import { fffProgressLine, readFffProgress } from "./fff_decision_progress.js";
import { resolveActiveBidPrefix } from "./active_bid_prefix.js";
import {
  FORMED_FORMLESS_DASH_FACE,
  FORMED_FORMLESS_OPT_FACE,
  FORMED_FORMLESS_HEURISTIC_FACE,
  FFF_ID_MEP_FACE,
  FFF_OFFSITE_SCOPE_FACE,
  FFF_OFFSITE_SCOPE_BRIDGE,
  FFF_GRAMMAR_FACE,
  FFF_LUXON_LAYERS_FACE,
  FFF_STRUCTURAL_FORM_INSIGHT,
  OSM_ONE_LINER,
} from "./sos_doctrine.js";
import { summarizeFormedFormlessStreams } from "./formed_formless.js";
import { renderFormlessSpatialAid } from "./formless_spatial_aid.js";
import { renderAssemblyMasterlist } from "./assembly_masterlist.js";
import { showNextStep } from "./next_steps/index.js";
import { pathwayButton } from "./pathway_button.js";
import { mountOsmBindControl } from "./osm_bind_ui.js";

function el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.style) node.style.cssText = opts.style;
  if (opts.dataset) {
    for (const [k, v] of Object.entries(opts.dataset)) node.dataset[k] = String(v);
  }
  return node;
}

function lane(title, count, detail) {
  const box = el("div", {
    style:
      "flex:1;min-width:140px;padding:9px;border:1px solid var(--lux-border,#30343c);" +
      "border-radius:7px;background:var(--lux-bg-1,#16181d)",
  });
  box.append(
    el("div", {
      text: title,
      style: "font-size:var(--lux-fs-xs, 0.8rem);text-transform:uppercase;color:var(--lux-text-muted,#9aa1ad)",
    }),
    el("strong", {
      text: String(count),
      style: "display:block;font-size:var(--lux-fs-lg, 1.125rem);margin-top:3px;color:var(--lux-text,#e5e7eb)",
    }),
    el("div", {
      text: detail,
      style: "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#9aa1ad);margin-top:3px",
    }),
  );
  return box;
}

function formatReuseLine() {
  return tr(FORMED_FORMLESS_OPT_FACE);
}

/** @param {HTMLElement} host @param {object} model */
export function renderProductionCommandStreams(host, model) {
  if (!host) return;
  host.replaceChildren();
  host.dataset.productionCommandStreams = "1";

  host.appendChild(
    el("div", {
      cls: "po-odoo-head",
      text: tr("Pre-engineered assemblies — Form · Formless · Fix"),
    }),
  );
  host.appendChild(
    el("p", {
      cls: "vlink-why",
      dataset: { fffGrammar: "1" },
      text: tr(FFF_GRAMMAR_FACE),
      title: tr(FFF_LUXON_LAYERS_FACE),
      style: "margin:0 0 4px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;color:#e8eef8",
    }),
  );
  host.appendChild(
    el("p", {
      cls: "vlink-why",
      dataset: { fffOffsiteScope: "1" },
      text: tr(FFF_OFFSITE_SCOPE_FACE),
      title: tr(FFF_OFFSITE_SCOPE_BRIDGE),
      style: "margin:0 0 4px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;color:#e8eef8",
    }),
  );
  host.appendChild(
    el("p", {
      cls: "vlink-why",
      dataset: { fffIdMep: "1" },
      text: tr(FFF_ID_MEP_FACE),
      style: "margin:0 0 4px;font-size:var(--lux-fs-xs, 0.8rem)",
    }),
  );
  host.appendChild(
    el("p", {
      cls: "vlink-why",
      dataset: { fffDash: "1" },
      text: tr(FORMED_FORMLESS_DASH_FACE),
      style: "margin:0 0 4px",
    }),
  );
  host.appendChild(
    el("p", {
      cls: "vlink-why",
      dataset: { fffStructuralInsight: "1" },
      text: tr(FFF_STRUCTURAL_FORM_INSIGHT),
      style: "margin:0 0 6px;font-size:var(--lux-fs-xs, 0.8rem);font-style:italic;opacity:0.9",
    }),
  );
  host.appendChild(
    el("p", {
      cls: "vlink-why",
      dataset: { optFace: "1" },
      text: formatReuseLine(),
      style: "margin:0 0 4px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;color:var(--lux-text,#e5e7eb)",
    }),
  );
  host.appendChild(
    el("p", {
      cls: "vlink-why",
      dataset: { heuristicFace: "1" },
      text: tr(FORMED_FORMLESS_HEURISTIC_FACE),
      style: "margin:0 0 8px;font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#9aa1ad)",
    }),
  );

  const streams = summarizeFormedFormlessStreams(model?.streams);
  const fixingAbsent = !streams.fixingOnlyPresent && streams.fixingOnlyReady == null;
  const fixingLabel = fixingAbsent
    ? tr("not available")
    : String(streams.fixingOnlyReady ?? 0);

  const row = el("div", {
    style: "display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 8px",
  });
  row.append(
    lane(tr("Form"), streams.formedFamilies, tr("Object production · STEP")),
    lane(tr("Formless"), streams.formlessKits, tr("Area/surface path · CAD")),
    lane(tr("Fix"), fixingLabel, tr("Fix-only · fittings")),
  );
  host.appendChild(row);

  if (fixingAbsent) {
    const fixGate = el("div", {
      cls: "vlink-why",
      dataset: { fixAbsent: "1" },
      style: "margin:0 0 8px;font-size:var(--lux-fs-xs, 0.8rem)",
    });
    showNextStep(fixGate, { id: "fixing_absent", primary: false });
    host.appendChild(fixGate);
  } else if (streams.fixingOnlyPresent && streams.fixingOnlyReady === 0) {
    const fixZero = el("div", {
      cls: "panel-quick-actions",
      dataset: { fixZeroReady: "1" },
      style: "margin:0 0 8px",
    });
    fixZero.appendChild(
      el("span", {
        text: tr("Fix ready_count is 0 — author placement in RCD (not a success zero)."),
        style: "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#9aa1ad);margin-right:8px",
      }),
    );
    fixZero.appendChild(pathwayButton(tr("Open RCD →"), { id: "rcd" }, { quiet: true }));
    host.appendChild(fixZero);
  }

  if (streams.libraryPresent && streams.unclassified > 0) {
    const unHost = el("div", {
      cls: "vlink-why",
      dataset: { unclassified: String(streams.unclassified) },
      style: "margin:0 0 8px;font-size:var(--lux-fs-xs, 0.8rem)",
    });
    showNextStep(unHost, { id: "unclassified_families", primary: false });
    host.appendChild(unHost);
  }

  const osmLabel = streams.osmPresent ? String(streams.osmCount ?? 0) : tr("not available");
  const csmLabel = streams.osmPresent ? String(streams.csmCount ?? 0) : tr("not available");
  const byOthersLabel = streams.osmPresent
    ? String(streams.byOthersCount ?? 0)
    : tr("not available");
  const bindLine =
    streams.osmPresent && streams.osmUnboundCount != null
      ? ` · ${tr("Bound")}: ${streams.osmBoundCount ?? 0} · ${tr("Unbound")}: ${streams.osmUnboundCount}`
      : "";
  const osmBox = el("div", {
    style:
      "margin:0 0 8px;padding:8px 10px;border:1px solid var(--lux-border,#30343c);" +
      "border-radius:7px;background:var(--lux-bg-1,#16181d)",
  });
  osmBox.dataset.osmGlance = "1";
  osmBox.append(
    el("div", {
      text: tr("Sourcing — OSM · CSM · By others"),
      style: "font-size:var(--lux-fs-xs, 0.8rem);text-transform:uppercase;color:var(--lux-text-muted,#9aa1ad)",
    }),
    el("strong", {
      text: `${tr("OSM")}: ${osmLabel} · ${tr("CSM")}: ${csmLabel} · ${tr("By others")}: ${byOthersLabel}${bindLine}`,
      style: "display:block;font-size:var(--lux-fs-sm, 0.875rem);margin-top:3px;color:var(--lux-text,#e5e7eb)",
    }),
    el("div", {
      text: tr(OSM_ONE_LINER),
      style: "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#9aa1ad);margin-top:4px;line-height:1.35",
    }),
  );
  host.appendChild(osmBox);
  if (!streams.osmPresent) {
    const osmGate = el("div", {
      cls: "vlink-why",
      style: "margin:0 0 8px;font-size:var(--lux-fs-xs, 0.8rem)",
    });
    showNextStep(osmGate, { id: "no_scope_yet", primary: false });
    host.appendChild(osmGate);
  } else if (streams.osmUnboundCount > 0) {
    const osmUnbound = el("div", {
      cls: "vlink-why",
      dataset: { osmUnbound: String(streams.osmUnboundCount) },
      style: "margin:0 0 8px;font-size:var(--lux-fs-xs, 0.8rem)",
    });
    showNextStep(osmUnbound, { id: "osm_unbound", primary: false });
    host.appendChild(osmUnbound);
  }

  const osmBindHost = el("div", {
    dataset: { osmBindHost: "1" },
    style: "margin:0 0 8px",
  });
  host.appendChild(osmBindHost);
  void mountOsmBindControl(osmBindHost, {
    assemblyMasterlist: model?.assemblyMasterlist,
    getPrefix: typeof model?.getPrefix === "function" ? model.getPrefix : undefined,
    gatewayFetch: model?.gatewayFetch,
    listOsmRows: model?.listOsmRows,
    osmRows: model?.osmRows,
    scopeMatrixCsv: model?.scopeMatrixCsv,
    onBound: model?.onOsmBound,
  });

  // Project masterlist after OSM glance — Form · Formless · Fix rows (ID + MEP).
  // Always painted (even when Pattern is not green) so coverage stays visible.
  const masterHost = el("div", { style: "margin:4px 0 8px" });
  renderAssemblyMasterlist(masterHost, model?.assemblyMasterlist, {
    bidOpened: Boolean(model?.bidOpened),
    activeBidId: model?.activeBidId || model?.activeBid?.bid_id || null,
  });
  host.appendChild(masterHost);

  if (!model?.patternGreen) {
    const patternGate = el("div", {
      cls: "vlink-why",
      style: "margin:0 0 8px",
    });
    const fffProgress = readFffProgress(resolveActiveBidPrefix(model?.getPrefix));
    if (fffProgress?.rows > 0) {
      patternGate.dataset.patternFff = "1";
      patternGate.appendChild(el("p", { cls: "ds-fff-pattern-line", text: fffProgressLine(fffProgress), style: "margin:0 0 6px" }));
      patternGate.appendChild(pathwayButton(tr("Open Decision Space →"), { id: "decision_space" }, { primary: true }));
    } else {
      showNextStep(patternGate, { id: "need_pattern_green" });
    }
    host.appendChild(patternGate);
    return;
  }

  if (!streams.libraryPresent) {
    const libGate = el("div", {
      cls: "vlink-why",
      style: "margin:0 0 8px",
    });
    showNextStep(libGate, { id: "no_library_yet" });
    host.appendChild(libGate);
  }

  const spatialHost = el("div", { style: "margin:6px 0 0" });
  renderFormlessSpatialAid(spatialHost, { compact: true, dashboard: true });
  host.appendChild(spatialHost);
}
