/**
 * Phase 39 J3 — Files & Folder scope circuit for the Chat '+' context menu.
 * Connects the composer directly to drawing ingest, vendor quote drop, and
 * multi-bid scope switching without adding new panels or stores.
 */
import { tr } from "../i18n.js";
import { readRecentBids } from "../project_wayfinding.js";
import { setOpenBid } from "../state/open_bid.js";
import { selectBidPrefix } from "../state/prefix_selector.js";

function activePrefix() {
  return selectBidPrefix();
}

/**
 * Build the Files section inside the '+' context menu.
 * @param {{ doc: Document, publish: Function, closeMenu: () => void }} opts
 * @returns {HTMLElement}
 */
export function renderFilesSection({ doc, publish, closeMenu }) {
  const sec = doc.createElement("div");
  sec.className = "lux-ctx-section";
  sec.dataset.contextSection = "files";
  const heading = doc.createElement("div");
  heading.className = "lux-ctx-section-title";
  heading.textContent = tr("Files");
  sec.appendChild(heading);

  const doors = [
    { id: "ingest", label: "Add drawings or revisions →" },
    { id: "procurement", label: "Attach vendor quote →" },
  ];
  for (const d of doors) {
    const fBtn = doc.createElement("button");
    fBtn.type = "button";
    fBtn.className = "lux-ctx-item";
    fBtn.dataset.contextFileDoor = d.id;
    fBtn.textContent = tr(d.label);
    fBtn.addEventListener("click", () => {
      const prefix = activePrefix();
      publish("request:open_panel", { id: d.id, prefix, source: "chat_context" });
      closeMenu();
    });
    sec.appendChild(fBtn);
  }
  return sec;
}

/**
 * Build the Folder (bid scope + SharePoint Pull/Return) section inside the '+' menu.
 * @param {{ doc: Document, publish: Function, closeMenu: () => void }} opts
 * @returns {HTMLElement}
 */
export function renderFolderSection({ doc, publish, closeMenu }) {
  const sec = doc.createElement("div");
  sec.className = "lux-ctx-section";
  sec.dataset.contextSection = "folder";
  const heading = doc.createElement("div");
  heading.className = "lux-ctx-section-title";
  heading.textContent = tr("Folder");
  sec.appendChild(heading);

  // The bids opened on this device (the left pane's "Recent on this device" list), not the open one.
  const here = activePrefix();
  const recents = readRecentBids().filter((entry) => String(entry?.prefix || "").trim() !== here);
  for (const entry of recents) {
    const pfx = String(entry?.prefix || "").trim();
    if (!pfx) continue;
    const { project, bid } = entry;
    const sBtn = doc.createElement("button");
    sBtn.type = "button";
    sBtn.className = "lux-ctx-item";
    sBtn.dataset.contextSwitchBid = pfx;
    sBtn.textContent = String(entry.label || pfx);
    sBtn.addEventListener("click", () => {
      // The one writer, in place (the Chat thread stays): the new bid alone — never the previous
      // bid's manifest, version or run (PHASE_40 §6 1.5).
      setOpenBid({ project, bid, prefix: pfx, keyPrefix: pfx, source: "chat_context" }, { keep: true });
      closeMenu();
    });
    sec.appendChild(sBtn);
  }

  const spBtn = doc.createElement("button");
  spBtn.type = "button";
  spBtn.className = "lux-ctx-item";
  spBtn.dataset.contextFolderDoor = "withdraw";
  spBtn.textContent = tr("Open Deliverables →");
  spBtn.addEventListener("click", () => {
    publish("request:open_panel", {
      id: "withdraw",
      prefix: activePrefix(),
      source: "chat_context",
    });
    closeMenu();
  });
  sec.appendChild(spBtn);
  return sec;
}
