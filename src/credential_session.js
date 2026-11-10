/**
 * This-origin Luxon credential session.
 *
 * Manual gateway keys stay tab-only unless the operator ticks Remember.
 * Explicit sign-out increments a durable epoch so other same-origin tabs,
 * reloads, and in-flight token reads cannot revive the old key. This does
 * not revoke server-issued tokens on other devices.
 */

import { clearSoftIdentity } from "./email_signin.js";

export const STORAGE_KEY_AUTH_EPOCH = "luxon.auth.epoch";
export const STORAGE_KEY_AUTH_TAB_EPOCH = "luxon.auth.tabEpoch";
export const STORAGE_KEY_AUTH_CRED_AT = "luxon.auth.credAt";
export const STORAGE_KEY_AUTH_LOGIN_AT = "luxon.auth.loginAt";
export const AUTH_SESSION_CHANNEL = "luxon-auth-session";

export const STORAGE_KEY_TOKEN = "luxon.llm.bearerToken";
export const STORAGE_KEY_REMEMBER_DEVICE = "luxon.llm.rememberDevice";
/** Leftover upload banner + bid prefix. Not a credential; still this-session work. */
export const STORAGE_KEY_UPLOAD_STATUS = "luxon.upload.lastStatus";
/** Leftover SharePoint Bind folder URL. Not a grant; still this-session work. */
export const STORAGE_KEY_BIND_URL = "luxon:sharepoint-bind-url";
/** Mid-Process wait (prefix + run id). Survives refresh; cleared on sign-out. */
export const STORAGE_KEY_PROCESS_WAIT = "luxon.process.wait";

const DEVICE_SECRET_KEYS = [STORAGE_KEY_TOKEN, STORAGE_KEY_REMEMBER_DEVICE];

const _listeners = new Set();
let _watchInstalled = false;
let _channel = null;

