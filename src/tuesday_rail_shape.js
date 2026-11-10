/**
 * M3 — Take shape: parts · pattern · rcd show this bid's climb line,
 * or name the honest skip. STEP OCC skip stays skip — never invented parts.
 * Not on the entry graph — I-01 and tests import this leaf.
 */

import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";

export const SHAPE_NEXT_LABEL = "STEP library →";
export const STEP_OCC_SKIP = "STEP: OCC missing → flat reader";

export function shapeWhere(ctx) {
  const raw = ctx && typeof ctx === "object" ? ctx : {};
  const climb = String(raw.climb || "").trim();
  const stepWhy = String(raw.stepWhy || "").trim();
  const occSkip = stepWhy === STEP_OCC_SKIP || Boolean(raw.occSkip);
  const invented = Boolean(raw.inventedStepParts);
  const room = climb ? "climb" : "honest_skip";
  return {
    mission: "take_shape",
    parts: room,
    pattern: room,
    rcd: room,
    climb: climb || "unread",
    step_why: occSkip ? STEP_OCC_SKIP : stepWhy || "unread",
    invented_parts: invented ? "fail" : "none",
    nextPanel: "components",
  };
}

export function attachShapeMint(host, ctx, opts = {}) {
  const doc = opts.document || host?.ownerDocument;
  if (!host || !doc) return null;
  const bits = shapeWhere(ctx);
  let chip = host.querySelector("[data-role='tuesday-shape-mint']");
  if (!chip) {
    chip = doc.createElement("div");
    chip.setAttribute("data-role", "tuesday-shape-mint");
    host.appendChild(chip);
  }
  chip.setAttribute("data-mission", bits.mission);
  chip.setAttribute("data-shape-parts", bits.parts);
  chip.setAttribute("data-shape-pattern", bits.pattern);
  chip.setAttribute("data-shape-rcd", bits.rcd);
  chip.setAttribute("data-shape-climb", bits.climb);
  chip.setAttribute("data-shape-step-why", bits.step_why);
  chip.setAttribute("data-shape-invented-parts", bits.invented_parts);
  chip.setAttribute("title", `${tr(SHAPE_NEXT_LABEL)} · ${bits.step_why}`);
  chip.replaceChildren();
  const btn = pathwayButton(SHAPE_NEXT_LABEL, { id: bits.nextPanel }, { document: doc, next: true });
  if (btn) chip.appendChild(btn);
  return chip;
}

export default { shapeWhere, attachShapeMint };
