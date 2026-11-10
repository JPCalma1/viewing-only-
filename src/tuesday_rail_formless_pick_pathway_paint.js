/**
 * Stamp Feed → {place} beside unread Formless pick explain.
 * import() via explain paint — not on the entry graph.
 * Button is not yellow. One yellow stays L4.
 */
import * as eventBus from "./event_bus.js";
import { pathwayButton } from "./pathway_button.js";
import { formlessPickPathwayRow } from "./formless_pick_pathway.js";
import { volumeDoorElementId } from "./volume_pathway.js";
import { stampVolumeFromDoor } from "./tuesday_rail_volume_pathway_paint.js";

export const FORMLESS_PICK_PATHWAY_ROLE = "tuesday-formless-pick-pathway";

function _publish(payload) {
  const msg = { ...payload, source: "pathway" };
  try {
    eventBus.publish("request:open_panel", msg);
  } catch {
    /* the pathway is best-effort */
  }
}

function _doorEl(doc, panelId) {
  if (!doc) return null;
  const hostId = volumeDoorElementId(panelId);
  return (
    (hostId && doc.getElementById(hostId)) ||
    doc.getElementById(`${panelId}_panel`) ||
    doc.querySelector(`[data-panel='${panelId}']`)
  );
}

/**
 * @param {HTMLElement|null|undefined} el  Open rail cell
 * @param {object|null|undefined} step
 * @param {{ document?: Document }} [opts]
 */
export function stampFormlessPickPathway(el, step, opts = {}) {
  const doc = opts.document || el?.ownerDocument;
  if (!el || !doc?.createElement) return null;
  const host = el.parentElement || el;
  const row = formlessPickPathwayRow(step);
  let strip = host.querySelector(`[data-role='${FORMLESS_PICK_PATHWAY_ROLE}']`);
  if (!row) {
    strip?.remove();
    return null;
  }
  if (!strip) {
    strip = doc.createElement("div");
    strip.setAttribute("data-role", FORMLESS_PICK_PATHWAY_ROLE);
    strip.style.display = "block";
    const explain = host.querySelector("[data-role='tuesday-formless-pick-explain']");
    if (explain) explain.insertAdjacentElement("afterend", strip);
    else if (el.parentElement) el.insertAdjacentElement("afterend", strip);
    else host.appendChild(strip);
  }
  strip.replaceChildren();
  const btn = pathwayButton(row.label, { id: row.panelId }, {
    document: doc,
    onClick: () => {
      _publish({ id: row.panelId, volumeFrom: row.place });
      const paintFrom = () => {
        const door = _doorEl(doc, row.panelId);
        if (door) stampVolumeFromDoor(door, row.place, { document: doc });
      };
      paintFrom();
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(paintFrom);
    },
  });
  btn.setAttribute("data-formless-pick-door", row.door);
  strip.appendChild(btn);
  strip.setAttribute("aria-label", row.label);
  return strip;
}

export default { FORMLESS_PICK_PATHWAY_ROLE, stampFormlessPickPathway };
