/**
 * WFH session continuity bridge (UAT WFH-C5).
 *
 * Continue last project reloads via ?manifest=. Same-tab sessionStorage
 * usually survives that navigation; a localStorage mirror covers a fresh
 * browser day. This module only owns the auto-resume *flag* + the one-shot
 * replay trigger so main.js / welcome_card stay thin.
 *
 * WFH-C7: when auto-resume restores panel/view/camera, paint a Switch chip
 * on the identity chips row — never a silent bounce.
 */

import { paintSessionResumeNotice } from "./resume_notice.js";

export const WFH_AUTO_RESUME_KEY = "luxon.wfh.autoResume.v1";
/** Opt-in cold-land reopen (WFH-C7). Default off — never silent. */
export const WFH_ALWAYS_REOPEN_KEY = "luxon.wfh.alwaysReopenLastBid.v1";

function _sessionStorage() {
  try {
    return typeof sessionStorage !== "undefined" ? sessionStorage : null;
  } catch {
    return null;
  }
}

function _localStorage() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

/** @param {Storage|null} [storage] */
export function getAlwaysReopenLastBid(storage = _localStorage()) {
  if (!storage || typeof storage.getItem !== "function") return false;
  try {
    return storage.getItem(WFH_ALWAYS_REOPEN_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * @param {boolean} on
 * @param {Storage|null} [storage]
 */
export function setAlwaysReopenLastBid(on, storage = _localStorage()) {
  if (!storage || typeof storage.setItem !== "function") return false;
  try {
    if (on) storage.setItem(WFH_ALWAYS_REOPEN_KEY, "1");
    else storage.removeItem(WFH_ALWAYS_REOPEN_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Call immediately before navigating to the last bid (Continue). */
export function markContinueForAutoResume(storage = _sessionStorage()) {
  if (!storage || typeof storage.setItem !== "function") return false;
  try {
    storage.setItem(WFH_AUTO_RESUME_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

/** Read + clear the flag. True once per Continue navigation. */
export function consumeAutoResumeFlag(storage = _sessionStorage()) {
  if (!storage || typeof storage.getItem !== "function") return false;
  try {
    const on = storage.getItem(WFH_AUTO_RESUME_KEY) === "1";
    if (on) storage.removeItem(WFH_AUTO_RESUME_KEY);
    return on;
  } catch {
    return false;
  }
}

/**
 * If Continue just landed us on this bid and a resume state exists
 * (sessionStorage or local mirror), fire the same event as the Resume pill.
 *
 * @param {object} opts
 * @param {string} opts.bidPrefix
 * @param {string} opts.sessionId
 * @param {(args: object) => object|null} opts.loadResumeState
 * @param {(args?: object) => object|null} [opts.loadMirroredResume]
 * @param {Storage|null} [opts.sessionStore]
 * @param {Window} [opts.win]
 * @returns {boolean} true when an auto-resume event was dispatched
 */
export function maybeAutoResumeWfhSession({
  bidPrefix,
  sessionId,
  loadResumeState,
  loadMirroredResume,
  sessionStore = _sessionStorage(),
  win = typeof window !== "undefined" ? window : null,
} = {}) {
  if (!consumeAutoResumeFlag(sessionStore)) return false;
  const p = String(bidPrefix || "").trim();
  const s = String(sessionId || "").trim();
  if (!p || !s || typeof loadResumeState !== "function") return false;

  let state = null;
  try {
    state = loadResumeState({ storage: sessionStore, bidPrefix: p, sessionId: s });
  } catch {
    state = null;
  }
  if (!state && typeof loadMirroredResume === "function") {
    try {
      const mirrored = loadMirroredResume();
      if (
        mirrored &&
        String(mirrored.bidPrefix || "").trim() === p &&
        (mirrored.panel || mirrored.viewMode || mirrored.cameraPreset)
      ) {
        state = mirrored;
      }
    } catch {
      state = null;
    }
  }
  if (!state || !(state.panel || state.viewMode || state.cameraPreset)) return false;
  if (!win || typeof win.dispatchEvent !== "function") return false;
  try {
    win.dispatchEvent(
      new CustomEvent("luxon:resume-workspace-session", {
        detail: { sessionId: s, source: "wfh_auto_resume" },
      }),
    );
    // Chips paint before this fires — append the Switch face now.
    const chips = win.document?.querySelector?.(".id-header-chips");
    if (chips) {
      paintSessionResumeNotice(chips, {
        document: win.document,
        panel: state.panel,
        viewMode: state.viewMode,
        cameraPreset: state.cameraPreset,
      });
    }
    return true;
  } catch {
    return false;
  }
}
