/**
 * Explicit Sign-in stamp. Logout clears luxon.auth.loginAt.
 */
import {
  STORAGE_KEY_AUTH_LOGIN_AT,
  credentialsAreFresh,
  currentAuthEpoch,
} from "./credential_session.js";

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

function toEpoch(raw) {
  const n = Number.parseInt(String(raw || "0"), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function stampAuthLoginAttempt() {
  sessionSet(STORAGE_KEY_AUTH_LOGIN_AT, String(currentAuthEpoch()));
}

export function clearAuthLoginAttempt() {
  sessionSet(STORAGE_KEY_AUTH_LOGIN_AT, "");
}

export function authLoginAttemptEpoch() {
  return toEpoch(sessionGet(STORAGE_KEY_AUTH_LOGIN_AT));
}

export function redirectMayMintSession() {
  const epoch = currentAuthEpoch();
  if (!epoch) return true;
  if (credentialsAreFresh()) return true;
  return authLoginAttemptEpoch() === epoch;
}
