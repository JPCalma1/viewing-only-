/**
 * Stamp L8 first-move doors on Command and From {place} on the landed door.
 * import() via tuesday_rail_volume_paint — not on the entry graph.
 * Buttons are not yellow. One yellow stays L4.
 */
import * as eventBus from "./event_bus.js";
import { pathwayButton } from "./pathway_button.js";
import { setActiveStage } from "./state/stores.js";
import { placeVolumeHost, reopenGuidance, volumeChromeHost } from "./tuesday_rail_volume_place.js";
import { volumeDoorElementId, volumeFromLine, volumePathwayRows } from "./volume_pathway.js";

export const VOLUME_PATHWAY_ROLE = "tuesday-volume-pathway";
export const VOLUME_FROM_ROLE = "tuesday-volume-from";
export const VOLUME_RETURN_PANEL = "manufacturing";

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

function _roomEl(doc) {
  if (!doc) return null;
  return (
    doc.querySelector("[data-role='tuesday-command']") ||
    doc.getElementById("luxon-tuesday-rail-volume") ||
    doc.querySelector("[data-role='tuesday-rail-volume']") ||
    doc.querySelector("[data-event-volume]")
  );
}

function _clearFrom(doc) {
  if (!doc?.querySelectorAll) return;
  for (const said of [...doc.querySelectorAll(`[data-role='${VOLUME_FROM_ROLE}']`)]) {
    const panel = said.parentElement;
    said.remove();
    if (panel) {
      panel.classList.remove("visible");
      panel.removeAttribute("data-volume-door");
    }
  }
}

/**
 * @param {HTMLElement|null|undefined} panelEl
 * @param {string} place
 * @param {{ document?: Document }} [opts]
 */
export function stampVolumeFromDoor(panelEl, place, opts = {}) {
  const doc = opts.document || panelEl?.ownerDocument;
  if (!panelEl || !doc?.createElement) return null;
  const line = volumeFromLine(place);
  if (!line || /%/.test(line)) return null;
  _clearFrom(doc);
  const said = doc.createElement("p");
  said.setAttribute("data-role", VOLUME_FROM_ROLE);
  said.setAttribute("aria-label", line);
  const back = pathwayButton(line, { id: VOLUME_RETURN_PANEL }, {
    document: doc,
    onClick: () => {
      said.remove();
      panelEl.classList.remove("visible");
      panelEl.removeAttribute("data-volume-door");
      // A door may live on another spine stage (Feed is rehosted in Bring in): return to the stage
      // that holds the Command, never to an empty pane. The Command dash stays closed.
      const stage = doc.querySelector(".spine-pane [data-role='tuesday-command']")
        ?.closest(".spine-pane")?.getAttribute("data-stage");
      if (stage) setActiveStage(stage);
      reopenGuidance(doc);
      const room = _roomEl(doc);
      if (room) {
        room.removeAttribute("hidden");
        const rail = doc.getElementById("luxon-tuesday-rail");
        placeVolumeHost(volumeChromeHost(room) || room, rail);
      }
    },
  });
  back.setAttribute("data-volume-from", place);
  said.appendChild(back);
  panelEl.insertBefore(said, panelEl.firstChild);
  panelEl.classList.add("visible");
  panelEl.setAttribute("data-volume-door", "1");
  return said;
}

/**
 * @param {HTMLElement|null|undefined} el  data-event-volume host
 * @param {object|null|undefined} state
 * @param {{ document?: Document }} [opts]
 */
export function stampVolumePathway(el, state, opts = {}) {
  const doc = opts.document || el?.ownerDocument;
  if (!el || !doc?.createElement) return null;
  const rail = doc.getElementById("luxon-tuesday-rail");
  const rows = volumePathwayRows(state);
  let host = el.querySelector(`[data-role='${VOLUME_PATHWAY_ROLE}']`);
  const moves = rows.map((row) => `${row.door}:${row.label}`).join("|");
  const onCommand = Boolean(el.closest?.("[data-role='tuesday-command']"));
  if (moves && onCommand && el.dataset.volumeMoves !== moves) reopenGuidance(doc);
  el.dataset.volumeMoves = moves;
  placeVolumeHost(volumeChromeHost(el), rail);
  if (!rows.length) {
    host?.remove();
    return null;
  }
  if (!host) {
    host = doc.createElement("div");
    host.setAttribute("data-role", VOLUME_PATHWAY_ROLE);
    el.appendChild(host);
  }
  host.replaceChildren();
  for (const row of rows) {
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
    btn.setAttribute("data-volume-door", row.door);
    host.appendChild(btn);
  }
  return host;
}

export default {
  VOLUME_PATHWAY_ROLE,
  VOLUME_FROM_ROLE,
  stampVolumePathway,
  stampVolumeFromDoor,
};
