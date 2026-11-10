/**
 * Why a signed-in tab still cannot call the gateway.
 *
 * Open Bid sends the Entra ID token. Pull sends the Graph access token.
 * Those can diverge: the header shows a Microsoft account, SharePoint
 * moves files, and Versions never leaves the browser.
 */

import { getActiveAccount } from "./auth.js";
import { buildStamp } from "./build_stamp.js";
import { credentialsAreFresh } from "./credential_session.js";
import { tr } from "./i18n.js";

const NOT_CONNECTED =
  "Not connected — open Chat → Settings and set Service URL + access token.";

/** @returns {{ signedIn: boolean, credentialsFresh: boolean }} */
export function assistantDisconnectState() {
  let signedIn = false;
  try {
    signedIn = Boolean(getActiveAccount());
  } catch {
    signedIn = false;
  }
  let fresh = true;
  try {
    fresh = credentialsAreFresh();
  } catch {
    fresh = true;
  }
  return { signedIn, credentialsFresh: fresh };
}

/** Message thrown before any Versions request, plus one next action. */
export function versionsUnconfiguredMessage() {
  const session = assistantDisconnectState();
  if (!session.credentialsFresh) {
    return tr("This tab was signed out. Sign in again, then open Versions.");
  }
  if (session.signedIn) {
    let who = "";
    try {
      const account = getActiveAccount();
      who = account?.username || account?.name || "";
    } catch {
      who = "";
    }
    const base = tr(
      "Signed in, but this tab has no gateway session. Sign in again, then open Versions.",
    );
    return who ? `${base} (${who})` : base;
  }
  return tr(NOT_CONNECTED);
}

function _raw(err) {
  return String(err && err.message ? err.message : err || "");
}

function _isBidMoved(err) {
  return Boolean(err && (err.code === "bid_moved" || err.name === "BidMoved"));
}

function _isDeadline(err) {
  return Boolean(err && (err.code === "deadline_timeout" || err.name === "TimeoutError"));
}

function _timeoutLine(what) {
  if (what === "bids") return tr("The bid list timed out. Retry reads it again.");
  if (what === "versions") return tr("The version list timed out. Retry reads it again.");
  if (what === "files") return tr("The file list timed out. Refresh this list.");
  return tr("The project list timed out. Retry reads it again.");
}

/**
 * A deadline and a bid change both abort the browser read. They are not
 * an unreachable gateway, and the raw "signal is aborted" line is not a cause.
 * @param {unknown} err
 */
export function versionsLoadNeedsRetry(err) {
  if (_isBidMoved(err) || _isDeadline(err)) return true;
  const name = String(err && err.name ? err.name : "");
  if (name === "AbortError") return true;
  return /signal is aborted|operation was aborted|aborted without reason/i.test(_raw(err));
}

/**
 * Paint the real Versions failure. Known cases name one next action.
 * Anything else keeps the HTTP line so a new refusal stays visible.
 * @param {unknown} err
 * @param {"projects"|"bids"|"versions"|"files"} [what]
 */
export function versionsLoadFailure(err, what = "projects") {
  const raw = _raw(err);
  if (/signed out|no gateway session|Not connected — open Chat/i.test(raw)) return raw;
  if (_isBidMoved(err)) {
    return tr("This list stopped because the open bid changed. Open Versions for the bid now showing.");
  }
  if (_isDeadline(err)) {
    return _timeoutLine(what);
  }
  if (versionsLoadNeedsRetry(err)) {
    return tr("The list request stopped before it finished. Open Versions again.");
  }
  if (/failed to fetch|networkerror|network error|network request failed|load failed/i.test(raw)) {
    return tr("The gateway is unreachable. Check the connection, then open Versions again.");
  }
  // A server body that says "timeout" is not the browser deadline. Read the
  // status first so HTTP 502 stays HTTP 502.
  const http = raw.match(/HTTP\s+(\d+)\s*(?::\s*([\s\S]*))?/i);
  if (http) {
    const status = http[1];
    const detail = String(http[2] || "").trim();
    if (status === "401" && /token expired|expired token/i.test(detail)) {
      return `${tr("Your sign-in expired. Sign in again.")} (HTTP ${status})`;
    }
    if (status === "401" || /missing bearer/i.test(detail)) {
      return `${tr("Not signed in. Sign in with Microsoft, then open Versions.")} (HTTP ${status})`;
    }
    if (status === "403") {
      return `${tr("No access to this project. Ask an admin to grant this account, then open Versions again.")} (HTTP ${status})`;
    }
    // FE-014: a gateway that is busy answers 502/503/504 with an HTML page, not a reason.
    if (status === "502" || status === "503" || status === "504") {
      return `${tr("The server is busy reading the bid list. Wait a few seconds, then open Versions again — the next try answers from the list it just read.")} (HTTP ${status})`;
    }
    if (status === "409" && /unread|could not be read/i.test(detail)) {
      return `${tr("The bid list couldn't be read. Open Versions again in a moment.")} (HTTP ${status})`;
    }
    const httpLabel = _listLabel(what);
    return `${httpLabel} (HTTP ${status})`;
  } else if (/\btimeout\b|timed out/i.test(raw) && !/aborted/i.test(raw)) {
    return _timeoutLine(what);
  }
  return `${_listLabel(what)}: ${raw}`;
}

