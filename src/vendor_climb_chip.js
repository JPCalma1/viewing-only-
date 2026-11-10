/**
 * Thin Vendor climb chip for the Vendors panel header (same vocabulary as SOS).
 */

import { vendorClimbState } from "./state/stores.js";
import { vendorClimbProgress } from "./vendor_climb.js";
import * as eventBus from "./event_bus.js";
import { tr } from "./i18n.js";

/**
 * @param {HTMLElement} host
 * @param {{ climbStore?: typeof vendorClimbState }} [opts]
 * @returns {() => void}
 */
export function mountVendorClimbChip(host, opts = {}) {
  if (!host) return () => {};
  const store = opts.climbStore || vendorClimbState;
  const chip = document.createElement("button");
  chip.type = "button";
  chip.setAttribute("class", "luxon-pill vcat-climb-chip");
  chip.setAttribute("data-vcat", "");
  chip.dataset.vendorClimbChip = "1";
  chip.style.cssText =
    "cursor:pointer;border:1px solid var(--lux-border,#3a3f48);background:transparent;color:inherit;font:inherit;";
  host.appendChild(chip);

  const paint = (state) => {
    if (!state || typeof state !== "object") {
      chip.textContent = tr("Vendor climb — probing…");
      chip.disabled = true;
      return;
    }
    const climb = vendorClimbProgress(state, {
      selfRegPending: Boolean(state.selfRegPending),
    });
    chip.textContent = climb.climbLine;
    chip.disabled = !climb.pathway;
    chip.title = climb.current?.notes || climb.suggestedTitle || climb.climbLine;
    chip.dataset.pathwayId = climb.pathway?.id || "";
  };

  const onClick = () => {
    const id = chip.dataset.pathwayId;
    if (!id) return;
    try {
      eventBus.publish("request:open_panel", { id });
    } catch {
      /* best-effort */
    }
  };
  chip.addEventListener("click", onClick);
  const unsub = store.subscribe(paint);
  paint(store.get());

  return () => {
    try {
      unsub();
    } catch {
      /* */
    }
    chip.removeEventListener("click", onClick);
    chip.remove();
  };
}
