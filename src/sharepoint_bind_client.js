/**
 * Bid SharePoint bind client — PUT/GET binding with named failures.
 *
 * Field 2026-09-21: every non-signin miss used to paint "the server did not
 * store a folder id" even when Graph never ran (Copy-link parse, file URL,
 * no bid). This module keeps the gateway message and a support id.
 */

import { tr } from "./i18n.js";
import {
  STORAGE_KEY_BIND_URL,
  currentAuthEpoch,
  subscribeAuthSession,
} from "./credential_session.js";
import "./session_work_logout.js";
import {
  keyForRetryableWrite,
  settleRetryableWrite,
  withIdempotencyKey,
} from "./idempotency_header.js";
import { resolveGatewayAuth } from "./gateway_settings.js";

export const BIND_URL_STORAGE = STORAGE_KEY_BIND_URL;

export const BIND_NO_PREFIX = "Could not bind because no bid is open. Open a bid, then Bind.";
export const BIND_SIGN_IN = "Could not bind because sign-in is required. Sign in, then Bind.";
export const BIND_UNREAD =
  "Could not bind because the server did not store a folder id. Check the URL, then Bind.";
export const BIND_FILE =
  "That link is a file, not a folder. Open the parent folder in SharePoint and paste the folder URL.";
export const BIND_URL =
  "Could not bind because that is not a folder URL. Paste the browser address of the folder (sites/…/folder), or a folder sharing link.";
export const BIND_SHARING =
  "Could not resolve that sharing link. Open the folder in SharePoint and paste the address-bar URL (sites/…/folder), or retry Bind.";
export const BIND_PERMISSION =
  "The gateway app cannot read that library. Signed-in Bind uses your Microsoft account — Sign in, then Bind again. If ops must use the app, grant Sites.Selected on that site only — never tenant-wide Sites.Read.All.";
export const BIND_DELEGATED_PERMISSION =
  "Your Microsoft account cannot read that library. Open the folder in SharePoint with this account, or ask the owner to share it with you, then Bind again.";
export const BIND_CONSENT =
  "Could not use SharePoint because Microsoft has not granted this account file access yet. Sign in again and accept SharePoint access, then Bind.";
export const BIND_EXPIRED =
  "Could not use SharePoint because the Microsoft file token expired. Sign in again, then Bind.";
export const BIND_WRONG_AUD =
  "Could not use SharePoint because that Microsoft token is not a Graph file token. Sign in again, then Bind.";
export const BIND_WRONG_TENANT =
  "Could not use SharePoint because that Microsoft account is not in this firm's directory. Sign in with the invited work email, then Bind.";
export const BIND_SUBJECT =
  "Could not use SharePoint because the file token is not for the signed-in account. Sign in again, then Bind.";
export const BIND_OBO =
  "The gateway could not exchange this sign-in for SharePoint access. An administrator consents delegated Sites.Read.All on the platform's app registration, or you Sign in and accept SharePoint access, then Bind.";
export const BIND_SIGN_IN_PATH = "Sign in with Microsoft →";
export const BIND_SIGN_IN_AGAIN = "Sign in, then Bind again →";
export const BIND_CREDENTIALS =
  "Could not bind because SharePoint gateway credentials are not set. Ops sets OPENCLAW_SHAREPOINT_* then Bind again.";
export const BIND_PERSIST =
  "Could not store the binding. The previous connection is unchanged.";
export const BIND_SWITCHED =
  "Bound on the bid that was open when Bind started. Switch back to that bid to Pull.";
export const PULL_NO_BID =
  "Name the bid, then Pull. The files you selected stay ticked.";
export const PULL_NO_BIND =
  "Could not pull because this bid has no SharePoint bind. Paste the folder URL (Bind), then Pull.";
export const PULL_SWITCHED =
  "Pulled into the bid that was open when Pull started. Switch back to that bid to see the files.";

