/**
 * S10-4 — Workspace session pill + persistent resume state.
 *
 * The construction-OS framing means an operator's session is a
 * thing — a workspace_session_id, a participant list, a stream of
 * decisions. The platform already tracks workspace sessions on the
 * gateway (see ``LUXOS_ENTERPRISE_ARCHITECTURE.md`` §5.1); this
 * slice surfaces them in the viewer so an operator returning to a
 * bid mid-review can land in the same panel + camera pose +
 * view mode they had open last time.
 *
 * Doctrine
 * --------
 * - **Resume state is local-only.** We persist into ``sessionStorage``
 *   keyed by ``(bid_prefix, workspace_session_id)``. No gateway
 *   roundtrip is required to read the state back; the gateway
 *   continues to be the source of truth for session telemetry.
 * - **Storage is best-effort.** ``sessionStorage`` can fail (Safari
 *   private mode, locked-down enterprise builds). Every read/write
 *   is wrapped so a failure is a no-op, never a thrown error.
 * - **Replay is opt-in.** The "Resume" button calls back through a
 *   host adapter so the actual side-effects (switch view mode,
 *   fly the camera, open the panel) live in main.js — this module
 *   stays free of xeokit / DOM dependencies and remains unit-
 *   testable.
 */

import { makeButton } from "./ui/buttons.js";

const _SESSION_PREFIX = "luxon:workspace_session:";

/** Cross-session mirror so WFH Continue can resume after a closed tab. */
export const LAST_RESUME_MIRROR_KEY = "luxon.lastWorkspaceResume.v1";

function _localStorage() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

/** Build a stable storage key. Empty inputs return an empty key
 *  so the storage layer can short-circuit. */
export function buildSessionStorageKey(bidPrefix, sessionId) {
  const p = String(bidPrefix || "").trim().replace(/\/+$/, "");
  const s = String(sessionId || "").trim();
  if (!p || !s) return "";
  return `${_SESSION_PREFIX}${p}::${s}`;
}

/**
 * Summarise a workspace session detail object (the shape main.js
 * already passes around — see ``manifestData.viewer.workspaceSession``
 * and the live ``workspace_session_detail`` payload).
 *
 * Returns a pure rendering-friendly shape; never throws.
 */
export function summarizeWorkspaceSession(detail, now = Date.now()) {
  const d = detail && typeof detail === "object" ? detail : {};
  const sessionId = String(d.session_id || d.workspace_session_id || "").trim();
  const participants = Array.isArray(d.participant_subjects)
    ? d.participant_subjects.filter((x) => typeof x === "string" && x.trim())
    : [];
  const lastIso = String(d.last_activity_at_utc || d.updated_at_utc || "").trim();
  let lastActivityHoursAgo = null;
  if (lastIso) {
    const ts = Date.parse(lastIso);
    if (!Number.isNaN(ts)) {
      lastActivityHoursAgo = Math.max(0, Math.round((now - ts) / (1000 * 60 * 60)));
    }
  }
  return {
    sessionId,
    sessionIdShort: sessionId
      ? sessionId.length > 12
        ? `${sessionId.slice(0, 8)}…${sessionId.slice(-3)}`
        : sessionId
      : "",
    participantsCount: participants.length,
    lastActivityHoursAgo,
    mode: String(d.mode || "single_project").trim() || "single_project",
  };
}

/**
 * Read the current resume state from a Storage-like object.
 * Returns ``null`` when nothing is stored. Defensive: malformed
 * JSON returns ``null`` instead of throwing.
 */
export function loadResumeState({ storage, bidPrefix, sessionId }) {
  const key = buildSessionStorageKey(bidPrefix, sessionId);
  if (!key || !storage || typeof storage.getItem !== "function") return null;
  let raw;
  try {
    raw = storage.getItem(key);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      viewMode: typeof parsed.viewMode === "string" ? parsed.viewMode : "",
      cameraPreset: typeof parsed.cameraPreset === "string" ? parsed.cameraPreset : "",
      panel: typeof parsed.panel === "string" ? parsed.panel : "",
      updatedAt:
        typeof parsed.updatedAt === "number" && Number.isFinite(parsed.updatedAt)
          ? parsed.updatedAt
          : 0,
    };
  } catch {
    return null;
  }
}

/**
 * Patch the stored resume state. Merges with whatever's already
 * there so a single field update doesn't clobber the rest.
 *
 * @param {object} opts
 * @param {Storage} opts.storage
 * @param {string}  opts.bidPrefix
 * @param {string}  opts.sessionId
 * @param {Partial<{ viewMode: string, cameraPreset: string, panel: string }>} opts.patch
 */
export function saveResumeState({
  storage,
  bidPrefix,
  sessionId,
  patch,
  mirrorStorage,
} = {}) {
  const key = buildSessionStorageKey(bidPrefix, sessionId);
  if (!key || !storage || typeof storage.setItem !== "function") return false;
  const current = loadResumeState({ storage, bidPrefix, sessionId }) || {};
  const next = {
    ...current,
    ...(patch || {}),
    updatedAt: Date.now(),
  };
  try {
    storage.setItem(key, JSON.stringify(next));
  } catch {
    return false;
  }
  // WFH-C5: also mirror into localStorage so Continue after a closed tab
  // can still restore panel / view / camera. Pass mirrorStorage: null to skip.
  try {
    const local = mirrorStorage === undefined ? _localStorage() : mirrorStorage;
    if (local && typeof local.setItem === "function") {
      local.setItem(
        LAST_RESUME_MIRROR_KEY,
        JSON.stringify({
          bidPrefix: String(bidPrefix || "").trim(),
          sessionId: String(sessionId || "").trim(),
          viewMode: next.viewMode || "",
          cameraPreset: next.cameraPreset || "",
          panel: next.panel || "",
          updatedAt: next.updatedAt,
        }),
      );
    }
  } catch {
    /* mirror is best-effort */
  }
  return true;
}

