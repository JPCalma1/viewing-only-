/**
 * M4 — Decide: interpreter · rationale · confidence on a real proposal
 * from this dry, or honest_block. RFQ/PO is a pathway, never a spend.
 * Process is still not the done clock (E4).
 * Not on the entry graph — I-01 and tests import this leaf.
 */

import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";

export const DECIDE_NEXT_LABEL = "Open Decision Space →";

export function decideWhere(ctx) {
  const raw = ctx && typeof ctx === "object" ? ctx : {};
  const interpreter = String(raw.interpreter || "").trim();
  const rationale = String(raw.rationale || "").trim();
  const confidence = String(raw.confidence || "").trim();
  const fromDry = Boolean(raw.fromDry);
  const processReady = Boolean(raw.processReady);
  const proposal = Boolean(interpreter && fromDry);
  return {
    mission: "decide",
    proposals: proposal ? "this_dry" : "honest_block",
    interpreter: interpreter || "unread",
    rationale: rationale || "unread",
    confidence: confidence || "unscored",
    vendors: "pathway",
    rfq: "pathway",
    spend: "never",
    process_clock: processReady ? "fail" : "dry_is_the_clock",
    nextPanel: "decision_space",
  };
}

export function attachDecideMint(host, ctx, opts = {}) {
  const doc = opts.document || host?.ownerDocument;
  if (!host || !doc) return null;
  const bits = decideWhere(ctx);
  let chip = host.querySelector("[data-role='tuesday-decide-mint']");
  if (!chip) {
    chip = doc.createElement("div");
    chip.setAttribute("data-role", "tuesday-decide-mint");
    host.appendChild(chip);
  }
  chip.setAttribute("data-mission", bits.mission);
  chip.setAttribute("data-decide-proposals", bits.proposals);
  chip.setAttribute("data-decide-interpreter", bits.interpreter);
  chip.setAttribute("data-decide-rationale", bits.rationale);
  chip.setAttribute("data-decide-confidence", bits.confidence);
  chip.setAttribute("data-decide-vendors", bits.vendors);
  chip.setAttribute("data-decide-rfq", bits.rfq);
  chip.setAttribute("data-decide-spend", bits.spend);
  chip.setAttribute("data-decide-process", bits.process_clock);
  chip.setAttribute("title", `${tr(DECIDE_NEXT_LABEL)} · ${bits.proposals}`);
  chip.replaceChildren();
  const btn = pathwayButton(DECIDE_NEXT_LABEL, { id: bits.nextPanel }, { document: doc, next: true });
  if (btn) chip.appendChild(btn);
  return chip;
}

export default { decideWhere, attachDecideMint };
