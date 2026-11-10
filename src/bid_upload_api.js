/**
 * Bid upload gateway calls — sign + complete.
 *
 * Split from ``bid_upload.js`` so unit tests can exercise failure modes
 * (Failed to fetch, 403, 400, bad response shape) without mounting the panel.
 */

import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import {
  keyForRetryableWrite,
  settleRetryableWrite,
  withIdempotencyKey,
} from "./idempotency_header.js";
import { isPublishInFlightError, occupancyCompleteBody } from "./upload_inflight_ux.js";
import { warnUploadBatch } from "./bid_upload_support.js";

/**
 * Mint presigned POST policies for each file.
 * @param {string} keyPrefix
 * @param {Array<{ relPath: string, file: { size: number }, contentType: string, sourceType?: string }>} files
 * @returns {Promise<{ uploads: object[], per_file_byte_cap?: number }>}
 */
export async function requestSignedPolicies(keyPrefix, files) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) {
    throw new Error("Not connected — open Chat → Settings and set Service URL + access token.");
  }
  const url = gatewayUrl("/v1/uploads/sign");
  if (!url) {
    throw new Error("Not connected — open Chat → Settings and set Service URL + access token.");
  }
  let r;
  try {
    r = await fetchWithDeadline(url, {
      method: "POST",
      mode: "cors",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Authorization: auth.authorization,
      },
      body: JSON.stringify({
        key_prefix: keyPrefix,
        files: files.map((f) => ({
          rel_path: f.relPath,
          size: f.file.size,
          content_type: f.contentType,
          source_type: f.sourceType || "",
        })),
      }),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(
      /failed to fetch|networkerror|load failed|network ?error/i.test(msg)
        ? `Failed to fetch signing /v1/uploads/sign (gateway ${auth.gatewayUrl}). Check Chat → Settings: Service URL must be this site (e.g. https://www.mdcc.online), not a dead openclaw.* host.`
        : msg,
    );
  }
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`/v1/uploads/sign HTTP ${r.status}${detail ? `: ${detail.slice(0, 240)}` : ""}`);
  }
  const data = await r.json();
  if (!data || !Array.isArray(data.uploads) || data.uploads.length !== files.length) {
    throw new Error("Sign response missing uploads[] of expected length");
  }
  const { warnings } = warnUploadBatch(files);
  if (warnings.length && !Array.isArray(data.warnings)) data.warnings = warnings;
  return data;
}

/**
 * Register finished uploads with the gateway.
 * @param {string} keyPrefix
 * @param {Array<object>} files
 * @param {boolean} publishAfter
 * @param {string} [workspaceSessionId]
 */
function _completeFingerprint(keyPrefix, files, publishAfter, workspaceSessionId) {
  const rows = (files || []).map(
    (f) => `${f.relPath || ""}|${f.file?.size ?? f.size ?? ""}|${f.etag || ""}|${f.status || ""}`,
  );
  return `${keyPrefix}|${publishAfter ? 1 : 0}|${workspaceSessionId || ""}|${rows.join(";")}`;
}

export async function notifyComplete(keyPrefix, files, publishAfter, workspaceSessionId = "") {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) {
    throw new Error("Not connected — open Chat → Settings and set Service URL + access token.");
  }
  const url = gatewayUrl("/v1/uploads/complete");
  const sessionId = String(workspaceSessionId || "");
  const fp = _completeFingerprint(keyPrefix, files, false, sessionId);
  const idemKey = keyForRetryableWrite(fp, `upload-complete:${keyPrefix}`);
  let r;
  try {
    r = await fetchWithDeadline(url, {
      method: "POST",
      mode: "cors",
      cache: "no-store",
      headers: withIdempotencyKey(
        {
          "Content-Type": "application/json",
          Authorization: auth.authorization,
        },
        idemKey,
      ),
      body: JSON.stringify({
        key_prefix: keyPrefix,
        publish_after: false,
        workspace_session_id: sessionId,
        files: files.map((f) => ({
          rel_path: f.relPath,
          size: f.file.size,
          content_type: f.contentType,
          source_type: f.sourceType || "",
          status: f.status,
          etag: f.etag,
          message: f.message,
          provenance: f.provenance && typeof f.provenance === "object" ? f.provenance : null,
        })),
      }),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(
      /failed to fetch|networkerror|load failed|network ?error/i.test(msg)
        ? `Failed to fetch completing /v1/uploads/complete (gateway ${auth.gatewayUrl}). Check Chat → Settings Service URL.`
        : msg,
    );
  }
  settleRetryableWrite(fp, r.status);
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`/v1/uploads/complete HTTP ${r.status}${detail ? `: ${detail.slice(0, 240)}` : ""}`);
  }
  const data = await r.json().catch(() => ({}));
  const { warnings } = warnUploadBatch(files);
  if (warnings.length && data && typeof data === "object" && !Array.isArray(data.warnings)) {
    data.warnings = warnings;
  }
  if (!publishAfter) return data;
  try {
    const { postDryRun } = await import("./runtime_dryrun_client.js");
    const dry = await postDryRun(keyPrefix, "requested");
    const runId = String(dry?.publish?.run_id || dry?.run_id || "").trim();
    const queueState = String(dry?.queue_state || "").trim().toLowerCase();
    const operationId = String(dry?.operation_id || "").trim();
    const refused =
      dry?.accepted === false || queueState === "failed" || queueState === "interrupted";
    const admitted =
      !refused && dry?.accepted === true && (queueState === "queued" || queueState === "running");
    return {
      ...(data && typeof data === "object" ? data : {}),
      reprocess: true,
      idempotent_replay: dry?.idempotent_replay === true,
      publish_dispatched:
        dry?.ok !== false &&
        !refused &&
        Boolean(runId || dry?.publish?.status === "accepted" || admitted),
      queued: admitted && queueState === "queued" && !runId,
      queue_state: queueState,
      operation_id: operationId,
      refused,
      orchestrator: { run_id: runId },
      publish:
        dry?.publish ||
        (refused
          ? { status: queueState || "rejected", detail: String(dry?.detail || "").trim() }
          : {}),
    };
  } catch (err) {
    if (isPublishInFlightError(err)) return occupancyCompleteBody(data);
    throw err;
  }
}
