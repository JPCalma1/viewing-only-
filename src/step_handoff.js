/**
 * Sealed STEP hand-off path (SOS → Issue) — one story, no gaps.
 *
 * Design in STEP library → inspect via Outputs Download → release via
 * Deliverables (Approve → Withdraw signed URLs). Help, Issue card, and the
 * three panels import this so copy cannot drift.
 */

import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";

/** @typedef {"components"|"outputs"|"withdraw"} StepHandoffStageId */

/**
 * Frozen ladder for UI strips / Help / empty states.
 * @type {ReadonlyArray<{ id: StepHandoffStageId, panelId: string, labelKey: string, roleKey: string }>}
 */
export const STEP_HANDOFF_STAGES = Object.freeze([
  Object.freeze({
    id: "components",
    panelId: "components",
    labelKey: "Open STEP library →",
    roleKey: "Design compound STEP",
  }),
  Object.freeze({
    id: "outputs",
    panelId: "outputs",
    labelKey: "Open Outputs →",
    roleKey: "Download to inspect",
  }),
  Object.freeze({
    id: "withdraw",
    panelId: "withdraw",
    labelKey: "Open Deliverables →",
    roleKey: "Approve → Withdraw (fab URLs)",
  }),
]);

/** One line — Help, subtitles, Issue card. */
export const STEP_HANDOFF_ONE_LINER =
  "STEP hand-off: STEP library (design) → Outputs Download (inspect) → Deliverables Approve → Withdraw (fab signed URLs).";

/**
 * @param {StepHandoffStageId} [current]
 * @returns {string}
 */
export function stepHandoffBlurb(current) {
  const base = tr(STEP_HANDOFF_ONE_LINER);
  if (!current) return base;
  const stage = STEP_HANDOFF_STAGES.find((s) => s.id === current);
  if (!stage) return base;
  return `${base} ${tr("You are here")}: ${tr(stage.roleKey)}.`;
}

const STYLE_ID = "luxon-step-handoff-styles";

function ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .step-handoff-strip {
      margin: 6px 0 10px;
      padding: 8px 10px;
      border: 1px solid #3a4250;
      border-radius: 8px;
      background: #1b1e25;
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #c9d1d9;
    }
    .step-handoff-blurb { color: #9aa0a6; margin: 0 0 6px; line-height: 1.4; }
    .step-handoff-paths { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .step-handoff-here {
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #e8eaed;
      border: 1px solid #4a6fa5;
      border-radius: 6px;
      padding: 3px 8px;
      background: #243044;
    }
  `;
  doc.head.appendChild(style);
}

/**
 * Pathway strip — current stage is labeled, others are buttons (no dead end).
 * @param {HTMLElement} parent
 * @param {{ current?: StepHandoffStageId, document?: Document }} [opts]
 * @returns {HTMLElement|null}
 */
export function mountStepHandoffStrip(parent, opts = {}) {
  if (!parent) return null;
  const doc = opts.document || parent.ownerDocument || document;
  ensureStyles(doc);
  const current = opts.current || null;

  const strip = doc.createElement("div");
  strip.className = "step-handoff-strip";
  strip.dataset.stepHandoff = current || "all";

  const blurb = doc.createElement("p");
  blurb.className = "step-handoff-blurb";
  blurb.textContent = stepHandoffBlurb(current || undefined);
  strip.appendChild(blurb);

  const paths = doc.createElement("div");
  paths.className = "step-handoff-paths";
  for (const stage of STEP_HANDOFF_STAGES) {
    if (stage.id === current) {
      const here = doc.createElement("span");
      here.className = "step-handoff-here";
      here.textContent = `${tr("You are here")}: ${tr(stage.roleKey)}`;
      paths.appendChild(here);
    } else {
      paths.appendChild(pathwayButton(tr(stage.labelKey), { id: stage.panelId }));
    }
  }
  strip.appendChild(paths);
  parent.appendChild(strip);
  return strip;
}