function _listLabel(what) {
  if (what === "bids") return tr("Could not load bids");
  if (what === "versions") return tr("Could not load versions");
  if (what === "files") return tr("Could not load files");
  return tr("Could not load projects");
}

/** JSON body of a busy gateway, for the copy report only. HTML stays out. */
export function versionsLoadJsonReason(err) {
  const http = _raw(err).match(/HTTP\s+(502|503|504)\s*(?::\s*([\s\S]*))?/i);
  if (!http) return "";
  const detail = String(http[2] || "").trim();
  if (!detail.startsWith("{") && !detail.startsWith("[")) return "";
  return detail.slice(0, 240);
}

/** HTTP 401 whose body says the Microsoft token expired. */
export function isExpiredSignIn(err) {
  const http = _raw(err).match(/HTTP\s+(\d+)\s*(?::\s*([\s\S]*))?/i);
  if (!http || http[1] !== "401") return false;
  return /token expired|expired token/i.test(String(http[2] || ""));
}

function _requestSignIn() {
  try {
    window.dispatchEvent(new CustomEvent("luxon:request-sign-in", { detail: { source: "token_expired" } }));
  } catch {
    /* the button is the fix */
  }
}

function _holdPoll() {
  try {
    window.__ph = 1;
  } catch {
    /* no window */
  }
}

/** Gateway said 401 or this tab has no session. Everything else stays on Versions. */
export function versionsLoadSessionRefusal(err) {
  const raw = _raw(err);
  if (/signed out|no gateway session|Not connected — open Chat/i.test(raw)) return true;
  const http = raw.match(/HTTP\s+(\d+)/i);
  if (http && http[1] === "401") return true;
  return /missing bearer/i.test(raw) && (!http || http[1] === "401");
}

/** Status, time, and build — what Report this copies. */
export function versionsLoadReport(message, reason = "") {
  const stamp = buildStamp();
  const sha = String(stamp.sha || "").trim() || "dev";
  const extra = reason ? `\nreason: ${reason}` : "";
  return `${message}${extra}\ntime: ${new Date().toISOString()}\nsha: ${sha}`;
}

function paintVersionsLoadReport(statusEl, message, reason = "") {
  if (!statusEl || typeof statusEl.appendChild !== "function") return;
  const doc = statusEl.ownerDocument;
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "luxon-pathway-btn";
  btn.dataset.versionsReport = "1";
  const text = versionsLoadReport(message, reason);
  btn.dataset.versionsReportText = text;
  btn.textContent = tr("Report this");
  btn.addEventListener("click", () => {
    const write = typeof navigator !== "undefined" ? navigator.clipboard?.writeText?.(text) : null;
    Promise.resolve(write).then(
      () => {
        btn.textContent = tr("Copied");
      },
      () => {
        /* the report text stays on the button */
      },
    );
  });
  statusEl.appendChild(doc.createTextNode(" "));
  statusEl.appendChild(btn);
}

/**
 * Status plus the button that retries this list. Only a 401 or a missing
 * session opens Chat settings. Any other failure names the cause and copies
 * a report.
 * @param {unknown} err
 * @param {"projects"|"bids"|"versions"|"files"} what
 * @param {{
 *   setStatus?: Function,
 *   setNextStepStatus?: Function,
 *   renderActions?: Function,
 *   retry?: Function,
 *   statusEl?: HTMLElement,
 * }} hooks
 */
export function applyVersionsLoadFailure(err, what, hooks = {}) {
  const message = versionsLoadFailure(err, what);
  if (isExpiredSignIn(err)) {
    _holdPoll();
    hooks.renderActions?.("retry");
    hooks.setStatus?.(
      message,
      "versions-status-error",
      "",
      "Sign in",
      true,
      _requestSignIn,
    );
    return;
  }
  if (versionsLoadSessionRefusal(err)) {
    hooks.setNextStepStatus?.("not_connected", "versions-status-error", message);
    if (what === "projects") hooks.renderActions?.("disconnected");
    return;
  }
  // Phase 6: a timeout inside an open panel retries the list in place — "Open
  // Versions again" read as a link back to the panel already showing.
  const retryLabel = what === "files" ? tr("Refresh this list") : _isDeadline(err) ? tr("Retry") : tr("Open Versions again");
  hooks.setStatus?.(
    message,
    "versions-status-error",
    "",
    retryLabel,
    true,
    () => {
      try {
        hooks.retry?.();
      } catch {
        /* the click is the fix */
      }
    },
  );
  if (what === "projects") hooks.renderActions?.("retry");
  paintVersionsLoadReport(hooks.statusEl, message, versionsLoadJsonReason(err));
}

export function paintSignedInLoadFailure(host, err, retry) {
  if (!host) return;
  const expired = isExpiredSignIn(err);
  if (expired) _holdPoll();
  const doc = host.ownerDocument;
  const message = versionsLoadFailure(err, "files");
  host.replaceChildren();
  host.append(doc.createTextNode(message));
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "luxon-pathway-btn";
  btn.textContent = tr(expired ? "Sign in" : "Try again");
  btn.onclick = () => { try { (expired ? _requestSignIn : retry)(); } catch { /* click */ } };
  host.append(doc.createTextNode(" "), btn);
  if (!expired) paintVersionsLoadReport(host, message, versionsLoadJsonReason(err));
}
