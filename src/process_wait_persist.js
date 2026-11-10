/**
 * Process wait across a tab refresh.
 *
 * The wait atoms are in-memory. A hard refresh mid-Process used to drop
 * Processing chrome and the Versions poll even while the runner was still
 * working. SessionStorage (auth-epoch scoped, 15 min ceiling) restores the
 * wait so Open Versions still watches the same bid. Sign-out clears it.
 * Never invents an openable snapshot.
 */

import {
  STORAGE_KEY_PROCESS_WAIT,
  currentAuthEpoch,
  subscribeAuthSession,
} from "./credential_session.js";
import {
  processWaiting,
  processWaitingPrefix,
  processWaitingRunId,
  setProcessWaiting,
} from "./state/stores.js";
import { PROCESS_WAIT_MAX_MS } from "./versions_process_ux.js";

export { STORAGE_KEY_PROCESS_WAIT };

let _restoring = false;

function _storedWait() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY_PROCESS_WAIT);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.keyPrefix) return null;
    if (Number(parsed.epoch || 0) !== currentAuthEpoch()) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Same bid operation: the run id is still empty, unchanged, or just arriving.
 * A different bid or a different nonempty run id is a new operation.
 * @param {object|null} stored
 * @param {string} keyPrefix
 * @param {string} runId
 */
function _sameOperation(stored, keyPrefix, runId) {
  if (!stored) return false;
  if (String(stored.keyPrefix || "").trim() !== keyPrefix) return false;
  const prev = String(stored.runId || "").trim();
  if (prev && runId && prev !== runId) return false;
  return true;
}

/**
 * @param {{ keyPrefix?: string, runId?: string, at?: number }} [payload]
 */
export function rememberProcessWait(payload = {}) {
  try {
    const keyPrefix = String(payload.keyPrefix || "").trim();
    if (!keyPrefix) {
      sessionStorage.removeItem(STORAGE_KEY_PROCESS_WAIT);
      return;
    }
    const runId = String(payload.runId || "").trim();
    const explicitAt = Number(payload.at) > 0 ? Number(payload.at) : 0;
    const stored = _storedWait();
    let at = explicitAt;
    if (!at && _sameOperation(stored, keyPrefix, runId)) {
      at = Number(stored.at) > 0 ? Number(stored.at) : 0;
    }
    if (!at) at = Date.now();
    const body = {
      keyPrefix,
      runId,
      at,
      epoch: currentAuthEpoch(),
    };
    sessionStorage.setItem(STORAGE_KEY_PROCESS_WAIT, JSON.stringify(body));
  } catch {
    /* privacy mode */
  }
}

/** @returns {{ keyPrefix: string, runId: string, at: number }|null} */
export function loadProcessWait() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY_PROCESS_WAIT);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.keyPrefix) return null;
    if (Number(parsed.epoch || 0) !== currentAuthEpoch()) {
      sessionStorage.removeItem(STORAGE_KEY_PROCESS_WAIT);
      return null;
    }
    const at = Number(parsed.at) || 0;
    if (at > 0 && Date.now() - at >= PROCESS_WAIT_MAX_MS) {
      sessionStorage.removeItem(STORAGE_KEY_PROCESS_WAIT);
      return null;
    }
    return {
      keyPrefix: String(parsed.keyPrefix || "").trim(),
      runId: String(parsed.runId || "").trim(),
      at,
    };
  } catch {
    return null;
  }
}

export function clearProcessWaitStorage() {
  try {
    sessionStorage.removeItem(STORAGE_KEY_PROCESS_WAIT);
  } catch {
    /* privacy mode */
  }
}

/** Restore a mid-Process wait after refresh. Returns the pending wait or null. */
export function restoreProcessWaitIfPending() {
  const pending = loadProcessWait();
  if (!pending?.keyPrefix) return null;
  if (processWaiting.get() && processWaitingPrefix.get() === pending.keyPrefix) {
    return pending;
  }
  _restoring = true;
  try {
    setProcessWaiting(true, {
      prefix: pending.keyPrefix,
      runId: pending.runId,
    });
  } finally {
    _restoring = false;
  }
  rememberProcessWait(pending);
  return pending;
}

function _syncFromAtoms() {
  if (_restoring) return;
  if (!processWaiting.get()) {
    clearProcessWaitStorage();
    return;
  }
  const keyPrefix = String(processWaitingPrefix.get() || "").trim();
  if (!keyPrefix) {
    clearProcessWaitStorage();
    return;
  }
  rememberProcessWait({
    keyPrefix,
    runId: String(processWaitingRunId.get() || "").trim(),
  });
}

subscribeAuthSession((detail) => {
  if (detail?.type !== "logout") return;
  clearProcessWaitStorage();
});

// Subscribe runs once with the current atom value. Restore first so that
// initial false does not wipe a wait that survived a hard refresh.
restoreProcessWaitIfPending();
processWaiting.subscribe(_syncFromAtoms);
processWaitingPrefix.subscribe(_syncFromAtoms);
processWaitingRunId.subscribe(_syncFromAtoms);
