/**
 * A door is offered only when its target has something to act on.
 * Kept out of opened_loop_guard.js so the startup script does not carry it.
 */

import { getOpenManifest } from "./open_manifest_bridge.js";
import { readSnapshotEvidence } from "./snapshot_evidence.js";
import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";

/** Honest line when a content door has nothing to open. */
export const EMPTY_CONTENT_HONEST =
  "No drawings or specs on this snapshot yet. Pull or add the bid's drawings; Process lists them here.";
export const EMPTY_CONTENT_BUTTON = "Pull or add drawings →";

/**
 * @param {string} panelId
 * @param {object|null|undefined} evidence
 * @returns {number|null}
 */
function explicitRowCount(panelId, evidence) {
  const ev = evidence && typeof evidence === "object" ? evidence : {};
  if (panelId === "docs" && ev.docsRows != null) return Number(ev.docsRows);
  if (panelId === "docs" && ev.documentControlRows != null) return Number(ev.documentControlRows);
  if (panelId === "files" && ev.filesRows != null) return Number(ev.filesRows);
  if (panelId === "outputs" && ev.outputsRows != null) return Number(ev.outputsRows);
  if (panelId === "decision_space" && ev.decisionRows != null) return Number(ev.decisionRows);
  return null;
}

/**
 * A missing reading stays open (callers that have not counted yet).
 * Document Control with an open snapshot uses that snapshot's row count.
 * @param {string} panelId
 * @param {object} [evidence]
 * @returns {boolean}
 */
export function doorHasWork(panelId, evidence) {
  const id = String(panelId || "").trim();
  if (!id) return false;
  if (id === "bid_upload" || id === "help" || id === "chat") return true;
  const explicit = explicitRowCount(id, evidence);
  if (explicit != null) return Number.isFinite(explicit) && explicit > 0;
  if (id === "docs") {
    const manifest = typeof getOpenManifest === "function" ? getOpenManifest() : null;
    if (manifest && typeof manifest === "object") {
      const rows = Number(readSnapshotEvidence(manifest).documentControlRows);
      return Number.isFinite(rows) && rows > 0;
    }
  }
  return true;
}

/**
 * Offer `panelId`, or the honest gap plus the button that creates the content.
 * @param {HTMLElement} parent
 * @param {string} panelId
 * @param {string} label
 * @param {object} [evidence]
 */
export function appendWorkDoor(parent, panelId, label, evidence) {
  if (!parent) return null;
  if (doorHasWork(panelId, evidence)) {
    const btn = pathwayButton(label, { id: panelId });
    parent.appendChild(btn);
    return btn;
  }
  const note = parent.ownerDocument.createElement("p");
  note.className = "vlink-why";
  note.dataset.doorHonest = String(panelId || "");
  note.textContent = tr(EMPTY_CONTENT_HONEST);
  parent.appendChild(note);
  const btn = pathwayButton(EMPTY_CONTENT_BUTTON, { id: "bid_upload" });
  parent.appendChild(btn);
  return btn;
}