function sessionGet(key) {
  try {
    return window.sessionStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function sessionSet(key, value) {
  try {
    if (value) window.sessionStorage.setItem(key, value);
    else window.sessionStorage.removeItem(key);
  } catch {
    /* privacy mode */
  }
}

function localGet(key) {
  try {
    return window.localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function localSet(key, value) {
  try {
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    /* privacy mode */
  }
}

function toEpoch(raw) {
  const n = Number.parseInt(String(raw || "0"), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** @returns {number} */
export function currentAuthEpoch() {
  return toEpoch(localGet(STORAGE_KEY_AUTH_EPOCH));
}

/** @returns {number} */
export function tabAuthEpoch() {
  return toEpoch(sessionGet(STORAGE_KEY_AUTH_TAB_EPOCH));
}

function tabCredAt() {
  return toEpoch(sessionGet(STORAGE_KEY_AUTH_CRED_AT));
}

/** True when this tab may use a credential minted after the last logout. */
export function credentialsAreFresh() {
  const epoch = currentAuthEpoch();
  if (!epoch) return true;
  return tabCredAt() === epoch;
}

export function markAuthCredentialsFresh() {
  sessionSet(STORAGE_KEY_AUTH_CRED_AT, String(currentAuthEpoch() || 0));
  try {
    window.__ph = 0;
    window.dispatchEvent(new Event("luxon:auth-fresh"));
  } catch {
    /* sign-in still lands */
  }
}

export function isAuthEpochStale() {
  return currentAuthEpoch() > tabAuthEpoch();
}

/**
 * Keep a token only when the session did not move during the request.
 * @param {string | null | undefined} token
 * @param {number} epochAtStart
 */
export function acceptTokenIfSessionFresh(token, epochAtStart) {
  if (!token) return null;
  if (currentAuthEpoch() !== Number(epochAtStart)) return null;
  if (!credentialsAreFresh()) return null;
  return token;
}

export function subscribeAuthSession(listener) {
  _listeners.add(listener);
  return () => _listeners.delete(listener);
}

function notifyAuthSession(detail) {
  for (const fn of _listeners) {
    try {
      fn(detail);
    } catch {
      /* ignore listener errors */
    }
  }
}

function broadcastLogout(epoch) {
  try {
    if (!_channel && typeof BroadcastChannel === "function") {
      _channel = new BroadcastChannel(AUTH_SESSION_CHANNEL);
    }
    _channel?.postMessage({ type: "luxon-auth-logout", epoch });
  } catch {
    /* ignore */
  }
}

/** Purge MSAL browser cache keys. Leaves luxon.* preferences alone. */
export function purgeMsalBrowserCache() {
  for (const store of [window.localStorage, window.sessionStorage]) {
    let keys = [];
    try {
      keys = Object.keys(store);
    } catch {
      continue;
    }
    for (const key of keys) {
      if (!key || key.startsWith("luxon")) continue;
      if (/^msal/i.test(key)) {
        try {
          store.removeItem(key);
        } catch {
          /* ignore */
        }
      }
    }
  }
}

function clearManualSecrets() {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY_TOKEN);
  } catch {
    /* ignore */
  }
  for (const key of DEVICE_SECRET_KEYS) {
    localSet(key, "");
  }
}

function clearSessionWork() {
  try {
    const ss = window.sessionStorage;
    ss.removeItem(STORAGE_KEY_UPLOAD_STATUS);
    ss.removeItem(STORAGE_KEY_BIND_URL);
    ss.removeItem(STORAGE_KEY_PROCESS_WAIT);
    ss.removeItem("luxon.orchestrator.runId");
    ss.removeItem("luxon.orchestrator.runsByPrefix");
    for (let i = ss.length - 1; i >= 0; i -= 1) {
      const k = ss.key(i);
      if (k && k.startsWith("luxon:po-confirm:")) ss.removeItem(k);
    }
  } catch {
    /* ignore */
  }
}

/**
 * Apply a logout that already incremented the durable epoch (other tab / reload).
 * @param {number} epoch
 * @returns {boolean}
 */
export function applyRemoteLogout(epoch) {
  const next = toEpoch(epoch);
  if (!next || next <= tabAuthEpoch()) return false;
  clearManualSecrets();
  clearSessionWork();
  clearSoftIdentity();
  sessionSet(STORAGE_KEY_AUTH_TAB_EPOCH, String(next));
  sessionSet(STORAGE_KEY_AUTH_CRED_AT, "");
  sessionSet(STORAGE_KEY_AUTH_LOGIN_AT, "");
  purgeMsalBrowserCache();
  notifyAuthSession({ type: "logout", epoch: next, remote: true });
  return true;
}

/** Adopt a newer durable epoch into this tab. */
export function adoptAuthEpoch() {
  if (!isAuthEpochStale()) return false;
  return applyRemoteLogout(currentAuthEpoch());
}

/**
 * Explicit local sign-out / Disconnect. Increments the durable epoch first
 * so in-flight readers cannot land a token after this returns.
 * @param {{ reason?: string }} [opts]
 */
export function beginLocalLogout(opts = {}) {
  const next = currentAuthEpoch() + 1;
  localSet(STORAGE_KEY_AUTH_EPOCH, String(next));
  clearManualSecrets();
  clearSessionWork();
  clearSoftIdentity();
  sessionSet(STORAGE_KEY_AUTH_TAB_EPOCH, String(next));
  sessionSet(STORAGE_KEY_AUTH_CRED_AT, "");
  sessionSet(STORAGE_KEY_AUTH_LOGIN_AT, "");
  purgeMsalBrowserCache();
  broadcastLogout(next);
  notifyAuthSession({ type: "logout", epoch: next, reason: opts.reason || "sign_out", remote: false });
  return { epoch: next };
}

function onStorage(ev) {
  if (!ev || ev.key !== STORAGE_KEY_AUTH_EPOCH) return;
  applyRemoteLogout(toEpoch(ev.newValue));
}

/**
 * Settings Disconnect: drop this-origin manual keys without ending Microsoft
 * sign-in. Other tabs drop the pasted key; Entra session stays.
 */
export function clearManualSecretsAcrossTabs() {
  clearManualSecrets();
  try {
    if (!_channel && typeof BroadcastChannel === "function") {
      _channel = new BroadcastChannel(AUTH_SESSION_CHANNEL);
    }
    _channel?.postMessage({ type: "luxon-manual-clear" });
  } catch {
    /* ignore */
  }
  notifyAuthSession({ type: "manual-clear" });
}

function onChannelMessage(ev) {
  const data = ev?.data;
  if (!data) return;
  if (data.type === "luxon-auth-logout") {
    applyRemoteLogout(toEpoch(data.epoch));
    return;
  }
  if (data.type === "luxon-manual-clear") {
    clearManualSecrets();
  }
}

function onResume() {
  adoptAuthEpoch();
}

export function installAuthSessionWatch() {
  if (_watchInstalled) return;
  _watchInstalled = true;
  try {
    window.addEventListener("storage", onStorage);
  } catch {
    /* ignore */
  }
  try {
    if (typeof BroadcastChannel === "function") {
      _channel = new BroadcastChannel(AUTH_SESSION_CHANNEL);
      _channel.addEventListener("message", onChannelMessage);
    }
  } catch {
    /* ignore */
  }
  try {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") onResume();
    });
  } catch {
    /* ignore */
  }
  try {
    window.addEventListener("pageshow", onResume);
    window.addEventListener("focus", onResume);
  } catch {
    /* ignore */
  }
  adoptAuthEpoch();
}
