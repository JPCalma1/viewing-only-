import { tr } from "./i18n.js";
const RECEIPT_STYLE_ID = "luxon-pull-receipt-layout";
const RECEIPT_CSS = `
.pull-receipt[data-pull-files] { list-style: none; margin: .8rem 0; padding: 0; font-size: var(--lux-fs-md, 1rem); line-height: 1.5; display: grid; gap: .6rem; overflow-wrap: anywhere; }
.pull-receipt > .pull-receipt__note { margin: 0; color: var(--lux-text-muted, #aeb7c6); font-size: var(--lux-fs-sm, 0.875rem); }
.pull-receipt > [data-pull-group] { margin: 0; padding: .75rem .9rem; border: 1px solid var(--lux-border, #414957); border-radius: 8px; background: var(--lux-surface-raised, #1b1e25); }
.pull-receipt [data-pull-group] h5 { margin: 0; font: inherit; font-weight: 650; color: var(--lux-text, #e4e9f1); }
.pull-receipt [data-pull-attention="true"] { border-inline-start: 3px solid var(--lux-next-border, #c9a227); }
.pull-receipt [data-pull-group] ul { margin: .5rem 0 0; padding: 0; list-style: none; display: grid; gap: .5rem; }
.pull-receipt [data-pull-group] ul li { margin: 0; min-width: 0; }
.pull-receipt__reason { display: block; font-size: var(--lux-fs-sm, 0.875rem); color: var(--lux-text-muted, #aeb7c6); }
`;

const OUTCOMES = [
  ["transferred", "Stored in this bid"],
  ["failed", "Failed transfer"],
  ["unread", "Left unread"],
  ["unsupported", "Outside the bound folder"],
];

function mvpScopeNote(name) {
  if (/\.skp$/i.test(name)) return tr("Stored. SKP is outside this MVP check. Export STEP or IFC and pull the exported file.");
  if (/\.asm$/i.test(name)) return tr("Stored. ASM is outside this MVP check. Export STEP or IFC and pull the exported file.");
  if (/\.xls$/i.test(name)) return tr("Stored. XLS is outside this MVP check. Save as XLSX or CSV and pull that version.");
  return "";
}

/** Only the recorded transfer lists are counted; absent lists remain unknown. */
export function paintPullReceiptGroups(list, op) {
  const doc = list.ownerDocument;
  if (!doc.getElementById(RECEIPT_STYLE_ID)) {
    const style = doc.createElement("style");
    style.id = RECEIPT_STYLE_ID;
    style.textContent = RECEIPT_CSS;
    doc.head.appendChild(style);
  }
  list.classList.add("pull-receipt");
  const note = doc.createElement("li");
  note.className = "pull-receipt__note";
  note.textContent = tr("Stored means transferred, not extracted or approved.");
  list.appendChild(note);
  for (const [account, label] of OUTCOMES) {
    const rows = Array.isArray(op?.[account]) ? op[account] : null;
    const group = doc.createElement("li");
    group.dataset.pullGroup = account;
    if (account !== "transferred" && rows?.length) group.dataset.pullAttention = "true";
    const heading = doc.createElement("h5");
    heading.textContent = `${tr(label)} · ${rows ? rows.length : tr("not read")}`;
    group.appendChild(heading);
    if (rows?.length) {
      const files = doc.createElement("ul");
      for (const row of rows) {
        const li = doc.createElement("li");
        const name = doc.createElement("span");
        name.dataset.pullFile = account;
        name.textContent = String(row?.name || row?.id || "");
        li.appendChild(name);
        const reason = account === "transferred" ? mvpScopeNote(name.textContent) : String(row?.error || "").trim();
        if (reason) {
          const detail = doc.createElement("small");
          detail.className = "pull-receipt__reason";
          detail.textContent = reason;
          li.appendChild(detail);
        }
        files.appendChild(li);
      }
      group.appendChild(files);
    }
    list.appendChild(group);
  }
}
