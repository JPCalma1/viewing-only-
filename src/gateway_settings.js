/**
 * Shared settings helpers for the OpenClaw gateway used by both the LLM chat
 * panel and the bid-upload panel.
 *
 * Hard rules (do not relax without security review):
 *   1. Secrets live in sessionStorage by default — wiped when the tab closes.
 *      The ONLY exception is an explicit, default-OFF "Remember on this device"
 *      opt-in (ONB-2): when the operator ticks it, the gateway URL + access key
 *      are mirrored to localStorage so a fresh tab on the SAME machine doesn't
 *      have to re-paste. Toggling it off purges the mirror. Never write secrets
 *      to localStorage on any other path — see setRememberDevice / writeSetting.
 *   2. The viewer never embeds a token at build time. Operators paste a
 *      gateway URL + bearer at runtime via the LLM panel "Settings" popover.
 *      Both panels read the same keys here so the operator only configures
 *      auth once.
 *   3. No fallback to environment variables, query params, or cookies. The
 *      panel is a static asset; any of those vectors leak the token to logs
 *      or upstream proxies.
 */

import { getIdToken, isAuthEnabled } from "./auth.js";
import {
  adoptAuthEpoch,
  credentialsAreFresh,
  installAuthSessionWatch,
  markAuthCredentialsFresh,
  subscribeAuthSession,
} from "./credential_session.js";

export const STORAGE_KEY_GATEWAY = "luxon.llm.gatewayUrl";
export const STORAGE_KEY_TOKEN = "luxon.llm.bearerToken";
export const STORAGE_KEY_MODEL = "luxon.llm.model";
export const STORAGE_KEY_ORCHESTRATOR_RUN_ID = "luxon.orchestrator.runId";
export const STORAGE_KEY_ORCHESTRATOR_RUNS_BY_PREFIX = "luxon.orchestrator.runsByPrefix";

/**
 * Known stale hostnames that earlier docs / runbooks pointed at. If a
 * user pasted these into Settings on an older session, we silently
 * rewrite them to the same-origin default so the chat / upload flows
 * stop returning DNS errors. Add to this set only after the hostname
 * has been retired from DNS and there is no chance of a legitimate
 * deployment behind it.
 */
const _STALE_GATEWAY_HOSTNAMES = new Set([
  "luxon-mdcc-gw.luxonai.com",
  // Settings historically prefills guessed `openclaw.` siblings that never
  // existed for the co-located MDCC App Platform deploy — DNS fails and
  // Live Bid Package shows "Couldn't reach the server while starting the upload".
  "openclaw.mdcc.online",
]);

/**
 * Resolve a sensible default gateway URL when the operator has not
 * pasted one in Settings yet. In the standard MDCC deployment the
 * gateway is co-located behind the viewer's own origin (App Platform
 * ingress routes ``/v1/*``, ``/readyz``, etc. to the FastAPI service)
 * so ``window.location.origin`` is the right answer 99% of the time.
 * The remaining 1% (separate gateway host, dev port, etc.) is covered
 * by manual override via Settings — that still wins.
 *
 * Returns an empty string when called outside a browser (tests).
 */