const COPY = {
  url_file: BIND_FILE,
  url_invalid: BIND_URL,
  url_sharing: BIND_SHARING,
  permission: BIND_PERMISSION,
  credentials: BIND_CREDENTIALS,
  persist: BIND_PERSIST,
  graph_folder: BIND_SHARING,
  graph_site: BIND_SHARING,
  graph_drive: BIND_SHARING,
  sign_in: BIND_SIGN_IN,
  consent: BIND_CONSENT,
  expired: BIND_EXPIRED,
  wrong_audience: BIND_WRONG_AUD,
  wrong_tenant: BIND_WRONG_TENANT,
  subject_mismatch: BIND_SUBJECT,
  obo_failed: BIND_OBO,
  no_prefix: BIND_NO_PREFIX,
  unread: BIND_UNREAD,
};

const SIGN_IN_REASONS = new Set([
  "consent",
  "sign_in",
  "expired",
  "wrong_audience",
  "subject_mismatch",
  "wrong_tenant",
  "obo_failed",
]);

export function bindRecoveryPathway(out) {
  const reason = String(out?.reason || "");
  const identity = String(out?.identity || "");
  const signIn = () => {
    try {
      window.dispatchEvent(
        new CustomEvent("luxon:request-sign-in", { detail: { source: "bind_identity" } }),
      );
    } catch {
      /* ignore */
    }
  };
  if (SIGN_IN_REASONS.has(reason)) {
    return { label: tr(BIND_SIGN_IN_PATH), payload: { id: "chat" }, onClick: signIn };
  }
  if (reason === "permission") {
    return {
      label: tr(identity === "delegated" ? BIND_SIGN_IN_AGAIN : BIND_SIGN_IN_PATH),
      payload: { id: "bid_upload", route: "sharepoint" },
      onClick: signIn,
    };
  }
  return { label: tr("Open Bind →"), payload: { id: "bid_upload", route: "sharepoint" } };
}

export function rememberBindUrl(url) {
  const pasted = String(url || "").trim();
  try {
    if (!pasted) {
      sessionStorage.removeItem(BIND_URL_STORAGE);
      return;
    }
    sessionStorage.setItem(
      BIND_URL_STORAGE,
      JSON.stringify({ url: pasted, epoch: currentAuthEpoch() }),
    );
  } catch {
    /* private mode */
  }
}

export function readRememberedBindUrl() {
  try {
    const raw = String(sessionStorage.getItem(BIND_URL_STORAGE) || "").trim();
    if (!raw) return "";
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && parsed.url) {
        if (Number(parsed.epoch || 0) !== currentAuthEpoch()) {
          sessionStorage.removeItem(BIND_URL_STORAGE);
          return "";
        }
        return String(parsed.url || "").trim();
      }
    } catch {
      /* leftover raw URL from before epoch stamp */
    }
    if (currentAuthEpoch() !== 0) {
      sessionStorage.removeItem(BIND_URL_STORAGE);
      return "";
    }
    return raw;
  } catch {
    return "";
  }
}

export function clearRememberedBindUrl() {
  try {
    sessionStorage.removeItem(BIND_URL_STORAGE);
  } catch {
    /* private mode */
  }
}

export function supportIdBit(requestId) {
  const rid = String(requestId || "").trim();
  return rid ? ` Support id ${rid}.` : "";
}

function bidBindingPath(prefix) {
  const clean = String(prefix || "").trim().replace(/\/+$/, "");
  if (!clean) return "";
  return `/v1/bids/${encodeURIComponent(clean).replace(/%2F/g, "/")}/sharepoint/binding`;
}

export function bindFailureLine(out) {
  const reason = String(out?.reason || "unread");
  const fromServer = String(out?.message || "").trim();
  const stock = COPY[reason] || BIND_UNREAD;
  const head = fromServer || tr(stock);
  return `${head}${supportIdBit(out?.requestId)}`;
}

