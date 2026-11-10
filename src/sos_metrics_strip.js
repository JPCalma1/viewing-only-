/**
 * Live SOS signal strip — max UX: glance = Baseline·Parts·Pattern until green;
 * after pattern green, glance = climb + current rung. Expand = full ladder.
 */

import {
  SOS_LADDER,
  SOS_ONE_LINER,
  SOS_UPSTREAM_ONE_LINER,
  ONM_ONE_LINER,
  isSosPatternGreen,
} from "./sos_doctrine.js";
import {
  firstActionableSosRung,
  pathwayForSosRungId,
  sosClimbProgress,
} from "./sos_climb.js";
import { mountSosFullLadderStrip, mountSosUpstreamStrip } from "./sos_upstream_ux.js";
import { pathwayButton } from "./pathway_button.js";
import { plainSosStatus } from "./runtime_plain_labels.js";
import { mountSosRungLegend } from "./sos_comprehension.js";
import { tr } from "./i18n.js";
import * as eventBus from "./event_bus.js";

// Re-export climb primitives so existing imports keep working.
export { firstActionableSosRung, pathwayForSosRungId, sosClimbProgress };

const STYLE_ID = "luxon-sos-metrics-strip-styles";

function ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .sos-metrics-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
      margin: 4px 0 10px;
      padding: 8px 10px;
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #9aa0a6;
      border: 1px solid #2a3140;
      border-radius: 6px;
      background: rgba(24, 28, 36, 0.65);
    }
    .sos-metrics-glance {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
      flex: 1 1 auto;
    }
    .sos-metrics-hint {
      flex: 1 1 100%;
      font-size: var(--lux-fs-xs, 0.8rem);
      line-height: 1.4;
      color: #7a818c;
      margin: 0 0 4px;
    }
    .sos-metrics-ladder {
      flex: 1 1 100%;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
      margin-top: 2px;
      padding-top: 6px;
      border-top: 1px solid #2a3140;
    }
    .sos-metrics-ladder[hidden] { display: none !important; }
    .sos-metrics-onm {
      border-style: dashed;
      border-color: #4a6fa5;
      color: #9ecbff;
    }
    .sos-metrics-finish {
      border-style: dashed;
      border-color: #6b5a3a;
      color: #e0c090;
    }
  `;
  doc.head.appendChild(style);
}

function paintMetricsPill(node, extra = "") {
  node.setAttribute("class", extra ? `luxon-pill ${extra}` : "luxon-pill");
}

function openPathway(path) {
  try {
    eventBus.publish?.("request:open_panel", { id: path.id });
  } catch {
    /* pathway is best-effort */
  }
}

/**
 * Rich chip tooltip: meaning + status + optional notes + pathway.
 * @param {{ label: string, short: string, id: string }} step
 * @param {{ status?: string, notes?: string }|undefined} row
 * @param {{ id: string, label: string }} path
 * @param {boolean} isCurrent
 */
export function sosChipTooltip(step, row, path, isCurrent) {
  const st = String(row?.status || "unknown").toLowerCase();
  const plain = plainSosStatus(st);
  const notes = String(row?.notes || "").trim();
  const lines = [
    `${step.label} — ${plain}${st !== plain ? ` (${st})` : ""}`,
    step.short,
  ];
  if (notes) lines.push(notes.slice(0, 140));
  if (isCurrent) lines.push(`Next: ${path.label}`);
  else lines.push(`Open: ${path.label}`);
  return lines.join("\n");
}

/**
 * Face text for a rung chip — current blockers get a fix hint.
 * @param {number} idx
 * @param {string} id
 * @param {string} status
 * @param {boolean} isCurrent
 * @param {{ label: string }} path
 */
function chipFace(idx, id, status, isCurrent, path) {
  const base = `${idx + 1} ${shortLabel(id)}`;
  if (!isCurrent) return base;
  if (status === "fail" || status === "warning") {
    const fix = path.label.replace(/^Open\s+/i, "").replace(/\s*→\s*$/, "");
    return `${base} · ${fix}`;
  }
  return base;
}

/**
 * @param {HTMLElement} parent
 * @param {{
 *   rungs?: Record<string, {status?: string, notes?: string}>,
 *   onmBridge?: { value?: string, notes?: string }|null,
 *   finishKinds?: { kinds?: string[], value?: string }|null,
 *   document?: Document,
 *   live?: boolean,
 *   snapshotId?: string|null,
 *   rcd?: { present?: boolean, approvalStatus?: string, status?: string }|null,
 * }} [opts]
 * @returns {HTMLElement|null}
 */
export function mountSosMetricsStrip(parent, opts = {}) {
  if (!parent) return null;
  const doc = opts.document || parent.ownerDocument || document;
  ensureStyles(doc);
  const rungs = opts.rungs && typeof opts.rungs === "object" ? opts.rungs : {};
  const onmVal = String(opts.onmBridge?.value || "").trim();
  const kinds = Array.isArray(opts.finishKinds?.kinds)
    ? opts.finishKinds.kinds.filter(Boolean)
    : [];
  const actionable = firstActionableSosRung(rungs);
  const live = opts.live !== false;
  const snapshotId = String(opts.snapshotId || "").trim();
  const sosLadder = { rungs, status: actionable ? actionable.status : "pass" };
  const patternGreen = isSosPatternGreen(sosLadder);

  const strip = doc.createElement("div");
  strip.className = "sos-metrics-strip";
  strip.dataset.sosMetricsStrip = "";
  strip.setAttribute(
    "aria-label",
    live ? tr("Live SOS signal") : tr("SOS ladder (ASG)"),
  );

  const glance = doc.createElement("div");
  glance.className = "sos-metrics-glance";
  glance.dataset.sosGlance = "1";
  strip.appendChild(glance);

  const climb = sosClimbProgress(sosLadder);

  // Max UX: until pattern is green, glance is only Baseline · Parts · Pattern.
  if (!patternGreen) {
    mountSosUpstreamStrip(glance, {
      document: doc,
      sosLadder,
      rcd: opts.rcd,
      showHint: true,
    });
  } else if (live) {
    const climbEl = doc.createElement("span");
    paintMetricsPill(climbEl);
    climbEl.dataset.sosClimb = "1";
    climbEl.dataset.status = climb.complete
      ? "pass"
      : climb.blocked
        ? "warning"
        : "na";
    climbEl.textContent = climb.climbLine;
    climbEl.title = tr(
      "Autocomplete climbs SOS ①→⑤ — first fail, then warning.",
    );
    if (climb.pathway) {
      climbEl.dataset.clickable = "1";
      climbEl.addEventListener("click", () => openPathway(climb.pathway));
    }
    glance.appendChild(climbEl);
    if (snapshotId) {
      const snapEl = doc.createElement("span");
      paintMetricsPill(snapEl);
      snapEl.dataset.sosSnapshot = "1";
      snapEl.dataset.clickable = "1";
      snapEl.textContent = `▶ ${snapshotId}`;
      snapEl.title = tr("Open Versions — snapshot this SOS signal scores");
      snapEl.addEventListener("click", () => openPathway({ id: "versions" }));
      glance.appendChild(snapEl);
    }
    // Every rung visible after Pattern green (muted mid/downstream).
    mountSosFullLadderStrip(glance, {
      document: doc,
      sosLadder,
      currentId: climb.current?.id || actionable?.id || null,
    });
  }

  const ladder = doc.createElement("div");
  ladder.className = "sos-metrics-ladder";
  ladder.dataset.sosLadderExpand = "1";
  ladder.hidden = true;

  const hint = doc.createElement("div");
  hint.className = "sos-metrics-hint";
  hint.textContent = tr(patternGreen ? SOS_ONE_LINER : SOS_UPSTREAM_ONE_LINER);
  ladder.appendChild(hint);

  if (!Object.keys(rungs).length) {
    if (patternGreen) {
      const empty = doc.createElement("span");
      paintMetricsPill(empty);
      empty.dataset.status = "na";
      empty.textContent = tr("No SOS evidence yet");
      empty.title = tr(
        "No SOS evidence yet — publish a bid with STEP / parts / RCD rows.",
      );
      glance.appendChild(empty);
      // No dead ends: say what feeds the ladder and carry the click.
      const emptyLine = doc.createElement("div");
      emptyLine.className = "sos-metrics-hint";
      emptyLine.textContent = tr(
        "No SOS evidence yet — publish a bid with STEP / parts / RCD rows.",
      );
      glance.appendChild(emptyLine);
      glance.appendChild(
        pathwayButton(
          tr("Request reprocess / Open a bid in Versions →"),
          { id: "versions" },
          { document: doc },
        ),
      );
    }
    mountSosRungLegend(strip, {
      document: doc,
      rungs,
      currentId: actionable?.id || null,
      expandHosts: [ladder],
      patternGreen,
      oneLiner: patternGreen ? SOS_ONE_LINER : SOS_UPSTREAM_ONE_LINER,
    });
    strip.appendChild(ladder);
    parent.appendChild(strip);
    return strip;
  }

  // After pattern green: glance current actionable rung (mid/downstream climb).
  if (patternGreen && actionable) {
    const idx = SOS_LADDER.findIndex((s) => s.id === actionable.id);
    const step = SOS_LADDER[idx];
    const row = rungs[step.id];
    const st = String(row?.status || "unknown").toLowerCase();
    const path = pathwayForSosRungId(step.id);
    const chip = doc.createElement("span");
    paintMetricsPill(chip);
    chip.dataset.status = st;
    chip.dataset.rung = step.id;
    chip.dataset.current = "1";
    chip.dataset.clickable = "1";
    chip.title = sosChipTooltip(step, row, path, true);
    chip.textContent = chipFace(idx, step.id, st, true, path);
    chip.addEventListener("click", () => openPathway(path));
    glance.appendChild(chip);
  }

  // Expand: full ladder + ★ ONM + finish kinds.
  SOS_LADDER.forEach((step, idx) => {
    if (step.id === "pattern_family" && kinds.length) {
      const tex = doc.createElement("span");
      paintMetricsPill(tex, "sos-metrics-finish");
      tex.title = [
        tr("Finish kinds (house texture / hotel area)"),
        tr("Finish kinds (texture) — ride ② + ONM, not a sixth SOS rung"),
        kinds.join(", "),
      ].join("\n");
      tex.textContent = `Tx ${kinds.slice(0, 3).join("/")}${kinds.length > 3 ? "…" : ""}`;
      ladder.appendChild(tex);
    }
    if (step.id === "compound_step") {
      const onm = doc.createElement("span");
      paintMetricsPill(onm, "sos-metrics-onm");
      onm.title = [
        ONM_ONE_LINER,
        tr("ONM bridge (②→③) — not a sixth SOS rung"),
        onmVal ? `Status: ${onmVal}` : "",
        String(opts.onmBridge?.notes || "").trim(),
      ]
        .filter(Boolean)
        .join("\n");
      onm.textContent = onmVal ? `★ ONM=${onmVal}` : "★ ONM";
      onm.dataset.clickable = "1";
      // Hard gate: ONM chip opens Loop Monitor until pattern is green.
      onm.addEventListener("click", () =>
        openPathway({ id: patternGreen ? "onm" : "loop_monitor" }),
      );
      if (!patternGreen) {
        onm.title = [
          tr("Finish Pattern first. ONM stays silent unless a family is owed."),
          ONM_ONE_LINER,
        ].join("\n");
      }
      ladder.appendChild(onm);
    }
    const row = rungs[step.id];
    const st = String(row?.status || "unknown").toLowerCase();
    const chip = doc.createElement("span");
    paintMetricsPill(chip);
    chip.dataset.status = st;
    chip.dataset.rung = step.id;
    const path = pathwayForSosRungId(step.id);
    const isCurrent = Boolean(actionable && actionable.id === step.id);
    if (isCurrent) chip.dataset.current = "1";
    chip.dataset.clickable = "1";
    chip.title = sosChipTooltip(step, row, path, isCurrent);
    chip.textContent = chipFace(idx, step.id, st, isCurrent, path);
    chip.addEventListener("click", () => openPathway(path));
    ladder.appendChild(chip);
  });

  strip.appendChild(ladder);
  mountSosRungLegend(strip, {
    document: doc,
    rungs,
    currentId: actionable?.id || null,
    expandHosts: [ladder],
    patternGreen,
    oneLiner: patternGreen ? SOS_ONE_LINER : SOS_UPSTREAM_ONE_LINER,
  });
  parent.appendChild(strip);
  return strip;
}

/** @param {string} id */
function shortLabel(id) {
  switch (id) {
    case "parts":
      return "Parts";
    case "pattern_family":
      return "Family";
    case "compound_step":
      return "Compound";
    case "rcd_site_instances":
      return "Sites";
    case "production":
      return "Prod";
    default:
      return id;
  }
}