/**
 * Read the localStorage resume mirror (survives tab close). Null when
 * missing / malformed. Optional bidPrefix filter — when set, returns null
 * if the mirror belongs to a different bid.
 * @param {Storage|null} [storage]
 * @param {string} [bidPrefix]
 */
export function loadMirroredResumeState(storage = _localStorage(), bidPrefix = "") {
  if (!storage || typeof storage.getItem !== "function") return null;
  try {
    const raw = storage.getItem(LAST_RESUME_MIRROR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const p = String(parsed.bidPrefix || "").trim();
    if (!p) return null;
    const want = String(bidPrefix || "").trim();
    if (want && p !== want) return null;
    return {
      bidPrefix: p,
      sessionId: String(parsed.sessionId || "").trim(),
      viewMode: typeof parsed.viewMode === "string" ? parsed.viewMode : "",
      cameraPreset: typeof parsed.cameraPreset === "string" ? parsed.cameraPreset : "",
      panel: typeof parsed.panel === "string" ? parsed.panel : "",
      updatedAt:
        typeof parsed.updatedAt === "number" && Number.isFinite(parsed.updatedAt)
          ? parsed.updatedAt
          : 0,
    };
  } catch {
    return null;
  }
}

/** Forget the stored resume state for a given session. */
export function clearResumeState({ storage, bidPrefix, sessionId }) {
  const key = buildSessionStorageKey(bidPrefix, sessionId);
  if (!key || !storage || typeof storage.removeItem !== "function") return;
  try {
    storage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/**
 * Replay a stored resume state through a host adapter. The host is
 * the same shape ``tour.js`` consumes (``setViewMode`` /
 * ``flyToPreset`` / ``openPanel``) so a tour helper and a resume
 * helper share the same surface. Returns the list of replayed
 * actions so the caller can render progress.
 */
export async function applyResumeState(state, host) {
  const results = [];
  if (!state || !host) return results;
  if (state.viewMode && typeof host.setViewMode === "function") {
    try {
      await host.setViewMode(state.viewMode);
      results.push({ action: "setViewMode", value: state.viewMode, status: "ok" });
    } catch (e) {
      results.push({
        action: "setViewMode",
        value: state.viewMode,
        status: "error",
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }
  if (state.cameraPreset && typeof host.flyToPreset === "function") {
    try {
      await host.flyToPreset(state.cameraPreset);
      results.push({
        action: "flyToPreset",
        value: state.cameraPreset,
        status: "ok",
      });
    } catch (e) {
      results.push({
        action: "flyToPreset",
        value: state.cameraPreset,
        status: "error",
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }
  if (state.panel && typeof host.openPanel === "function") {
    try {
      await host.openPanel(state.panel);
      results.push({ action: "openPanel", value: state.panel, status: "ok" });
    } catch (e) {
      results.push({
        action: "openPanel",
        value: state.panel,
        status: "error",
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }
  return results;
}

const PILL_ID = "luxon-workspace-pill";

/**
 * Mount a small workspace-session pill inside ``host``. The pill
 * shows ``Session <short> · <N> participants · <T>h ago`` plus a
 * ``Resume`` button that dispatches ``luxon:resume-workspace-session``
 * (the listener owns the replay side-effects).
 *
 * Idempotent — mounting twice on the same host returns the existing
 * pill's handle. Empty summary returns a no-op handle.
 *
 * @param {HTMLElement} host
 * @param {ReturnType<typeof summarizeWorkspaceSession>} summary
 * @param {{ canResume?: boolean }} [opts]
 */
export function mountWorkspaceSessionPill(host, summary, opts = {}) {
  if (!host || typeof host.appendChild !== "function") {
    return { dispose: () => {} };
  }
  if (!summary || !summary.sessionId) {
    return { dispose: () => {} };
  }
  const existing = host.querySelector(`#${PILL_ID}`);
  if (existing) {
    return { el: existing, dispose: () => existing.remove() };
  }
  const pill = document.createElement("div");
  pill.id = PILL_ID;
  pill.dataset.luxonWorkspaceSessionId = summary.sessionId;
  pill.setAttribute(
    "style",
    [
      "display:flex",
      "align-items:center",
      "gap:8px",
      "padding:4px 10px",
      "background:#1b1e25",
      "border:1px solid #2c2f36",
      "border-radius:999px",
      "font-size:var(--lux-fs-xs, 0.8rem)",
      "color:#d2d6dc",
      "white-space:nowrap",
    ].join(";"),
  );
  const label = document.createElement("span");
  const lastBit =
    summary.lastActivityHoursAgo == null
      ? "no activity yet"
      : `${summary.lastActivityHoursAgo}h ago`;
  label.textContent = `Session ${summary.sessionIdShort} · ${summary.participantsCount} participants · ${lastBit}`;
  pill.appendChild(label);

  if (opts.canResume !== false) {
    const resumeBtn = makeButton({
      label: "Resume",
      variant: "secondary",
      title: "Re-open the last panel + camera pose + view mode",
    });
    if (resumeBtn) {
      resumeBtn.addEventListener("click", () => {
        try {
          window.dispatchEvent(
            new CustomEvent("luxon:resume-workspace-session", {
              detail: { sessionId: summary.sessionId },
            }),
          );
        } catch {
          /* CustomEvent unsupported on very old browsers */
        }
      });
      pill.appendChild(resumeBtn);
    }
  }

  host.appendChild(pill);
  return {
    el: pill,
    dispose() {
      try {
        pill.remove();
      } catch {
        /* ignore */
      }
    },
  };
}
