/**
 * LLM-panel gateway calls — TARGET_STATE P11 T2.
 * Split so the frozen panel does not grow.
 */

import { fetchWithDeadline } from "./fetch_deadline.js";

/**
 * Fetch the document_control summary from the gateway. Returns null on any
 * error -- the LLM context is sent without it and the model is told the
 * summary is missing.
 *
 * @param {string} gatewayUrl
 * @param {string} authorization
 * @param {string} prefix     bid prefix (no trailing slash)
 * @returns {Promise<object | null>}
 */
export async function fetchDocumentControlSummary(gatewayUrl, authorization, prefix) {
  if (!prefix) return null;
  const url =
    gatewayUrl.replace(/\/+$/, "") +
    "/v1/document-control?prefix=" +
    encodeURIComponent(prefix);
  try {
    const r = await fetchWithDeadline(url, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: authorization },
    });
    if (!r.ok) return null;
    const data = await r.json();
    return data && typeof data.summary === "object" ? data.summary : null;
  } catch {
    return null;
  }
}

export async function fetchChatTools(auth) {
  const url = auth.gatewayUrl.replace(/\/+$/, "") + "/v1/chat/tools";
  const r = await fetchWithDeadline(url, {
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization },
  });
  if (!r.ok) {
    throw new Error(`HTTP ${r.status}`);
  }
  return r.json();
}

export async function postViewerFeedback(auth, ctx, message) {
  const prefix = String(ctx.spacesKeyPrefixForApi || ctx.spacesKeyPrefix || "").replace(/\/+$/, "");
  if (!prefix) {
    throw new Error("missing spaces key prefix");
  }
  const url = auth.gatewayUrl.replace(/\/+$/, "") + "/v1/viewer/feedback";
  const manifestUrl =
    String(ctx.manifestUrl || "").trim() ||
    String(ctx.activeManifestUrl || "").trim() ||
    "";
  const r = await fetchWithDeadline(url, {
    method: "POST",
    mode: "cors",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: auth.authorization,
    },
    body: JSON.stringify({
      key_prefix: prefix,
      message: String(message || "").slice(0, 4000),
      kind: "viewer_feedback",
      compute_run_id: ctx.computeRunId || "",
      scene_id: ctx.activeSceneId || "",
      speckle_version_id: ctx.speckleVersionId || "",
      manifest_url: manifestUrl,
      picked_entity_ids: ctx.pickedEntityId ? [ctx.pickedEntityId] : [],
      ifc_global_ids: ctx.pickedEntityGlobalId ? [ctx.pickedEntityGlobalId] : [],
    }),
  });
  if (!r.ok) {
    let detail = "";
    try {
      detail = await r.text();
    } catch {
      /* ignore */
    }
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 240)}` : ""}`);
  }
  return r.json();
}

export async function postViewerNote(auth, ctx, message) {
  const prefix = String(ctx.spacesKeyPrefixForApi || ctx.spacesKeyPrefix || "").replace(/\/+$/, "");
  if (!prefix) {
    throw new Error("missing spaces key prefix");
  }
  const url = auth.gatewayUrl.replace(/\/+$/, "") + "/v1/viewer-notes";
  const r = await fetchWithDeadline(url, {
    method: "POST",
    mode: "cors",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: auth.authorization,
    },
    body: JSON.stringify({
      key_prefix: prefix,
      message: String(message || "").slice(0, 4000),
      compute_run_id: ctx.computeRunId || "",
      scene_id: ctx.activeSceneId || "",
      picked_entity_ids: ctx.pickedEntityId ? [ctx.pickedEntityId] : [],
      ifc_global_ids: ctx.pickedEntityGlobalId ? [ctx.pickedEntityGlobalId] : [],
    }),
  });
  if (!r.ok) {
    throw new Error(`HTTP ${r.status}`);
  }
  return r.json();
}
