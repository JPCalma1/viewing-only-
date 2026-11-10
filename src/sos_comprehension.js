/**
 * Comprehension strategies around the SOS path signal.
 * Progressive disclosure: glance stays SOS climb; expand teaches why + map.
 */

import {
  SOS_LADDER,
  SOS_ONE_LINER,
  SOS_UPSTREAM_ONE_LINER,
  ONM_BRIDGE,
  ONM_AGGREGATION_FACE,
  isSosPatternGreen,
} from "./sos_doctrine.js";
import { pathwayForSosRungId } from "./sos_climb.js";
import { plainSosStatus, pathwayLabelForPanelId } from "./runtime_plain_labels.js";
import { tr } from "./i18n.js";
import * as eventBus from "./event_bus.js";

/** Why SOS exists — one sentence for strip / primer / waiting detail. */
export const SOS_WHY =
  "SOS is the Interior DFMA mint / fit-out order (ID + MEP on envelopes), not the platform OC grammar: clear RCD¹, parts, and pattern family first — aggregation comes after the pattern is green.";

/** Color / status key for the expand legend. */
export const SOS_STATUS_LEGEND = Object.freeze([
  Object.freeze({ status: "pass", label: "pass — evidence present" }),
  Object.freeze({ status: "warning", label: "needs attention" }),
  Object.freeze({ status: "fail", label: "blocked — do this next" }),
  Object.freeze({ status: "na", label: "no evidence yet" }),
]);

/**
 * Plain rung name for waiting chip (no "3· " prefix noise).
 * @param {string|null|undefined} rungId
 * @returns {string}
 */
export function plainSosRungName(rungId) {
  const id = String(rungId || "").trim();
  const step = SOS_LADDER.find((s) => s.id === id);
  return step ? step.label : id || "SOS rung";
}

/**
 * Waiting/Next face: action-first, not jargon echo of climbLine.
 * @param {{
 *   climbLine?: string,
 *   current?: { id?: string, label?: string }|null,
 *   pathway?: { id?: string, label?: string }|null,
 *   complete?: boolean,
 *   blocked?: boolean,
 * }} climb
 * @returns {string}
 */
export function plainSosWaitingFace(climb) {
  if (!climb || typeof climb !== "object") return "";
  if (climb.complete) {
    // Honest Quiet: never "issue when ready", never an invented Withdraw hop.
    return "SOS complete — that's the end. Yellow stays mute.";
  }
  const rungId = String(climb.current?.id || "").trim();
  const pathId = climb.pathway?.id;
  const path = pathId ? pathwayLabelForPanelId(pathId) : "";
  // ② Pattern family → Loop Monitor face (not ONM). ③ Compound → aggregation plan.
  if (rungId === "compound_step") {
    return path
      ? `Next (SOS): ${ONM_AGGREGATION_FACE} — ${path}`
      : `Next (SOS): ${ONM_AGGREGATION_FACE}`;
  }
  if (rungId === "pattern_family") {
    return path
      ? `Next (SOS): Pattern family — ${path}`
      : "Next (SOS): Pattern family — Loop Monitor";
  }
  const rung =
    plainSosRungName(rungId) ||
    String(climb.current?.label || "").replace(/^\d+·\s*/, "");
  if (rung && path) return `Next (SOS): ${rung} — ${path}`;
  if (rung) return `Next (SOS): ${rung}`;
  return String(climb.climbLine || "Next (SOS)").trim();
}

/**
 * Detail line: why + notes (progressive disclosure under the face).
 * @param {{ current?: { id?: string }|null, climbLine?: string }} climb
 * @param {string} [notes]
 * @returns {string}
 */
export function plainSosWaitingDetail(climb, notes = "") {
  const n = String(notes || "").trim();
  const why = SOS_WHY;
  if (n) return `${n} — ${why}`;
  const rung = plainSosRungName(climb?.current?.id);
  if (rung) return `Clear ${rung} on the fit-out order. ${why}`;
  return why;
}

const STYLE_ID = "luxon-sos-rung-legend-styles";

function ensureLegendStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .sos-rung-legend {
      flex: 1 1 100%;
      margin-top: 4px;
      padding: 6px 8px;
      border-top: 1px dashed #2a3140;
      font-size: var(--lux-fs-xs, 0.8rem);
      line-height: 1.4;
      color: #9aa1ad;
    }
    .sos-rung-legend__why { margin: 0 0 6px; color: #b9c1cc; }
    .sos-rung-legend__map { margin: 0 0 6px; padding-left: 1.1em; }
    .sos-rung-legend__map li { margin: 2px 0; }
    .sos-rung-legend__map button {
      background: none; border: none; color: #9ecbff; cursor: pointer;
      padding: 0; font: inherit; text-decoration: underline;
    }
    .sos-rung-legend__key { margin: 0; font-size: var(--lux-fs-xs, 0.8rem); color: #7a818c; }
    .sos-rung-legend__toggle {
      border: 1px solid #3a4250; border-radius: 4px; padding: 2px 8px;
      background: #1b1e25; color: #9ecbff; font: inherit; cursor: pointer;
      margin-left: 2px;
    }
    .sos-rung-legend__oneliner {
      margin: 0 0 6px; font-size: var(--lux-fs-xs, 0.8rem); line-height: 1.4; color: #7a818c;
    }
  `;
  doc.head.appendChild(style);
}

/**
 * "What is this?" toggle + expandable rung map for the Live SOS strip.
 * Clarity climb: glance stays outside; expandHosts + legend open together.
 * @param {HTMLElement} stripHost  the .sos-metrics-strip element
 * @param {{
 *   document?: Document,
 *   rungs?: Record<string, {status?: string, notes?: string}>,
 *   currentId?: string|null,
 *   expandHosts?: HTMLElement[],
 *   oneLiner?: string,
 * }} [opts]
 * @returns {() => void}
 */
export function mountSosRungLegend(stripHost, opts = {}) {
  if (!stripHost) return () => {};
  const doc = opts.document || stripHost.ownerDocument || document;
  ensureLegendStyles(doc);
  const expandHosts = Array.isArray(opts.expandHosts)
    ? opts.expandHosts.filter(Boolean)
    : [];

  const toggle = doc.createElement("button");
  toggle.type = "button";
  toggle.className = "sos-rung-legend__toggle";
  toggle.dataset.sosLegendToggle = "1";
  toggle.textContent = tr("What is this?");
  toggle.title = tr("SOS = Interior DFMA mint / fit-out order — not the whole OC grammar. Expand the rung map");
  // Keep toggle on the glance row when present.
  const glance = stripHost.querySelector?.("[data-sos-glance]");
  if (glance) glance.appendChild(toggle);
  else stripHost.appendChild(toggle);

  const panel = doc.createElement("div");
  panel.className = "sos-rung-legend";
  panel.hidden = true;
  panel.dataset.sosLegend = "1";

  const why = doc.createElement("p");
  why.className = "sos-rung-legend__why";
  why.textContent = tr(SOS_WHY);
  panel.appendChild(why);

  const oneLiner = String(opts.oneLiner || SOS_ONE_LINER).trim();
  if (oneLiner) {
    const line = doc.createElement("p");
    line.className = "sos-rung-legend__oneliner";
    line.textContent = tr(oneLiner);
    panel.appendChild(line);
  }

  const map = doc.createElement("ol");
  map.className = "sos-rung-legend__map";
  const rungs = opts.rungs && typeof opts.rungs === "object" ? opts.rungs : {};
  SOS_LADDER.forEach((step, i) => {
    const li = doc.createElement("li");
    const st = String(rungs[step.id]?.status || "na").toLowerCase();
    const path = pathwayForSosRungId(step.id);
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.textContent = `${i + 1}. ${step.label}`;
    btn.title = `${step.short}\n${pathwayLabelForPanelId(path.id)}`;
    if (opts.currentId === step.id) btn.style.fontWeight = "700";
    btn.addEventListener("click", () => {
      try {
        eventBus.publish("request:open_panel", { id: path.id });
      } catch {
        /* best-effort */
      }
    });
    const status = doc.createElement("span");
    status.textContent = ` — ${plainSosStatus(st)}`;
    status.style.opacity = "0.85";
    li.append(btn, status);
    map.appendChild(li);
    if (step.id === "pattern_family") {
      const onm = doc.createElement("li");
      onm.style.listStyle = "none";
      onm.style.marginLeft = "-0.2em";
      const onmBtn = doc.createElement("button");
      onmBtn.type = "button";
      const patternGreen =
        opts.patternGreen === true ||
        isSosPatternGreen({ rungs: opts.rungs });
      onmBtn.textContent = patternGreen
        ? `★ Aggregation plan / ONM (②→③) — ${tr("not a scored rung")}`
        : tr("★ ONM — silent unless a family is owed — open Loop Monitor");
      onmBtn.title = patternGreen
        ? ONM_BRIDGE
        : tr(SOS_UPSTREAM_ONE_LINER);
      onmBtn.addEventListener("click", () => {
        try {
          eventBus.publish("request:open_panel", {
            id: patternGreen ? "onm" : "loop_monitor",
          });
        } catch {
          /* best-effort */
        }
      });
      onm.appendChild(onmBtn);
      map.appendChild(onm);
    }
  });
  panel.appendChild(map);

  const key = doc.createElement("p");
  key.className = "sos-rung-legend__key";
  key.textContent = SOS_STATUS_LEGEND.map((s) => s.label).join(" · ");
  panel.appendChild(key);

  stripHost.appendChild(panel);

  const setExpanded = (open) => {
    panel.hidden = !open;
    for (const host of expandHosts) host.hidden = !open;
    toggle.textContent = open ? tr("Hide SOS map") : tr("What is this?");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  };
  const onToggle = () => setExpanded(panel.hidden);
  toggle.setAttribute("aria-expanded", "false");
  toggle.addEventListener("click", onToggle);

  return () => {
    toggle.removeEventListener("click", onToggle);
    toggle.remove();
    panel.remove();
  };
}