export function getDefaultGatewayUrl() {
  try {
    const origin = String(window?.location?.origin || "").trim();
    if (!origin) return "";
    // Reject file:// and chrome-extension:// origins so unit tests
    // running in headless harnesses don't get a nonsensical default.
    if (!/^https?:/i.test(origin)) return "";
    return origin.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

/**
 * Prefill for Settings. Prefer same-origin (co-located gateway). Do **not**
 * invent ``openclaw.`` siblings for ``www.`` hosts — that DNS does not exist
 * for luxon-mdcc and breaks upload with Failed to fetch.
 * @returns {string}
 */
export function guessGatewayUrl() {
  const same = getDefaultGatewayUrl();
  if (same) return same;
  if (typeof window === "undefined" || !window.location) return "";
  const { protocol, hostname, origin } = window.location;
  if (!hostname) return origin || "";
  if (hostname.startsWith("viewer.")) {
    return `${protocol}//openclaw.${hostname.slice("viewer.".length)}`;
  }
  return origin || "";
}

/**
 * Returns true when ``url``'s hostname is in the stale-hostname set.
 * Tolerates a trailing slash and missing protocol.
 */
export function isStaleGatewayUrl(url) {
  const raw = String(url || "").trim();
  if (!raw) return false;
  try {
    const parsed = new URL(raw.includes("://") ? raw : `https://${raw}`);
    return _STALE_GATEWAY_HOSTNAMES.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

// Public read-only base for Spaces objects. Used by the Versions panel to
// construct manifest URLs from gateway-returned keys (e.g. so clicking a
// version sets ``?manifest=<publicBase>/<manifestKey>`` and the viewer
// reloads on a stable URL). Defaults to the MDCC production CDN endpoint
// (CDN ID f3e6dc8e-…, origin luxon.sgp1.digitaloceanspaces.com, TTL 1h).
// Operators can override at runtime via the Settings popover; useful for
// pointing at a staging bucket without a redeploy.
export const STORAGE_KEY_SPACES_PUBLIC_BASE = "luxon.spaces.publicBase";
export const DEFAULT_SPACES_PUBLIC_BASE =
  "https://luxon.sgp1.cdn.digitaloceanspaces.com";

export const DEFAULT_MODEL = "openclaw-default";

/**
 * ONB-2 — opt-in "remember on this device".
 *
 * Default behaviour is unchanged: secrets sit in sessionStorage and die with
 * the tab. When the operator explicitly opts in (the checkbox in the Settings
 * popover), the keys below are *mirrored* to localStorage so a fresh tab on
 * the same machine rehydrates instead of forcing a re-paste. The opt-in flag
 * itself lives in localStorage so the choice survives a tab close. Turning it
 * off purges every mirrored value. Only these keys are ever device-persisted.
 */
export const STORAGE_KEY_REMEMBER_DEVICE = "luxon.llm.rememberDevice";
const _DEVICE_PERSISTED_KEYS = new Set([
  STORAGE_KEY_GATEWAY,
  STORAGE_KEY_TOKEN,
  STORAGE_KEY_MODEL,
  STORAGE_KEY_SPACES_PUBLIC_BASE,
]);

function _deviceGet(key) {
  try {
    return window.localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function _deviceSet(key, value) {
  try {
    if (value) {
      window.localStorage.setItem(key, value);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    /* ignore (privacy mode / storage disabled) */
  }
}

/** @returns {boolean} True when the operator opted into device persistence. */
export function getRememberDevice() {
  return _deviceGet(STORAGE_KEY_REMEMBER_DEVICE) === "1";
}

/**
 * Toggle "remember on this device". Enabling mirrors the current session
 * values to localStorage; disabling purges every mirrored secret. Either way
 * subscribers are notified so dependent UI re-reads the new state.
 * @param {boolean} on
 */
export function setRememberDevice(on) {
  const enabled = Boolean(on);
  _deviceSet(STORAGE_KEY_REMEMBER_DEVICE, enabled ? "1" : "");
  for (const key of _DEVICE_PERSISTED_KEYS) {
    _deviceSet(key, enabled ? readSetting(key) : "");
  }
  notifySettingsChanged();
}

/**
 * Opening another bid must not persist a tab-only key. Microsoft multi-tab
 * sign-in already shares the Entra session via MSAL localStorage. Remember
 * stays an explicit opt-in.
 */
export function prepareMultiWindowSession() {
  return false;
}

/**
 * Rehydrate session storage from the device mirror on first load. No-op unless
 * the operator previously opted in. Session values always win, so a value the
 * user just typed this tab is never clobbered by a stale mirror.
 */
export function hydrateRememberedSettings() {
  if (!getRememberDevice()) return;
  for (const key of _DEVICE_PERSISTED_KEYS) {
    if (readSetting(key)) continue;
    const mirrored = _deviceGet(key);
    if (!mirrored) continue;
    try {
      window.sessionStorage.setItem(key, mirrored);
    } catch {
      /* ignore (privacy mode) */
    }
  }
}

function normalizePrefix(keyPrefix) {
  return String(keyPrefix || "").trim().replace(/\/+$/, "");
}

/**
 * Return the configured Spaces public base URL with no trailing slash, or
 * the MDCC default if unset. Browser-only helper (no env access).
 * @returns {string}
 */
export function getSpacesPublicBase() {
  const v = (readSetting(STORAGE_KEY_SPACES_PUBLIC_BASE) || "").trim();
  return (v || DEFAULT_SPACES_PUBLIC_BASE).replace(/\/+$/, "");
}

/** @returns {string} */
export function readSetting(key) {
  try {
    return window.sessionStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

/**
 * @param {string} key
 * @param {string} value
 */
export function writeSetting(key, value) {
  try {
    if (value) {
      window.sessionStorage.setItem(key, value);
    } else {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    /* ignore (privacy mode) */
  }
  // ONB-2: keep the device mirror in lock-step for persisted keys — but only
  // while the operator has opted in. When opted out, ensure nothing lingers.
  if (_DEVICE_PERSISTED_KEYS.has(key)) {
    _deviceSet(key, getRememberDevice() ? value : "");
  }
  if (key === STORAGE_KEY_TOKEN && value) {
    markAuthCredentialsFresh();
  }
}

/** @returns {string} */
export function getOrchestratorRunId() {
  return readSetting(STORAGE_KEY_ORCHESTRATOR_RUN_ID).trim();
}

/**
 * Persist current manufacturing run id for live lane polling.
 * @param {string} runId
 */
export function setOrchestratorRunId(runId) {
  writeSetting(STORAGE_KEY_ORCHESTRATOR_RUN_ID, String(runId || "").trim());
  notifySettingsChanged();
}

/**
 * @param {string} keyPrefix
 * @returns {string}
 */
export function getOrchestratorRunIdForPrefix(keyPrefix) {
  const prefix = normalizePrefix(keyPrefix);
  if (!prefix) return getOrchestratorRunId();
  try {
    const raw = readSetting(STORAGE_KEY_ORCHESTRATOR_RUNS_BY_PREFIX);
    if (!raw) return "";
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return "";
    return String(parsed[prefix] || "").trim();
  } catch {
    return "";
  }
}

/**
 * @param {string} keyPrefix
 * @param {string} runId
 */
export function setOrchestratorRunIdForPrefix(keyPrefix, runId) {
  const prefix = normalizePrefix(keyPrefix);
  const value = String(runId || "").trim();
  if (!prefix) {
    setOrchestratorRunId(value);
    return;
  }
  let parsed = {};
  try {
    const raw = readSetting(STORAGE_KEY_ORCHESTRATOR_RUNS_BY_PREFIX);
    if (raw) {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === "object") parsed = obj;
    }
  } catch {
    parsed = {};
  }
  if (value) {
    parsed[prefix] = value;
  } else {
    delete parsed[prefix];
  }
  writeSetting(STORAGE_KEY_ORCHESTRATOR_RUNS_BY_PREFIX, JSON.stringify(parsed));
  // keep legacy key aligned with current prefix selection as fallback.
  setOrchestratorRunId(value);
}

/**
 * @returns {{ gatewayUrl: string, token: string, model: string, configured: boolean }}
 *
 * When no gateway URL is saved (or the saved URL is a known stale
 * hostname), fall back to ``getDefaultGatewayUrl()`` so a fresh visitor
 * on the production deployment doesn't have to paste anything into
 * Settings — the gateway lives behind the same origin via ingress.
 */
export function getGatewayConfig() {
  const raw = readSetting(STORAGE_KEY_GATEWAY);
  let gatewayUrl = raw;
  if (!gatewayUrl || isStaleGatewayUrl(gatewayUrl)) {
    gatewayUrl = getDefaultGatewayUrl();
  }
  const token = readSetting(STORAGE_KEY_TOKEN);
  const model = readSetting(STORAGE_KEY_MODEL) || DEFAULT_MODEL;
  const couldUseSso = isAuthEnabled();
  return {
    gatewayUrl,
    token,
    model,
    configured: Boolean(gatewayUrl && (token || couldUseSso)),
  };
}

/**
 * Resolve Authorization header for gateway calls.
 * Priority:
 *   1) session token from Settings
 *   2) Entra SSO access token (when auth is enabled)
 *
 * Returns { configured: false } when no usable auth is available.
 */
export async function resolveGatewayAuth() {
  adoptAuthEpoch();
  const rawUrl = readSetting(STORAGE_KEY_GATEWAY).trim();
  // Defensive: a stale hostname in saved storage should be transparently
  // upgraded to the same-origin default so users on Windows / Edge with
  // tracking protection that blocks the unreachable host stop seeing
  // silent failures the moment they hit Send.
  const gatewayUrl =
    !rawUrl || isStaleGatewayUrl(rawUrl) ? getDefaultGatewayUrl() : rawUrl;
  const model = readSetting(STORAGE_KEY_MODEL) || DEFAULT_MODEL;
  if (!gatewayUrl) {
    return { configured: false, gatewayUrl: "", model, authorization: "" };
  }
  if (!credentialsAreFresh()) {
    return { configured: false, gatewayUrl, model, authorization: "" };
  }
  const token = readSetting(STORAGE_KEY_TOKEN).trim();
  if (token) {
    return {
      configured: true,
      gatewayUrl,
      model,
      authorization: `Bearer ${token}`,
      authMode: "manual_token",
    };
  }
  if (isAuthEnabled()) {
    // Send the Entra ID token (aud = our client ID) — the gateway validates it
    // with OPENCLAW_ENTRA_AUDIENCE = client id. A Graph access token (the old
    // path) is audienced to Graph and the gateway can't validate it.
    const idToken = await getIdToken();
    if (idToken) {
      return {
        configured: true,
        gatewayUrl,
        model,
        authorization: `Bearer ${idToken}`,
        authMode: "entra_sso",
      };
    }
  }
  return { configured: false, gatewayUrl, model, authorization: "" };
}

/**
 * Build a fully-qualified gateway URL by appending a path. Strips trailing
 * slashes from the configured base. Returns "" if nothing is configured.
 * @param {string} path  e.g. "/v1/uploads/sign"
 * @returns {string}
 */
export function gatewayUrl(path) {
  const cfg = getGatewayConfig();
  if (!cfg.gatewayUrl) return "";
  return cfg.gatewayUrl.replace(/\/+$/, "") + path;
}

/**
 * Subscribe to setting changes. Returns an unsubscribe function. We use a
 * tiny pub/sub instead of `storage` events because those only fire across
 * tabs, not within the same tab.
 * @param {() => void} listener
 * @returns {() => void}
 */
const _listeners = new Set();
export function onSettingsChange(listener) {
  _listeners.add(listener);
  return () => _listeners.delete(listener);
}

/** Notify subscribers that settings have changed. Called by the popover. */
export function notifySettingsChanged() {
  for (const fn of _listeners) {
    try {
      fn();
    } catch {
      /* ignore listener errors */
    }
  }
}

// Adopt a logout that happened in another tab before we rehydrate Remember.
// Default is a no-op (opt-in flag is off), preserving sessionStorage-only.
installAuthSessionWatch();
hydrateRememberedSettings();
subscribeAuthSession(() => notifySettingsChanged());
