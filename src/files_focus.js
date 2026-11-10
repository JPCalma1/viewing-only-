/**
 * Files panel filename focus — Decision Space workbook pathway.
 * Field UAT a field user D6 leftover: Validate can name the workbook, but Files
 * had no deep-link. Match basename or path. Never invent a SharePoint URL.
 *
 * @see app/docs/FIELD_UAT_2026_09_01.md
 */
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";

/**
 * @param {unknown} relPath
 * @returns {string}
 */
export function filesBasename(relPath) {
  const path = String(relPath || "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .trim();
  if (!path) return "";
  const parts = path.split("/").filter(Boolean);
  return parts[parts.length - 1] || path;
}

/**
 * True when the upload-log path is the named workbook (basename or suffix).
 * @param {unknown} relPath
 * @param {unknown} want
 * @returns {boolean}
 */
export function filesRowMatchesName(relPath, want) {
  const name = String(want || "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .trim();
  if (!name) return false;
  const path = String(relPath || "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .trim();
  if (!path) return false;
  const wantBase = filesBasename(name).toLowerCase();
  const pathBase = filesBasename(path).toLowerCase();
  if (wantBase && pathBase === wantBase) return true;
  const normWant = name.toLowerCase();
  const normPath = path.toLowerCase();
  return normPath === normWant || normPath.endsWith(`/${normWant}`);
}

/**
 * Scroll + flash the Files row that matches the workbook name.
 * @param {HTMLElement|null|undefined} panelEl
 * @param {string} filename
 * @returns {boolean}
 */
export function focusFilesRow(panelEl, filename) {
  const want = String(filename || "").trim();
  if (!panelEl || !want) return false;
  const rows = panelEl.querySelectorAll("tr[data-files-row]");
  for (const row of rows) {
    const key = String(row.getAttribute("data-files-row") || "");
    if (!filesRowMatchesName(key, want)) continue;
    try {
      scrollIntoViewRespectingMotion(row, { block: "center" });
    } catch {
      /* flash still lands */
    }
    row.style.outline = "2px solid #6ea8fe";
    row.style.outlineOffset = "-2px";
    setTimeout(() => {
      row.style.outline = "";
      row.style.outlineOffset = "";
    }, 2400);
    return true;
  }
  return false;
}

export default { filesBasename, filesRowMatchesName, focusFilesRow };
