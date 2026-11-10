/**
 * Use-case purpose rail — maps founder promise (intent · scope · schedule ·
 * assemblies · WFH) onto clickable pathways on Platform Command.
 *
 * One job: make the client use case obvious before glance / problems.
 * No invented counts; Approve stays elsewhere.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import {
  FOUNDER_COMMAND_CLOSED_LOOP,
  FOUNDER_CATEGORY_DISRUPTION,
  FOUNDER_CATEGORY_DISRUPTION_FACE,
  FOUNDER_USE_CASE_FACE,
  FOUNDER_USE_CASE_LANES,
  WFH_RUNTIME_ONE_LINER,
  FFF_GRAMMAR_FACE,
  FFF_GRAMMAR_ONE_LINER,
  FFF_LUXON_LAYERS,
  FFF_LUXON_LAYERS_FACE,
  FFF_OFFSITE_SCOPE_FACE,
  FFF_OFFSITE_SCOPE_BRIDGE,
} from "./sos_doctrine.js";

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.style) node.style.cssText = opts.style;
  if (opts.dataset) {
    for (const [k, v] of Object.entries(opts.dataset)) node.dataset[k] = String(v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

/**
 * @param {HTMLElement|null} host
 */
export function renderPlatformUseCaseRail(host) {
  if (!host) return;
  host.replaceChildren();
  host.dataset.platformUseCaseRail = "1";

  host.appendChild(
    el("p", {
      cls: "vlink-why",
      dataset: { useCaseFace: "1" },
      style: "margin:0 0 8px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:700;color:#e8eef8",
      text: tr(FOUNDER_USE_CASE_FACE),
      title: tr(FOUNDER_COMMAND_CLOSED_LOOP),
    }),
  );

  const strip = el("div", {
    cls: "platform-use-case-rail-strip",
    style:
      "display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px;padding:10px;" +
      "border:1px solid #3a4658;border-radius:8px;" +
      "background:linear-gradient(135deg,#1a2230 0%,#161b24 60%)",
  });

  for (const lane of FOUNDER_USE_CASE_LANES) {
    const cell = el("div", {
      cls: "platform-use-case-lane",
      dataset: { useCaseLane: lane.id },
      style:
        "flex:1 1 100px;min-width:96px;padding:8px 10px;" +
        "border:1px solid #3a4658;border-radius:7px;" +
        "background:#222833",
    });
    cell.appendChild(
      el("div", {
        text: tr(lane.label),
        style:
          "font-size:var(--lux-fs-xs, 0.8rem);text-transform:uppercase;letter-spacing:0.05em;font-weight:700;" +
          "color:#8eb4f0",
      }),
    );
    cell.appendChild(
      el("div", {
        text: tr(lane.short),
        style:
          "font-size:var(--lux-fs-xs, 0.8rem);font-weight:650;color:#e8eef8;" +
          "margin:4px 0 8px;line-height:1.3",
      }),
    );
    cell.appendChild(
      lane.panelId === "manufacturing"
        ? el("span", {
            text: tr("Current surface"),
            style: "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#9aa1ad)",
          })
        : pathwayButton(
            lane.pathLabel,
            { id: lane.panelId },
            { document: host.ownerDocument },
          ),
    );
    strip.appendChild(cell);
  }
  host.appendChild(strip);

  const doctrine = el("details", {
    cls: "platform-use-case-doctrine",
    style: "margin:0 0 4px",
  });
  doctrine.append(
    el("summary", {
      text: tr("Why this board"),
      style: "cursor:pointer;font-size:var(--lux-fs-xs, 0.8rem);color:#9ab4d8;font-weight:600",
    }),
    el("p", {
      cls: "vlink-why",
      style: "margin:6px 0 4px;font-size:var(--lux-fs-xs, 0.8rem)",
      text: tr(FOUNDER_COMMAND_CLOSED_LOOP),
    }),
    el("p", {
      cls: "vlink-why",
      style: "margin:0 0 4px;font-size:var(--lux-fs-xs, 0.8rem)",
      text: tr(WFH_RUNTIME_ONE_LINER),
    }),
    el("p", {
      cls: "vlink-why",
      style: "margin:0 0 4px;font-size:var(--lux-fs-xs, 0.8rem)",
      text: tr(FOUNDER_CATEGORY_DISRUPTION_FACE),
      title: tr(FOUNDER_CATEGORY_DISRUPTION),
    }),
    el("p", {
      cls: "vlink-why",
      dataset: { fffGrammar: "1" },
      style: "margin:0 0 4px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;color:#e8eef8",
      text: tr(FFF_GRAMMAR_FACE),
      title: tr(FFF_GRAMMAR_ONE_LINER),
    }),
    el("p", {
      cls: "vlink-why",
      dataset: { fffOffsiteScope: "1" },
      style: "margin:0 0 4px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;color:#e8eef8",
      text: tr(FFF_OFFSITE_SCOPE_FACE),
      title: tr(FFF_OFFSITE_SCOPE_BRIDGE),
    }),
    el("p", {
      cls: "vlink-why",
      dataset: { fffLuxonLayers: "1" },
      style: "margin:0 0 6px;font-size:var(--lux-fs-xs, 0.8rem)",
      text: tr(FFF_LUXON_LAYERS_FACE),
    }),
  );
  const layerList = el("div", {
    cls: "platform-fff-luxon-layers",
    style: "margin:0 0 2px;font-size:var(--lux-fs-xs, 0.8rem);color:#9aa1ad;line-height:1.4",
  });
  for (const layer of FFF_LUXON_LAYERS) {
    layerList.appendChild(
      el("div", {
        dataset: { fffLayer: layer.id },
        text: `${tr(layer.role)} → ${tr(layer.luxon)}`,
      }),
    );
  }
  doctrine.appendChild(layerList);
  host.appendChild(doctrine);
}
