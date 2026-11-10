/**
 * M5 — Hand over: Withdraw against as-built glance; send-back is a
 * server receipt; download is this device only. Never plant live Bind.
 * Not on the entry graph — I-01 and tests import this leaf.
 */

import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";

export const HANDOVER_NEXT_LABEL = "Open Withdraw →";
export const HANDOVER_DOWNLOAD_LINE =
  "Download is this device only — not a server receipt. Send to SharePoint waits until the Return library is set.";

export function handoverWhere(ctx) {
  const raw = ctx && typeof ctx === "object" ? ctx : {};
  const glance = String(raw.asBuiltGlance || "").trim();
  const receipt = String(raw.sendBackReceipt || "").trim();
  const plantedBind = Boolean(raw.plantLiveBind);
  return {
    mission: "hand_over",
    approve: glance ? "as_built_glance" : "honest_block",
    as_built: glance || "unread",
    send_back: receipt ? "server_receipt" : "honest_block",
    receipt: receipt || "unread",
    download: "this_device",
    plant_bind: plantedBind ? "fail" : "never",
    nextPanel: "withdraw",
  };
}

export function attachHandoverMint(host, ctx, opts = {}) {
  const doc = opts.document || host?.ownerDocument;
  if (!host || !doc) return null;
  const bits = handoverWhere(ctx);
  let chip = host.querySelector("[data-role='tuesday-handover-mint']");
  if (!chip) {
    chip = doc.createElement("div");
    chip.setAttribute("data-role", "tuesday-handover-mint");
    host.appendChild(chip);
  }
  chip.setAttribute("data-mission", bits.mission);
  chip.setAttribute("data-handover-approve", bits.approve);
  chip.setAttribute("data-handover-as-built", bits.as_built);
  chip.setAttribute("data-handover-send-back", bits.send_back);
  chip.setAttribute("data-handover-receipt", bits.receipt);
  chip.setAttribute("data-handover-download", bits.download);
  chip.setAttribute("data-handover-plant-bind", bits.plant_bind);
  chip.setAttribute("title", `${tr(HANDOVER_NEXT_LABEL)} · ${tr(HANDOVER_DOWNLOAD_LINE)}`);
  chip.replaceChildren();
  const btn = pathwayButton(HANDOVER_NEXT_LABEL, { id: bits.nextPanel }, { document: doc, next: true });
  if (btn) chip.appendChild(btn);
  return chip;
}

export default { handoverWhere, attachHandoverMint };
