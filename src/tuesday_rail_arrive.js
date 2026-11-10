/**
 * M1 — Arrive door + open_bid. I-01 names where you are and that a live
 * bid (or honest door) is open. Continuity never silent.
 * Not on the entry graph — I-01 and tests import this leaf.
 */

import { arrivalReaderLine } from "./arrival_reader.js";
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";

export const ARRIVE_NEXT_LABEL = "Open a bid — Versions →";
export const ARRIVE_BIND_LABEL = "Bind a library →";
export const ARRIVE_SWITCH_LABEL = "Switch in Versions →";

export function arriveWhere(ctx) {
  const raw = ctx && typeof ctx === "object" ? ctx : {};
  const prefix = String(raw.prefix || raw.keyPrefix || "").trim();
  const live = Boolean(prefix);
  return {
    mission: "arrive",
    door: "chat",
    open_bid: "versions",
    where: live ? "live_bid" : "honest_door",
    continuity: "never_silent",
    prefix: live ? prefix : "",
    nextPanel: live ? "versions" : "bid_upload",
  };
}

export function pullArrivalButton(doc, opts = {}) {
  const button = pathwayButton(
    "Choose files to pull →",
    { id: "bid_upload", route: "sharepoint" },
    { document: doc, next: opts.next !== false },
  );
  if (button) button.dataset.pullChoose = "1";
  button?.addEventListener("click", () => queueMicrotask(() => {
    doc.querySelector('#bid_panel [data-workspace="browse"]')?.click();
  }));
  return button;
}

export function attachArriveMint(host, ctx, opts = {}) {
  const doc = opts.document || host?.ownerDocument;
  if (!host || !doc) return null;
  const bits = arriveWhere(ctx);
  let chip = host.querySelector("[data-role='tuesday-arrive-mint']");
  if (!chip) chip = doc.querySelector("[data-role='tuesday-arrive-mint']");
  if (!chip) {
    chip = doc.createElement("div");
    chip.setAttribute("data-role", "tuesday-arrive-mint");
    if (host.firstChild) host.insertBefore(chip, host.firstChild);
    else host.appendChild(chip);
  }
  chip.setAttribute("data-mission", bits.mission);
  chip.setAttribute("data-arrive-door", bits.door);
  chip.setAttribute("data-arrive-open-bid", bits.open_bid);
  chip.setAttribute("data-arrive-where", bits.where);
  chip.setAttribute("data-arrive-continuity", bits.continuity);
  if (bits.prefix) chip.setAttribute("data-arrive-prefix", bits.prefix);
  else chip.removeAttribute("data-arrive-prefix");
  const line = arrivalReaderLine(ctx);
  chip.setAttribute("aria-label", line);
  const pull = ["saved", "accessible"].includes(String(ctx?.sharepoint || ""));
  const label = pull ? "Choose files to pull →" : bits.where === "live_bid" ? ARRIVE_SWITCH_LABEL : ARRIVE_BIND_LABEL;
  chip.setAttribute("title", `${tr(label)} · ${bits.where}`);
  chip.replaceChildren();
  const said = doc.createElement("p");
  said.setAttribute("data-role", "tuesday-arrive-line");
  said.textContent = line;
  chip.appendChild(said);
  const btn = pull ? pullArrivalButton(doc) : pathwayButton(label, { id: bits.nextPanel }, { document: doc, next: true });
  if (btn) chip.appendChild(btn);
  return chip;
}

export default { arriveWhere, attachArriveMint };
