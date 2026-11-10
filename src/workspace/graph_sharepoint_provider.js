/**
 * GraphSharePointProvider — the REAL half of the WorkspaceFileProvider seam.
 *
 * Implements the same 4+2 method contract as `mock_sharepoint_provider.js`
 * (`listLibraries` / `listFolder` / `getItem` / `putItem` + optional
 * `findByName`), but every call goes to the OpenClaw gateway's SharePoint
 * proxy (`/v1/workspace/sharepoint/...`). Signed-in calls send
 * `X-Luxon-Graph-Assertion` so Graph runs as the employee. Shared-bearer
 * stays the gateway app. Secrets stay server-side.
 *
 * The host picks mock vs Graph via `isGraphWorkspaceAvailable()` — one status
 * round-trip per session. When the gateway has SharePoint disabled (the
 * default), the viewer silently keeps the mock and nothing changes.
 */

import { gatewayUrl, resolveGatewayAuth } from "../gateway_settings.js";
import { fetchWithDeadline } from "../fetch_deadline.js";
import { bidContext } from "../state/stores.js";
import { attachListCaps, parseChildrenBody } from "./graph_odata_page.js";
import { normalizeItem } from "./workspace_provider.js";

async function _assertionHeaders(hooks = {}, write = false) {
  try {
    const graphHeaders =
      hooks.graphHeaders ||
      (await import("../sharepoint_graph_assertion.js")).graphAssertionHeaders;
    return await graphHeaders({ ...hooks, write });
  } catch {
    return {};
  }
}

async function _authedFetch(path, init = {}, hooks = {}) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) {
    throw new Error("Not connected — open Chat → Settings and set Service URL + access token.");
  }
  const assertion = await _assertionHeaders(hooks, String(init.method || "GET").toUpperCase() === "PUT");
  const r = await fetchWithDeadline(gatewayUrl(path), {
    mode: "cors",
    cache: "no-store",
    ...init,
    headers: {
      Authorization: auth.authorization,
      ...assertion,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers || {}),
    },
  });
  return r;
}

