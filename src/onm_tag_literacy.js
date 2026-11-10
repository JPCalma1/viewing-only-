/**
 * Product literacy — component categories are the ONM tags.
 * A vendor links after the type exists. A vendor is not a category.
 */
import { tr } from "./i18n.js";

export const ONM_TAG_LITERACY =
  "Component categories are the naming-list tags. A vendor links after the type exists. A vendor is not a category.";

/** @param {object|null|undefined} matrix */
export function onmCategoryNames(matrix) {
  const rows = Array.isArray(matrix?.axes_y) ? matrix.axes_y : [];
  const names = [];
  const seen = new Set();
  for (const row of rows) {
    const name = String(row?.label || row?.tag_id || "").trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

/** @param {object|null|undefined} matrix */
export function onmCategoryLine(matrix) {
  const names = onmCategoryNames(matrix);
  const literacy = tr(ONM_TAG_LITERACY);
  if (!names.length) return literacy;
  return `${tr("Categories")}: ${names.join(", ")}. ${literacy}`;
}

/**
 * @param {HTMLElement|null|undefined} host
 * @param {object|null|undefined} matrix
 */
export function paintOnmTagLiteracy(host, matrix) {
  if (!host) return null;
  let node = host.querySelector("[data-onm-tag-literacy]");
  if (!node) {
    node = host.ownerDocument.createElement("p");
    node.dataset.onmTagLiteracy = "1";
    node.className = "luxon-onm-sub";
    host.appendChild(node);
  }
  node.textContent = onmCategoryLine(matrix);
  return node;
}
