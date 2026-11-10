/**
 * DelegatedGraphProvider — per-employee SharePoint/OneDrive (founder design).
 *
 * The employee's own Microsoft sign-in IS the permission: the browser asks
 * MSAL for a delegated Graph token (User.Read + Sites.Read.All +
 * Files.Read.All — no admin consent required for delegated read) and
 * calls Microsoft Graph directly. User.Read lets the gateway bind the
 * token with Graph GET /me. Each employee sees exactly what their MDCC account can see:
 * their OneDrive plus the team sites they follow. No gateway secret, no
 * site allowlist, read-only (putItem refuses).
 *
 * Same WorkspaceFileProvider contract as the mock and the gateway proxy, so
 * the picker / pull / ingest path never learns which is underneath.
 *
 * Id encoding: a library id is the bare driveId; a folder/file id is
 * `driveId:itemId` (Graph item ids never contain ":").
 */

import { getAccessToken, getActiveAccount } from "../auth.js";
import { attachListCaps, followOdataPages, isGraphNextLink } from "./graph_odata_page.js";
import { normalizeItem, ITEM_KIND } from "./workspace_provider.js";

const GRAPH = "https://graph.microsoft.com/v1.0";
export const DELEGATED_GRAPH_SCOPES = Object.freeze([
  "User.Read",
  "Sites.Read.All",
  "Files.Read.All",
]);
const SITES_CAP = 15;
const PAGE_TOP = 200;

/** Signed in with a Microsoft account → the per-employee workspace can run. */
export function isDelegatedWorkspaceAvailable() {
  try {
    return Boolean(getActiveAccount());
  } catch {
    return false;
  }
}

async function _token(deps) {
  const get = deps?.getAccessToken || getAccessToken;
  const t = await get([...DELEGATED_GRAPH_SCOPES]);
  if (!t) {
    throw new Error(
      "Microsoft did not grant file access yet. Click Open my SharePoint again after the sign-in prompt.",
    );
  }
  return t;
}

async function _graphJson(path, deps) {
  const t = await _token(deps);
  const doFetch = deps?.fetch || fetch;
  const href = String(path || "");
  const url = href.startsWith("https://") ? href : `${GRAPH}${href}`;
  if (href.startsWith("https://") && !isGraphNextLink(href)) {
    throw new Error("Refusing a non-Graph URL.");
  }
  // Whole-library pulls hit Graph hundreds of times; 429 / 503 are throttles,
  // not answers. Honour Retry-After for a few tries before calling it failed
  // (field 2026-09-07: one throttle used to sink a library pull).
  let r;
  for (let attempt = 0; ; attempt += 1) {
    r = await doFetch(url, {
      headers: { Authorization: `Bearer ${t}` },
      cache: "no-store",
    });
    if ((r.status !== 429 && r.status !== 503) || attempt >= GRAPH_RETRY_MAX) break;
    const wait = _retryAfterMs(r, attempt);
    await new Promise((res) => setTimeout(res, wait));
  }
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`Microsoft Graph ${path} HTTP ${r.status}${detail ? `: ${detail.slice(0, 160)}` : ""}`);
  }
  return r.json();
}

/** Retries on Graph throttling (429 / 503) before a request counts as failed. */
export const GRAPH_RETRY_MAX = 3;

/** Milliseconds to wait. A past or unreadable Retry-After uses backoff. */
export function retryAfterMs(header, attempt, now = Date.now()) {
  const text = String(header ?? "").trim();
  const numeric = Number(text);
  if (text && Number.isFinite(numeric) && numeric > 0) return Math.min(numeric, 30) * 1000;
  const parsed = Date.parse(text);
  if (text && Number.isFinite(parsed)) {
    const delay = parsed - now;
    if (delay > 0) return Math.min(delay, 30000);
  }
  return Math.min(1000 * 2 ** attempt, 8000);
}

function _retryAfterMs(r, attempt) {
  return retryAfterMs(r?.headers?.get?.("Retry-After"), attempt);
}

function _splitId(id) {
  const s = String(id || "");
  const i = s.indexOf(":");
  return i < 0 ? { driveId: s, itemId: "" } : { driveId: s.slice(0, i), itemId: s.slice(i + 1) };
}

