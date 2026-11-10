/**
 * Open the bid's bound SharePoint folder. The gateway authorizes the prefix.
 * This module does not browse sites or libraries.
 */
import { resolveGatewayAuth } from "./gateway_settings.js";
import { attachListCaps, parseChildrenBody } from "./workspace/graph_odata_page.js";
import { normalizeItem } from "./workspace/workspace_provider.js";

export function boundFolderNode(row) {
  const drive = String(row?.driveId || row?.drive_id || "").trim();
  const folder = String(row?.folderId || row?.folder_id || "").trim();
  if (!drive || drive === "0" || !folder || folder === "0") return null;
  const id = folder.includes(":") ? folder : `${drive}:${folder}`;
  let name = "Bound folder";
  const web = String(row?.webUrl || row?.web_url || "").trim();
  if (web) {
    try {
      const tail = decodeURIComponent(web.split("/").filter(Boolean).pop() || "");
      if (tail) name = tail;
    } catch {
      /* keep Bound folder */
    }
  }
  return { id, name, kind: "folder" };
}

function _detail(text) {
  const raw = String(text || "");
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.detail === "string") return parsed.detail;
    if (parsed && parsed.detail && typeof parsed.detail === "object") {
      return JSON.stringify(parsed.detail);
    }
  } catch {
    /* plain text */
  }
  return raw;
}

/**
 * @param {string} folderId
 * @param {string} prefix
 * @param {{ resolveAuth?: Function, fetchImpl?: Function, graphHeaders?: Function }} [hooks]
 */
export async function listBoundChildren(folderId, prefix, hooks = {}) {
  const resolveAuth = hooks.resolveAuth || resolveGatewayAuth;
  const auth = await resolveAuth();
  if (!auth?.configured) {
    throw new Error("Not connected — open Chat → Settings and set Service URL + access token.");
  }
  const graphHeaders =
    hooks.graphHeaders ||
    (await import("./sharepoint_graph_assertion.js")).graphAssertionHeaders;
  const assertion = await graphHeaders(hooks);
  const path =
    "/v1/workspace/sharepoint/folders/bound/children" +
    `?folder=${encodeURIComponent(String(folderId || ""))}` +
    `&prefix=${encodeURIComponent(String(prefix || ""))}`;
  const base = String(auth.gatewayUrl || "").replace(/\/+$/, "");
  const fetchImpl = hooks.fetchImpl || fetch;
  const response = await fetchImpl(base + path, {
    mode: "cors",
    cache: "no-store",
    headers: {
      Authorization: auth.authorization,
      ...(assertion || {}),
    },
  });
  if (!response.ok) {
    const detail = _detail(await response.text().catch(() => "")).slice(0, 200);
    throw new Error(
      `SharePoint workspace ${path} HTTP ${response.status}${detail ? `: ${detail}` : ""}`,
    );
  }
  const data = await response.json();
  const { items, meta } = parseChildrenBody(data);
  return attachListCaps(
    (items || []).map((item) => ({ ...item, ...normalizeItem(item) })),
    meta,
  );
}
