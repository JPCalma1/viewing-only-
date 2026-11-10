/**
 * M2 — Evidence in: files_arrived / dry yield; outputs are this walk;
 * public_door / scored honest_block when quarantine / climb is absent.
 * Never a painted zero. Not on the entry graph — I-01 and tests import this leaf.
 */

import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";

export const EVIDENCE_NEXT_LABEL = "Open Outputs →";

function _names(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    const name = String(
      (item && typeof item === "object" && (item.name || item.itemId)) || item || "",
    ).trim();
    if (name) out.push(name);
  }
  return out;
}

export function evidenceWhere(ctx) {
  const raw = ctx && typeof ctx === "object" ? ctx : {};
  const trigger = String(raw.trigger || "").trim();
  const land = trigger === "files_arrived" ? "files_arrived" : "";
  const yieldPresent = Boolean(raw.dryYieldPresent);
  const leftoverRaw = raw.leftover;
  const leftoverN = Number(leftoverRaw);
  const leftover =
    yieldPresent && Number.isFinite(leftoverN) && leftoverN > 0 ? leftoverN : "";
  const outputs = _names(raw.outputs);
  const quarantine = Boolean(raw.quarantine);
  const climbAsked = Boolean(raw.climbAsked);
  return {
    mission: "evidence_in",
    land: land || "unread",
    dry_yield: yieldPresent ? "present" : "absent",
    leftover,
    outputs,
    public_door: quarantine ? "quarantine" : "honest_block",
    scored: climbAsked ? "asked" : "honest_block",
    nextPanel: "outputs",
  };
}

export function attachEvidenceMint(host, ctx, opts = {}) {
  const doc = opts.document || host?.ownerDocument;
  if (!host || !doc) return null;
  const bits = evidenceWhere(ctx);
  let chip = host.querySelector("[data-role='tuesday-evidence-mint']");
  if (!chip) {
    chip = doc.createElement("div");
    chip.setAttribute("data-role", "tuesday-evidence-mint");
    host.appendChild(chip);
  }
  chip.setAttribute("data-mission", bits.mission);
  chip.setAttribute("data-evidence-land", bits.land);
  chip.setAttribute("data-evidence-dry-yield", bits.dry_yield);
  if (bits.leftover !== "") chip.setAttribute("data-evidence-leftover", String(bits.leftover));
  else chip.removeAttribute("data-evidence-leftover");
  if (bits.outputs.length) chip.setAttribute("data-evidence-outputs", bits.outputs.join(","));
  else chip.removeAttribute("data-evidence-outputs");
  chip.setAttribute("data-evidence-public-door", bits.public_door);
  chip.setAttribute("data-evidence-scored", bits.scored);
  chip.setAttribute("title", `${tr(EVIDENCE_NEXT_LABEL)} · ${bits.land}`);
  chip.replaceChildren();
  const btn = pathwayButton(EVIDENCE_NEXT_LABEL, { id: bits.nextPanel }, { document: doc, next: true });
  if (btn) chip.appendChild(btn);
  return chip;
}

export default { evidenceWhere, attachEvidenceMint };