function _pathOf(raw) {
  // parentReference.path looks like "/drives/<id>/root:/Tender Drawings".
  const p = String(raw?.parentReference?.path || "");
  const cut = p.indexOf("root:");
  return cut < 0 ? "" : p.slice(cut + 5).replace(/^\//, "");
}

/** Team hostname from a personal OneDrive URL (`mdcc-my.sharepoint.com` → `mdcc.sharepoint.com`). */
function _orgHost(webUrl) {
  try {
    const host = new URL(String(webUrl || "")).hostname;
    if (/-my\.sharepoint\.com$/i.test(host)) {
      return host.replace(/-my\.sharepoint\.com$/i, ".sharepoint.com");
    }
    if (/\.sharepoint\.com$/i.test(host)) return host;
  } catch {
    /* ignore */
  }
  return "";
}

function _tenantHint(webUrl) {
  const host = _orgHost(webUrl);
  return host ? host.replace(/\.sharepoint\.com$/i, "") : "";
}

function _looksText(mime, name) {
  const m = String(mime || "").toLowerCase();
  const n = String(name || "").toLowerCase();
  if (m.startsWith("text/") || /json|xml|csv|svg/.test(m)) return true;
  return /\.(txt|csv|json|xml|md|html|ifc|step|stp)$/i.test(n);
}

/** Sites this employee can actually open — Followed-only missed team libraries. */
async function _accessibleSites(deps, odWebUrl) {
  const seen = new Set();
  const rows = [];
  const add = (s) => {
    const id = String(s?.id || "");
    if (!id || seen.has(id)) return;
    seen.add(id);
    rows.push(s);
  };
  try {
    const followed = await _graphJson(
      "/me/followedSites?$select=id,displayName,webUrl",
      deps,
    );
    for (const s of Array.isArray(followed?.value) ? followed.value : []) add(s);
  } catch {
    /* followed is optional */
  }
  const host = _orgHost(odWebUrl);
  if (host) {
    try {
      add(await _graphJson(`/sites/${host}`, deps));
    } catch {
      /* root site optional */
    }
  }
  const queries = ["*", _tenantHint(odWebUrl)].filter(
    (q, i, a) => q && a.indexOf(q) === i,
  );
  for (const q of queries) {
    if (rows.length >= SITES_CAP) break;
    try {
      const found = await _graphJson(`/sites?search=${encodeURIComponent(q)}`, deps);
      for (const s of Array.isArray(found?.value) ? found.value : []) add(s);
    } catch {
      /* search is optional — OneDrive alone is still a valid workspace */
    }
  }
  return rows.slice(0, SITES_CAP);
}

async function _fileBytes(driveId, itemId, raw, deps) {
  const doFetch = deps?.fetch || fetch;
  const direct = raw?.["@microsoft.graph.downloadUrl"] || "";
  if (direct) {
    try {
      const r = await doFetch(direct, { cache: "no-store" });
      if (r.ok) return r.arrayBuffer();
    } catch {
      /* fall through to /content */
    }
  }
  try {
    const t = await _token(deps);
    const r = await doFetch(
      `${GRAPH}/drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(itemId)}/content`,
      { headers: { Authorization: `Bearer ${t}` }, cache: "no-store" },
    );
    if (r.ok) return r.arrayBuffer();
  } catch {
    /* content is best-effort; provenance still records the pull */
  }
  return null;
}

function _toItem(driveId, raw) {
  const isFolder = Boolean(raw?.folder);
  const base = normalizeItem({
    id: `${driveId}:${raw?.id || ""}`,
    name: raw?.name || "",
    kind: isFolder ? ITEM_KIND.FOLDER : ITEM_KIND.FILE,
    sizeBytes: raw?.size || 0,
    modified: raw?.lastModifiedDateTime || "",
    // Human label only — change detection runs on cTag / eTag (P2).
    revisionTag: String(raw?.lastModifiedDateTime || "").slice(0, 10),
    eTag: raw?.eTag || "",
    cTag: raw?.cTag || "",
    webUrl: raw?.webUrl || "",
    mimeType: raw?.file?.mimeType || "",
  });
  return {
    ...base,
    driveId,
    libraryId: driveId,
    parentId: raw?.parentReference?.id ? `${driveId}:${raw.parentReference.id}` : driveId,
    path: _pathOf(raw),
    itemCount: isFolder ? raw?.folder?.childCount : undefined,
    meta: isFolder && raw?.folder?.childCount != null ? `${raw.folder.childCount} items` : "",
    downloadUrl: raw?.["@microsoft.graph.downloadUrl"] || "",
  };
}

/**
 * Build the per-employee provider. `deps` (tests only) can inject
 * `fetch` / `getAccessToken`.
 * @returns {object} a WorkspaceFileProvider
 */
export function createDelegatedGraphProvider(deps = {}) {
  return {
    source: "delegated",

    /** OneDrive first, then team sites this employee can open (not only Followed). */
    async listLibraries() {
      const libs = [];
      const seenDrives = new Set();
      const pushLib = (row) => {
        const id = String(row?.id || "");
        if (!id || seenDrives.has(id)) return;
        seenDrives.add(id);
        libs.push(row);
      };
      let me = null;
      try {
        me = await _graphJson("/me/drive?$select=id,name,webUrl,owner", deps);
        if (me?.id) {
          pushLib({
            id: me.id,
            driveId: me.id,
            name: "My files (OneDrive)",
            kind: "library",
            webUrl: me.webUrl || "",
            siteId: "",
            siteName: "Your Microsoft account",
          });
        }
      } catch (e) {
        // Surface auth problems (consent missing) instead of a silent empty list.
        if (!libs.length) throw e;
      }
      const rows = await _accessibleSites(deps, me?.webUrl || "");
      await Promise.all(
        rows.map(async (s) => {
          try {
            const d = await _graphJson(
              `/sites/${encodeURIComponent(s.id)}/drive?$select=id,name,webUrl`,
              deps,
            );
            if (d?.id) {
              pushLib({
                id: d.id,
                driveId: d.id,
                name: `${s.displayName || d.name || "Site"} — ${d.name || "Documents"}`,
                kind: "library",
                webUrl: d.webUrl || s.webUrl || "",
                siteId: s.id,
                siteName: s.displayName || "",
              });
            }
          } catch {
            /* one bad site never hides the rest */
          }
        }),
      );
      return libs;
    },

    async listFolder(folderId) {
      const { driveId, itemId } = _splitId(folderId);
      if (!driveId) return [];
      const root = itemId ? `items/${encodeURIComponent(itemId)}` : "root";
      const first = await _graphJson(
        `/drives/${encodeURIComponent(driveId)}/${root}/children?$top=${PAGE_TOP}&$select=id,name,size,lastModifiedDateTime,eTag,cTag,webUrl,file,folder,parentReference`,
        deps,
      );
      const { values, meta } = await followOdataPages(first, (url) => _graphJson(url, deps));
      return attachListCaps(values.map((raw) => _toItem(driveId, raw)), meta);
    },

    async getItem(id) {
      const { driveId, itemId } = _splitId(id);
      if (!driveId || !itemId) return null;
      // No $select — Graph omits @microsoft.graph.downloadUrl when you restrict fields.
      const raw = await _graphJson(
        `/drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(itemId)}`,
        deps,
      );
      const item = _toItem(driveId, raw);
      if (item.kind === ITEM_KIND.FILE) {
        const bytes = await _fileBytes(driveId, itemId, raw, deps);
        if (bytes) {
          item.contentBytes = bytes;
          if (_looksText(item.mimeType, item.name)) {
            item.contentText = new TextDecoder("utf-8").decode(bytes);
          }
        }
      }
      return item;
    },

    async findByName(folderId, name) {
      const children = await this.listFolder(folderId);
      const want = String(name || "").toLowerCase();
      const hit = children.find((c) => String(c.name || "").toLowerCase() === want);
      if (hit) return hit;
      // listFolder already pages (10 × 200). null here used to look like
      // "confirmed absent" when remaining siblings were not listed.
      if (children.list_truncated) {
        throw new Error(
          "SharePoint find: folder list was truncated — remaining siblings were not searched.",
        );
      }
      return null;
    },

    async putItem() {
      throw new Error(
        "Send-back is off for the personal Microsoft workspace — download instead.",
      );
    },
  };
}