export function classifyBindFailure(status, body, requestId) {
  const detail = body && typeof body === "object" ? body.detail : body;
  let code = "";
  let message = "";
  let identity = "";
  let stage = "";
  let rid = String(requestId || "").trim();
  if (detail && typeof detail === "object") {
    code = String(detail.code || "").trim();
    message = String(detail.message || "").trim();
    identity = String(detail.identity || "").trim();
    stage = String(detail.stage || "").trim();
    if (!rid) rid = String(detail.request_id || "").trim();
  } else if (typeof detail === "string") {
    message = detail.trim();
  }
  if (SIGN_IN_REASONS.has(code)) {
    return {
      row: null,
      reason: code,
      message: message || tr(COPY[code] || BIND_CONSENT),
      requestId: rid,
      code,
      identity,
      stage,
    };
  }
  if (status === 401 || status === 403 || code === "permission") {
    const delegated = identity === "delegated";
    return {
      row: null,
      reason: code === "permission" || status === 403 ? "permission" : "sign_in",
      message:
        message ||
        tr(delegated ? BIND_DELEGATED_PERMISSION : status === 403 || code === "permission" ? BIND_PERMISSION : BIND_SIGN_IN),
      requestId: rid,
      code,
      identity,
      stage,
    };
  }
  const reason = code || (status === 503 ? "credentials" : status === 422 ? "url_invalid" : status >= 500 ? "persist" : "unread");
  return {
    row: null,
    reason,
    message: message || tr(COPY[reason] || BIND_UNREAD),
    requestId: rid,
    code: code || reason,
    identity,
    stage,
  };
}

async function _readBinding(prefix, init, hooks = {}) {
  const path = bidBindingPath(prefix);
  if (!path) return { row: null, reason: "no_prefix", message: tr(BIND_NO_PREFIX), requestId: "" };
  const resolveAuth = hooks.resolveAuth || resolveGatewayAuth;
  const doFetch = hooks.fetchImpl || fetch;
  const auth = await resolveAuth();
  if (!auth || !auth.configured) throw new Error("Gateway not configured.");
  let assertion = {};
  if (init.method === "PUT") {
    const graphHeaders =
      hooks.graphHeaders ||
      (await import("./sharepoint_graph_assertion.js")).graphAssertionHeaders;
    assertion = await graphHeaders(hooks);
  }
  const r = await doFetch(String(auth.gatewayUrl || "").replace(/\/+$/, "") + path, {
    mode: "cors",
    cache: "no-store",
    ...init,
    headers: {
      Authorization: auth.authorization,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...assertion,
      ...(init.headers || {}),
    },
  });
  const requestId = r.headers?.get?.("X-Request-Id") || r.headers?.get?.("x-request-id") || "";
  if (init.method !== "PUT" && r.status === 404) {
    return { row: null, reason: "unbound", requestId, message: "" };
  }
  let body = null;
  try {
    body = await r.json();
  } catch {
    body = null;
  }
  if (!r.ok) return classifyBindFailure(r.status, body, requestId);
  const folderId = String(body?.folderId || "").trim();
  if (!folderId) {
    return {
      row: null,
      reason: init.method === "PUT" ? "persist" : "unbound",
      message: tr(init.method === "PUT" ? BIND_PERSIST : ""),
      requestId,
    };
  }
  return { row: body, reason: "", requestId };
}

export async function getBidBinding(prefix, hooks = {}) {
  try {
    return await _readBinding(prefix, {}, hooks);
  } catch {
    return { row: null, reason: "unread", message: tr(BIND_UNREAD), requestId: "" };
  }
}

export async function putBidBinding(prefix, url, hooks = {}) {
  const pasted = String(url || "").trim();
  if (!pasted) return { row: null, reason: "need_url", message: "", requestId: "" };
  rememberBindUrl(pasted);
  const fp = `bind:${prefix}:${pasted}`;
  const key = keyForRetryableWrite(fp, `sharepoint-bind:${prefix}`);
  try {
    const out = await _readBinding(
      prefix,
      {
        method: "PUT",
        body: JSON.stringify({ url: pasted }),
        headers: withIdempotencyKey({}, key),
      },
      hooks,
    );
    settleRetryableWrite(fp, out?.row ? 200 : 422);
    if (out?.row) clearRememberedBindUrl();
    return out;
  } catch {
    return { row: null, reason: "unread", message: tr(BIND_UNREAD), requestId: "" };
  }
}

subscribeAuthSession((detail) => {
  if (detail?.type !== "logout") return;
  clearRememberedBindUrl();
  try {
    if (typeof document === "undefined") return;
    for (const input of document.querySelectorAll("[data-role='tuesday-arrive-bind-url']")) {
      input.value = "";
    }
  } catch {
    /* painted Bind field hide is best-effort */
  }
});
