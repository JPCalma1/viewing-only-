/**
 * Door face — which door fed a file / a bid (MVP_LIFT ship 6).
 *
 * Files receipts carry `door` + `webUrl` per row (GET /files, from the
 * receipt manifest's provenance). The drawer summary carries `referenced` for
 * the whole bid. Both paint the same two words: **SharePoint** (with the
 * library) or **local upload**. Unknown is said. Nothing is invented.
 */

import { tr } from "./i18n.js";
import { fedByBasis, fedByLabel, libraryShortName } from "./fleet_read_face.js";

export const DOOR_SHAREPOINT = "sharepoint";
export const DOOR_LOCAL = "local";

/**
 * @param {{ door?: string, webUrl?: string, status?: string }|null|undefined} row
 * @returns {{ label: string, title: string, door: string }}
 */
export function fileDoorView(row) {
  const door = String(row?.door || "").trim().toLowerCase();
  const url = String(row?.webUrl || "").trim();
  if (door === DOOR_SHAREPOINT) {
    const lib = libraryShortName(url);
    return {
      door,
      label: tr("SharePoint"),
      title: lib
        ? tr("Pulled from SharePoint · {lib}").replace("{lib}", lib)
        : tr("Pulled from SharePoint"),
    };
  }
  if (door === DOOR_LOCAL) {
    return {
      door,
      label: tr("local"),
      title: tr("Uploaded from this device — not a SharePoint pull."),
    };
  }
  return { door: "unknown", label: "", title: "" };
}

/**
 * Append a small door chip after the seal text. No-op when the row has no door
 * (older receipts before ship 6 — honest silence, never an invented door).
 * @param {HTMLElement|null} td
 * @param {object|null|undefined} row
 */
export function appendFileDoorChip(td, row) {
  if (!td) return;
  const view = fileDoorView(row);
  if (!view.label) return;
  const chip = document.createElement("span");
  chip.className = "files-door-mark";
  chip.dataset.door = view.door;
  chip.textContent = ` · ${view.label}`;
  chip.title = view.title;
  td.appendChild(chip);
}

/**
 * One sentence for the bid: "Fed by … · lands on Spaces (Outputs · Withdraw · Return)."
 * @param {object|null|undefined} referenced drawer summary `referenced`
 */
export function fedByLine(referenced) {
  return tr("Fed by {door} · lands on Spaces (Outputs · Withdraw · Return).").replace(
    "{door}",
    fedByLabel(referenced),
  );
}

/**
 * Paint (or repaint) the fed-by line on a glance host. Idempotent.
 * @param {HTMLElement|null} host
 * @param {object|null|undefined} referenced
 */
export function paintFedByLine(host, referenced) {
  if (!host) return;
  let line = host.querySelector("[data-fed-by]");
  if (!line) {
    line = document.createElement("div");
    line.className = "generation-glance-line";
    line.setAttribute("data-fed-by", "1");
    host.appendChild(line);
  }
  line.dataset.door = String(referenced?.door || "unknown");
  line.textContent = fedByLine(referenced);
  line.title = fedByBasis(referenced);
}

export default { fileDoorView, appendFileDoorChip, fedByLine, paintFedByLine };
