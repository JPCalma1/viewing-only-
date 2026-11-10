/**
 * I-01 harness — Command sits in the open spine pane the way production does.
 * Calls mountSpineShell. Does not grow spine_shell.js. Shoelace stays unloaded.
 * Dispose restores the classic shell and the previous stage.
 */

import { createCommandRegistry } from "./state/command_registry.js";
import { activeStage, setActiveStage } from "./state/stores.js";
import { mountSpineShell } from "./spine_shell.js";

/**
 * @param {Document} [doc]
 * @returns {{ room: HTMLElement|null, mounted: boolean, dispose: () => void }}
 */
export function mountI01CommandInSpine(doc = typeof document !== "undefined" ? document : null) {
  if (!doc?.querySelector || !doc.body) {
    return { room: null, mounted: false, dispose() {} };
  }
  let root = doc.querySelector(".luxon-shell-root");
  if (!root) {
    root = doc.createElement("div");
    root.className = "luxon-shell-root";
    doc.body.appendChild(root);
  }
  const already = root.getAttribute("data-spine") === "1";
  const prev = activeStage.get();
  let handle = null;
  if (!already) {
    const bringIn = ["bid_panel", "versions_panel"]
      .map((id) => doc.getElementById(id))
      .filter(Boolean);
    handle = mountSpineShell({
      shellRoot: root,
      regions: {},
      host: {},
      legacyPanels: { bring_in: bringIn, decide: [], issue: [] },
      ensureChrome: async () => {},
      registry: createCommandRegistry(),
      document: doc,
    });
  }
  let room = doc.querySelector("[data-role='tuesday-command']");
  let createdRoom = false;
  if (!room) {
    room = doc.createElement("section");
    room.setAttribute("data-role", "tuesday-command");
    createdRoom = true;
  }
  const pane = doc.querySelector(".spine-pane:not([hidden])");
  if (pane && room.parentElement !== pane) pane.prepend(room);

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (createdRoom && room) {
      const host = room.querySelector("[data-event-volume]");
      if (host) doc.body.appendChild(host);
      try {
        room.remove();
      } catch {
        /* the pane teardown already dropped it */
      }
    }
    if (handle) {
      try {
        handle.dispose();
      } catch {
        /* idempotent */
      }
      try {
        setActiveStage(prev);
      } catch {
        /* best-effort */
      }
    }
  }

  return { room, mounted: Boolean(pane), dispose };
}