async function _json(path, init, hooks) {
  const r = await _authedFetch(path, init, hooks);
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`SharePoint workspace ${path} HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

/**
 * Re-normalize a proxy item through the shared contract normalizer (category
 * derivation etc.) while keeping the extra fields consumers rely on
 * (parentId / libraryId / path / downloadUrl / content*).
 */
function _toProviderItem(raw) {
  if (!raw || typeof raw !== "object") return raw;
  return { ...raw, ...normalizeItem(raw) };
}

/**
 * Recite the gateway's own reason (TARGET_STATE P1 — status with reasons).
 * SITE_IDS empty and a missing secret used to read identically as "switched off".
 * @param {unknown} reason `GET /status` `reason`
 * @returns {string}
 */
export function statusReasonText(reason) {
  switch (String(reason || "")) {
    case "site_ids_empty":
      return "tenant browse empty — Bind a library URL (SITE_IDS is not a second paste)";
    case "credentials_missing":
      return "gateway SharePoint lane has no Entra app credentials (tenant · client · secret)";
    case "disabled":
      return "gateway SharePoint proxy is switched off (OPENCLAW_SHAREPOINT_ENABLED)";
    default:
      return "gateway SharePoint proxy is switched off";
  }
}

/**
 * One status probe: does this gateway expose a usable Graph workspace?
 * Returns `{ enabled, writeEnabled, reason }`; ANY failure (gateway down,
 * route missing, auth not configured) reads as disabled so the mock remains
 * the default everywhere the proxy isn't deliberately switched on — but the
 * `reason` says WHY (JB-1b: an auth failure and a switched-off flag must not
 * look identical to the operator).
 *
 * @returns {Promise<{enabled: boolean, writeEnabled: boolean, reason: string}>}
 */
export async function isGraphWorkspaceAvailable(hooks = {}) {
  try {
    const r = await _authedFetch("/v1/workspace/sharepoint/status", {}, hooks);
    if (!r.ok) {
      return { enabled: false, writeEnabled: false, reason: `SharePoint status HTTP ${r.status}` };
    }
    const body = await r.json();
    const enabled = Boolean(body?.enabled);
    const named = String(body?.reason || "").trim();
    return {
      enabled,
      writeEnabled: Boolean(body?.write_enabled),
      reason: named ? statusReasonText(named) : enabled ? "" : statusReasonText(""),
    };
  } catch (e) {
    return { enabled: false, writeEnabled: false, reason: String((e && e.message) || e) };
  }
}

/**
 * Build the Graph-backed provider. Same shape the mock returns, so the
 * picker / pull / send-back / image-bank callers never know the difference.
 *
 * @returns {object} a WorkspaceFileProvider
 */
export function createGraphSharePointProvider(hooks = {}) {
  return {
    source: "graph",
    async listLibraries() {
      const libs = await _json("/v1/workspace/sharepoint/libraries", undefined, hooks);
      return Array.isArray(libs) ? libs : [];
    },

    /**
     * Send-back home: prefer a library whose name suggests models/data,
     * else the first allowlisted library root. Used by the host's
     * `_sendBackToWorkspace` (the mock's hardcoded id stays its fallback).
     */
    async defaultSendBackFolder() {
      const libs = await this.listLibraries();
      if (!Array.isArray(libs) || !libs.length) return "";
      const preferred = libs.find((l) => /model|data|output/i.test(String(l?.name || "")));
      return String((preferred || libs[0]).id || "");
    },

    async listFolder(folderId) {
      const data = await _json(
        `/v1/workspace/sharepoint/folders/${encodeURIComponent(String(folderId || ""))}/children`,
        undefined,
        hooks,
      );
      const { items, meta } = parseChildrenBody(data);
      return attachListCaps(items.map(_toProviderItem), meta);
    },

    async getItem(itemId) {
      const item = await _json(
        `/v1/workspace/sharepoint/items/${encodeURIComponent(String(itemId || ""))}`,
        undefined,
        hooks,
      );
      return _toProviderItem(item);
    },

    async findByName(folderId, name) {
      const r = await _authedFetch(
        `/v1/workspace/sharepoint/folders/${encodeURIComponent(String(folderId || ""))}/find?name=${encodeURIComponent(String(name || ""))}`,
        {},
        hooks,
      );
      if (r.status === 404) {
        const raw = await r.text().catch(() => "");
        let detail = raw;
        try {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed.detail === "string") detail = parsed.detail;
        } catch {
          /* FastAPI JSON or plain text */
        }
        // Gateway names a page-cap miss. null here used to look like
        // "confirmed absent" and send-back skipped the conflict dialog.
        if (/truncated/i.test(detail)) {
          throw new Error(
            "SharePoint find: folder list was truncated — remaining siblings were not searched.",
          );
        }
        return null;
      }
      if (!r.ok) {
        const detail = await r.text().catch(() => "");
        throw new Error(`SharePoint find HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
      }
      return _toProviderItem(await r.json());
    },

    async putItem(folderId, file, opts = {}) {
      const r = await _authedFetch(
        `/v1/workspace/sharepoint/folders/${encodeURIComponent(String(folderId || ""))}/items`,
        {
          method: "PUT",
          body: JSON.stringify({
            name: String(file?.name || ""),
            contentText: String(file?.contentText || ""),
            mode: String(opts.mode || "overwrite"),
            // F5: the active bid so the gateway can leave a bid-scoped send-back
            // receipt (server trace). Empty when no bid is open — receipt is
            // then workspace-global; never blocks the write.
            prefix: String(bidContext.get()?.keyPrefix || ""),
          }),
        },
        hooks,
      );
      if (r.status === 403) {
        // Read-only posture (Phase 4 write-back not enabled on this gateway).
        throw new Error(
          "Send-back is disabled: this gateway has SharePoint write-back switched off.",
        );
      }
      if (!r.ok) {
        const detail = await r.text().catch(() => "");
        throw new Error(`SharePoint write HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
      }
      return _toProviderItem(await r.json());
    },
  };
}

