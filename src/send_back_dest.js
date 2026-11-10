/**
 * Send-back dest — one folder per bid, remembered on this device.
 * Heuristic defaultSendBackFolder is fallback only. No prescribed names.
 */

export const SEND_BACK_DEST_FACE =
  "One send-back destination per bid, remembered on this device. The operator picks; the platform never prescribes folder names. Heuristic defaultSendBackFolder is a suggestion only.";

export function destStorageKey(prefix) {
  const p = String(prefix || "").trim();
  return p ? `luxon.send_back_dest.${p}` : "";
}

/**
 * @param {string} prefix
 * @param {{ getItem?: Function }} [store]
 * @returns {string}
 */
export function readSendBackDest(prefix, store = globalThis.localStorage) {
  const key = destStorageKey(prefix);
  if (!key || !store || typeof store.getItem !== "function") return "";
  try {
    return String(store.getItem(key) || "").trim();
  } catch {
    return "";
  }
}

/**
 * @param {string} prefix
 * @param {string} folderId
 * @param {{ setItem?: Function }} [store]
 */
export function writeSendBackDest(prefix, folderId, store = globalThis.localStorage) {
  const key = destStorageKey(prefix);
  const id = String(folderId || "").trim();
  if (!key || !id || !store || typeof store.setItem !== "function") return "";
  try {
    store.setItem(key, id);
    return id;
  } catch {
    return "";
  }
}

/**
 * Remembered dest, else provider heuristic, else mock fallback id.
 * @param {object} provider
 * @param {string} prefix
 * @param {{ store?: object }} [opts]
 * @returns {Promise<string>}
 */
export async function resolveSendBackFolder(provider, prefix, opts = {}) {
  const remembered = readSendBackDest(prefix, opts.store);
  if (remembered) return remembered;
  try {
    if (provider && typeof provider.defaultSendBackFolder === "function") {
      const guessed = String((await provider.defaultSendBackFolder()) || "").trim();
      if (guessed) return guessed;
    }
  } catch {
    /* heuristic is best-effort */
  }
  return "lib-models-data";
}
