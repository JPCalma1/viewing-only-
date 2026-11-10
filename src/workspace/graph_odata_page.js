/**
 * Graph @odata.nextLink paging for delegated SharePoint folder lists.
 *
 * File-list paging only — never cell scrape, never SharePoint column tags.
 * A nextLink that is not commercial Graph v1 is refused (no open-URL fetch).
 */

export const GRAPH_ODATA_BASE = "https://graph.microsoft.com/v1.0";
export const GRAPH_ODATA_MAX_PAGES = 50;

export function isGraphNextLink(url) {
  return String(url || "").startsWith(`${GRAPH_ODATA_BASE}/`);
}

/**
 * @param {object|null|undefined} firstBody
 * @param {(url: string) => Promise<object>} fetchNext
 * @param {number} [maxPages]
 * @returns {Promise<{ values: object[], meta: { pages: number, truncated: boolean, maxPages: number } }>}
 */
export async function followOdataPages(firstBody, fetchNext, maxPages = GRAPH_ODATA_MAX_PAGES) {
  const values = Array.isArray(firstBody?.value) ? [...firstBody.value] : [];
  let pages = 1;
  let truncated = false;
  let nextLink = firstBody?.["@odata.nextLink"] || "";
  while (nextLink && pages < maxPages) {
    if (!isGraphNextLink(nextLink)) {
      truncated = true;
      break;
    }
    const body = (await fetchNext(nextLink)) || {};
    if (Array.isArray(body.value)) values.push(...body.value);
    pages += 1;
    nextLink = body["@odata.nextLink"] || "";
  }
  if (nextLink) truncated = true;
  return { values, meta: { pages, truncated, maxPages } };
}

/**
 * Stamp Graph page caps onto a listFolder array (non-enumerable-looking
 * extra fields — `map`/`filter` drop them; callers must re-attach).
 * @param {object[]} items
 * @param {{ truncated?: boolean, pages?: number, maxPages?: number, max_pages?: number }} [meta]
 */
export function attachListCaps(items, meta) {
  const list = Array.isArray(items) ? items : [];
  const m = meta && typeof meta === "object" ? meta : {};
  list.list_truncated = Boolean(m.truncated);
  list.list_pages = Number(m.pages) || 0;
  list.list_max_pages = Number(m.maxPages ?? m.max_pages) || 0;
  return list;
}

/**
 * Unwrap GET /folders/{id}/children. New shape is `{ items, folder_caps }`;
 * a raw array still works (older gateway).
 * @param {unknown} data
 * @returns {{ items: object[], meta: { truncated: boolean, pages: number, maxPages: number } }}
 */
export function parseChildrenBody(data) {
  if (Array.isArray(data)) {
    return { items: data, meta: { truncated: false, pages: 0, maxPages: 0 } };
  }
  const caps = data && typeof data === "object" ? data.folder_caps || {} : {};
  const items =
    data && typeof data === "object" && Array.isArray(data.items) ? data.items : [];
  return {
    items,
    meta: {
      truncated: Boolean(caps.list_truncated),
      pages: Number(caps.list_pages) || 0,
      maxPages: Number(caps.list_max_pages) || 0,
    },
  };
}
