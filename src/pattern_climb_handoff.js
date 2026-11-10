/**
 * Pattern climb wayfinding — Versions → Loop Monitor → ONM → RCD.
 * Same strip pattern as step_handoff.js; no sixth SOS rung.
 */

import { pathwayButton } from "./pathway_button.js";
import { doThisPathwayLabel } from "./runtime_plain_labels.js";
import { tr } from "./i18n.js";
import { ensureHarnessTypography } from "./harness_typography.js";

export const PATTERN_CLIMB_STAGES = Object.freeze([
  Object.freeze({
    id: "versions",
    panelId: "versions",
    labelKey: "Open in Versions →",
    roleKey: "Open (Parts)",
  }),
  Object.freeze({
    id: "loop_monitor",
    panelId: "loop_monitor",
    labelKey: "Open Loop Monitor →",
    roleKey: "Pattern green",
  }),
  Object.freeze({
    id: "onm",
    panelId: "onm",
    labelKey: "Open ONM →",
    roleKey: "★ ONM — only if a family is owed",
  }),
  Object.freeze({
    id: "rcd",
    panelId: "rcd",
    labelKey: "Open RCD →",
    roleKey: "RCD¹ typical layouts (greens Pattern)",
  }),
  Object.freeze({
    id: "components",
    panelId: "components",
    labelKey: "Open STEP library →",
    roleKey: "STEP library (parts bank)",
  }),
]);

export const PATTERN_CLIMB_ONE_LINER =
  "Pattern climb (map, not GPS): Open in Versions → Loop Monitor (Pattern green). Layers clear FFF WIP on Platform Command (Form · Formless · Fix) — not a twin climb. ONM stays silent unless a family is owed. RCD¹ typical layouts green Pattern — not an access key. Menu lists panels; yellow What's next owns the click.";

const STYLE_ID = "luxon-pattern-climb-styles";

function ensureStyles(doc) {
  if (!doc) return;
  ensureHarnessTypography(doc);
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .pattern-climb-strip {
      margin: 6px 0 10px;
      padding: 8px 10px;
      border: 1px solid #3a4250;
      border-radius: 8px;
      background: #1b1e25;
      color: #c9d1d9;
    }
    .pattern-climb-blurb { margin: 0 0 6px; }
    .pattern-climb-paths { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .pattern-climb-here {
      color: #e8eaed;
      border: 1px solid #c9a227;
      border-radius: 6px;
      padding: 3px 8px;
      background: #3d2e14;
    }
  `;
  doc.head.appendChild(style);
}

/**
 * @param {HTMLElement} parent
 * @param {{ current?: string, document?: Document }} [opts]
 */
export function mountPatternClimbStrip(parent, opts = {}) {
  if (!parent) return null;
  const doc = opts.document || parent.ownerDocument || document;
  ensureStyles(doc);
  const current = opts.current || null;
  const familyOwed = opts.familyOwed === true;

  const strip = doc.createElement("div");
  strip.className = "pattern-climb-strip";
  strip.dataset.patternClimb = current || "all";

  const blurb = doc.createElement("p");
  blurb.className = "pattern-climb-blurb";
  blurb.textContent = tr(PATTERN_CLIMB_ONE_LINER);
  strip.appendChild(blurb);

  const paths = doc.createElement("div");
  paths.className = "pattern-climb-paths";
  const stages = PATTERN_CLIMB_STAGES;
  const curIdx = stages.findIndex((s) => s.id === current);
  const nextStage =
    current === "loop_monitor" && !familyOwed
      ? null
      : curIdx >= 0 && curIdx < stages.length - 1
        ? stages[curIdx + 1]
        : null;
  for (const stage of stages) {
    if (stage.id === current) {
      const here = doc.createElement("span");
      here.className = "pattern-climb-here";
      here.textContent = `${tr("You are here")}: ${tr(stage.roleKey)}`;
      paths.appendChild(here);
      if (current === "loop_monitor" && !familyOwed) {
        paths.appendChild(
          pathwayButton(doThisPathwayLabel("manufacturing"), { id: "manufacturing" }, {
            next: true,
            primary: true,
            document: doc,
          }),
        );
      }
    } else if (nextStage && stage.id === nextStage.id) {
      paths.appendChild(
        pathwayButton(doThisPathwayLabel(stage.panelId), { id: stage.panelId }, {
          next: true,
          primary: true,
          document: doc,
        }),
      );
    } else {
      paths.appendChild(pathwayButton(tr(stage.labelKey), { id: stage.panelId }, { document: doc }));
    }
  }
  strip.appendChild(paths);
  parent.appendChild(strip);
  return strip;
}
