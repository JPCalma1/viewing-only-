/**
 * L8 — volume chrome sits above #xeokit_canvas so first-move doors click.
 * Sibling of tuesday_rail_receipt placeUnderRail.
 * One opaque, bounded scroll card contains the current guidance and receipt.
 * It owns pointer input inside its bounds; the canvas stays usable outside.
 * import() via volume paint — not on the entry graph.
 */

import { subscribe } from "./event_bus.js";
import { tr } from "./i18n.js";

const installed = new WeakSet();
export function dismissGuidance(doc) {
  const rail = doc.getElementById("luxon-tuesday-rail");
  if (rail) rail.dataset.guidanceDismissed = "1";
  for (const card of doc.querySelectorAll('[data-volume-placed="1"]')) card.hidden = true;
}

export function reopenGuidance(doc) {
  const rail = doc?.getElementById("luxon-tuesday-rail");
  if (rail) delete rail.dataset.guidanceDismissed;
  for (const card of doc?.querySelectorAll('[data-volume-placed="1"]') || []) card.hidden = false;
}

function installDismissal(doc, host) {
  if (!installed.has(doc)) {
    installed.add(doc);
    for (const topic of ["request:open_panel", "request:set_stage", "bid:context_changed"]) {
      subscribe(topic, () => {
        dismissGuidance(doc);
        if (topic === "bid:context_changed") doc.getElementById("luxon-tuesday-rail-receipt-host")?.remove();
      });
    }
    doc.addEventListener("click", (event) => {
      // "From {place}" is the way back to the room — it must not dismiss what it reopens.
      if (event.target?.closest?.('[data-volume-from]')) return;
      if (event.target?.closest?.('.spine-tab, [data-pathway]')) dismissGuidance(doc);
    });
    doc.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const open = [...doc.querySelectorAll('[data-volume-placed="1"]')].some((card) => !card.hidden);
      if (!open) return;
      dismissGuidance(doc);
      doc.getElementById("luxon-tuesday-rail")?.querySelector("button")?.focus?.();
      event.preventDefault();
    });
  }
  if (host.querySelector('[data-guidance-close]')) return;
  const close = doc.createElement("button");
  close.type = "button";
  close.dataset.guidanceClose = "1";
  close.textContent = tr("Close");
  close.style.cssText = "display:block;margin-left:auto;min-height:28px;cursor:pointer";
  close.addEventListener("click", () => dismissGuidance(doc));
  host.prepend(close);
}

/** In-flow in the stage column. A fixed z-index covered STEP Library and the viewer (field 2026-09-23). */
export const VOLUME_PLACE_Z = "auto";
export const VOLUME_PLACE_ATTR = "data-volume-placed";

/**
 * @param {HTMLElement|null|undefined} host
 * @param {HTMLElement|null|undefined} rail
 * @returns {HTMLElement|null}
 */
export function placeVolumeHost(host, rail) {
  if (!host?.style || host === host.ownerDocument?.body) return host || null;
  const staged =
    host.id === "luxon-tuesday-rail-volume" ||
    host.getAttribute("data-role") === "tuesday-rail-volume";
  if (rail?.hidden && staged) {
    host.hidden = true;
    return host;
  }
  // Command can mount after the rail card. Transfer its receipts in flow;
  // two independently fixed hosts would cover each other's buttons.
  const markers = ["id", "data-role", "data-event-volume", "data-consume-volume", "data-pack-volume"];
  for (const previous of host.ownerDocument.querySelectorAll(`[${VOLUME_PLACE_ATTR}="1"]`)) {
    if (previous === host || previous.contains(host) || host.contains(previous)) continue;
    for (const node of [...previous.children]) {
      const duplicate = [...host.children].some((child) => markers.some((key) =>
        node.hasAttribute(key) && child.getAttribute(key) === node.getAttribute(key)));
      if (!duplicate) host.appendChild(node);
    }
    previous.remove();
  }
  const dismissed = rail?.dataset.guidanceDismissed === "1";
  host.hidden = dismissed;
  const doc = host.ownerDocument;
  // A dismissed card stays where it was hidden. Reparenting would drop
  // binding status onto whichever pane just opened (STEP Library).
  if (!dismissed) {
    const pane = doc?.querySelector?.(".spine-pane:not([hidden])");
    if (pane && !pane.contains(host)) pane.prepend(host);
  }
  host.style.position = "static";
  host.style.left = "auto";
  host.style.transform = "none";
  host.style.zIndex = VOLUME_PLACE_Z;
  host.style.top = "auto";
  host.style.maxWidth = "100%";
  host.style.width = "100%";
  host.style.maxHeight = "40vh";
  host.style.overflowY = "auto";
  host.style.overflowX = "hidden";
  host.style.overflowWrap = "anywhere";
  host.style.boxSizing = "border-box";
  host.style.background = "#191d24";
  host.style.color = "#e8e8e8";
  host.style.border = "1px solid #3a4250";
  host.style.borderRadius = "6px";
  host.style.padding = "8px";
  host.style.pointerEvents = "auto";
  host.style.fontSize = "var(--lux-fs-xs, 0.8rem)";
  host.style.lineHeight = "1.5";
  dockRailReceipt(host);
  host.style.textAlign = "start";
  host.style.margin = "0 0 8px";
  host.setAttribute(VOLUME_PLACE_ATTR, "1");
  installDismissal(doc, host);
  // Background placement is not a navigation action: preserve keyboard focus.
  return host;
}

/** Keep action receipts in the same flow as guidance, never another overlay. */
export function dockRailReceipt(host) {
  const receipt = host?.ownerDocument?.getElementById("luxon-tuesday-rail-receipt-host");
  if (!receipt || receipt === host) return;
  if (host.firstChild !== receipt) host.prepend(receipt);
  receipt.style.cssText = "position:static;margin:0 0 8px;padding:0;font-size:var(--lux-fs-xs, 0.8rem);line-height:1.5;overflow-wrap:anywhere";
}

/**
 * Command board or rail volume strip — never document.body.
 * @param {HTMLElement|null|undefined} el
 * @returns {HTMLElement|null}
 */
export function volumeChromeHost(el) {
  if (!el?.closest) return null;
  return el.closest(
    "[data-role='tuesday-command'], [data-role='tuesday-rail-volume'], #luxon-tuesday-rail-volume",
  );
}

export default { VOLUME_PLACE_Z, VOLUME_PLACE_ATTR, placeVolumeHost, volumeChromeHost };
