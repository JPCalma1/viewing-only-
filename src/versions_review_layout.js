/** Readable revision records; gateway rows and their actions remain the authority. */
import { tr } from "./i18n.js";
import "./review_readability.css";

export function prepareVersionsTable(table) {
  if (!table) return;
  table.setAttribute("role", "table"); // Preserve semantics when rows become CSS grids.
  table.setAttribute("aria-label", tr("Versions for this bid (newest first)"));
  table.querySelectorAll("thead, tbody").forEach(group => group.setAttribute("role", "rowgroup"));
  table.querySelector("thead tr")?.setAttribute("role", "row");
  const labels = ["Version", "Saved", "Record size", "Actions"];
  table.querySelectorAll("th").forEach((cell, i) => {
    cell.textContent = tr(labels[i]);
    cell.setAttribute("scope", "col");
    cell.setAttribute("role", "columnheader");
  });
  table.querySelector("th:nth-child(3)")?.setAttribute("title",
    tr("Size of this saved record, not the total size of your uploaded files."));
}

export function labelVersionRow(row, table) {
  const columns = ["version", "saved", "size", "actions"];
  const headings = table?.querySelectorAll("th") || [];
  row.setAttribute("role", "row");
  Array.from(row.cells).forEach((cell, i) => {
    cell.setAttribute("role", "cell");
    cell.dataset.versionColumn = columns[i];
    cell.dataset.label = headings[i]?.textContent || "";
    if (columns[i] === "size") cell.title = headings[i]?.title || "";
  });
}
