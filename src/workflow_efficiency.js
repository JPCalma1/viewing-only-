/**
 * Workflow Efficiency micro-interactions (Workflow Efficiency 9 → 10/10).
 *
 * Three lightweight, kernel-driven affordances stitched together:
 *
 *   1. After a successful `params:saved` event the Ingest region is
 *      auto-focused and a tiny non-intrusive "Ready to ingest?" pill is
 *      injected with a direct "Refresh now" action. The pill auto-dismisses
 *      after a few seconds or when the operator clicks it.
 *
 *   2. A global "g" / "Ctrl+G" keyboard shortcut jumps the operator to the
 *      highest-priority warning or gate surfaced by the current DFMA
 *      kernel state (human override → fail → hold → lane failure …).
 *      The target is derived purely from the kernel; UI just consumes it.
 *
 *   3. When the DFMA kernel reports high readiness (release gate pass +
 *      fabrication lane pass, OR scenes with high fabricationReadiness),
 *      the relevant scene picker buttons get a soft highlight so the
 *      operator knows where to click next.
 *
 * Every behaviour above is driven from `window.dfmaKernel` + the shared
 * event bus. Pure helpers (`derivePriorityTarget`, `deriveSceneHighlights`)
 * are exported so Vitest can lock the contract.
 *
 * Mount once from main.js after the shell + boxes are up. Idempotent.
 */

import { setActiveStage } from "./state/stores.js";
import { isSpineShellActive, spineStageForDrawerTarget } from "./spine_drawer_nav.js";

const STYLE_ID = "luxon-workflow-efficiency-styles";
const READY_HINT_CLASS = "ingest-ready-hint";
const SCENE_HIGHLIGHT_CLASS = "scene-tab--workflow-ready";
const READY_HINT_AUTODISMISS_MS = 7000;
const SCENE_READINESS_THRESHOLD = 0.7; // fabricationReadiness ≥ 0.7 counts as "ready"

function injectStylesOnce() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .${READY_HINT_CLASS} {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      align-self: flex-start;
      padding: 0.2rem 0.55rem;
      border-radius: 999px;
      background: #18324a;
      border: 1px solid #4a90e2;
      color: #cfe6ff;
      font-size: var(--lux-fs-xs, 0.8rem);
      font-weight: 600;
      letter-spacing: 0.02em;
      animation: luxon-ready-hint-fade-in 220ms ease-out;
      box-shadow: 0 0 0 2px rgba(74, 144, 226, 0.18);
    }
    .${READY_HINT_CLASS} button {
      background: transparent;
      border: 1px solid #4a90e2;
      color: #cfe6ff;
      border-radius: 4px;
      padding: 0.05rem 0.4rem;
      font-size: var(--lux-fs-xs, 0.8rem);
      cursor: pointer;
      font-weight: 600;
    }
    .${READY_HINT_CLASS} button:hover { background: #1c3a55; }
    .${READY_HINT_CLASS} .${READY_HINT_CLASS}-dismiss {
      background: transparent;
      border: none;
      color: #9fb8d4;
      cursor: pointer;
      font-size: var(--lux-fs-sm, 0.875rem);
      padding: 0;
      line-height: 1;
    }
    @keyframes luxon-ready-hint-fade-in {
      from { opacity: 0; transform: translateY(-2px); }
      to { opacity: 1; transform: translateY(0); }
    }
    [data-shell-region="ingest"][data-workflow-focus="true"] {
      box-shadow: 0 0 0 2px #4a90e2, 0 0 16px rgba(74, 144, 226, 0.35);
      transition: box-shadow 320ms ease-out;
    }
    .scene-tab.${SCENE_HIGHLIGHT_CLASS} {
      box-shadow: 0 0 0 2px #2f7a5a, 0 0 10px rgba(47, 122, 90, 0.55);
      background: #1f4a3a;
      color: #b7f0d2;
      transition: box-shadow 240ms ease-out, background 240ms ease-out;
    }
  `;
  document.head.appendChild(style);
}

/* ------------------------------------------------------------------ */
/* Pure helpers (exported for Vitest)                                  */
/* ------------------------------------------------------------------ */

/**
 * @typedef {Object} PriorityTarget
 * @property {'human-override'|'gate-fail'|'gate-hold'|'lane-fail'|'lane-warning'|'stale'|null} kind
 * @property {string} message
 * @property {string} [actionId]  Drawer panel id to open (or "ingest" for region focus).
 * @property {string} [laneId]    Which lane the warning came from (when applicable).
 */

/**
 * Derive the single highest-priority issue an operator should look at,
 * based on the current DFMA kernel state. Pure — no DOM, no side effects.
 *
 * Priority order is explicit and stable:
 *   1. Human override required (regardless of gate status).
 *   2. Release gate failed (no-go).
 *   3. Release gate hold/warning.
 *   4. Any lane in fail.
 *   5. Any lane in warning.
 *   6. Stale runtime data.
 *
 * Returns `{ kind: null, message: "" }` when nothing notable is open.
 *
 * @param {object|null} state DFMA coordination state
 * @returns {PriorityTarget}
 */
export function derivePriorityTarget(state) {
  if (!state || typeof state !== "object") {
    return { kind: null, message: "" };
  }

  const rg = state.releaseGate || {};
  if (rg.humanOverrideRequired) {
    return {
      kind: "human-override",
      message: "Human override required — Approve in Withdraw",
      actionId: "manufacturing",
    };
  }
  if (rg.status === "fail") {
    return {
      kind: "gate-fail",
      message: "Release gate is No-go — Approve in Withdraw",
      actionId: "manufacturing",
    };
  }
  if (rg.status === "warning") {
    return {
      kind: "gate-hold",
      message: "Release gate is on Hold — Platform Command",
      actionId: "manufacturing",
    };
  }

  const lanes = state.lanes && typeof state.lanes === "object" ? state.lanes : {};
  const laneIds = Object.keys(lanes);
  for (const laneId of laneIds) {
    if (lanes[laneId]?.status === "fail") {
      return {
        kind: "lane-fail",
        laneId,
        message: `Lane "${laneId}" failed${lanes[laneId].summary ? `: ${lanes[laneId].summary}` : ""}`,
        actionId: "ea",
      };
    }
  }
  for (const laneId of laneIds) {
    if (lanes[laneId]?.status === "warning") {
      return {
        kind: "lane-warning",
        laneId,
        message: `Lane "${laneId}" needs attention${lanes[laneId].summary ? `: ${lanes[laneId].summary}` : ""}`,
        actionId: "ea",
      };
    }
  }

  if (state.runtime?.stale) {
    return {
      kind: "stale",
      message: `Data is stale${state.runtime.staleReason ? ` (${state.runtime.staleReason})` : ""}`,
      actionId: "ea",
    };
  }

  return { kind: null, message: "" };
}

/**
 * Decide which scene IDs the picker should softly highlight, based on the
 * fabricationReadiness reported by the kernel + a "high readiness" gate.
 *
 * Returns an empty array when nothing is high-readiness yet.
 *
 * @param {object|null} state DFMA coordination state
 * @param {number} [threshold=SCENE_READINESS_THRESHOLD]
 * @returns {string[]}
 */
export function deriveSceneHighlights(state, threshold = SCENE_READINESS_THRESHOLD) {
  if (!state || typeof state !== "object") return [];
  const scenes = Array.isArray(state.scenes) ? state.scenes : [];
  if (!scenes.length) return [];

  // We only highlight when the fabrication lane is healthy and the
  // release gate is at least at "pass" or "warning" — otherwise drawing
  // attention to scenes is premature.
  const fab = state.lanes?.fabrication_scene_model;
  const releaseOk = state.releaseGate?.status === "pass" || state.releaseGate?.status === "warning";
  const fabOk = fab && (fab.status === "pass" || fab.status === "warning");
  if (!releaseOk || !fabOk) return [];

  const out = [];
  for (const s of scenes) {
    const r = Number(s?.fabricationReadiness);
    if (Number.isFinite(r) && r >= threshold && s?.sceneId) {
      out.push(String(s.sceneId));
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* DOM-aware micro-interactions                                        */
/* ------------------------------------------------------------------ */

function findIngestRegion() {
  if (typeof document === "undefined") return null;
  return document.querySelector('[data-shell-region="ingest"]');
}

function clearIngestReadyHints(region) {
  if (!region) return;
  for (const node of region.querySelectorAll(`.${READY_HINT_CLASS}`)) {
    node.remove();
  }
}

/**
 * Show the "Ready to ingest?" pill at the top of the ingest region.
 * Idempotent — repeated calls replace the previous pill.
 *
 * @param {object} [opts]
 * @param {() => void} [opts.onAction] Run when the operator hits "Refresh now".
 * @returns {{ dispose: () => void } | null}
 */
export function showIngestReadyHint(opts = {}) {
  injectStylesOnce();
  const region = findIngestRegion();
  if (!region) return null;
  clearIngestReadyHints(region);

  const pill = document.createElement("div");
  pill.className = READY_HINT_CLASS;
  pill.setAttribute("role", "status");
  pill.setAttribute("aria-live", "polite");
  pill.dataset.workflowReady = "true";

  const label = document.createElement("span");
  label.textContent = "Ready to ingest?";
  pill.appendChild(label);

  const action = document.createElement("button");
  action.type = "button";
  action.textContent = "Refresh now";
  action.dataset.workflowReadyAction = "refresh-ingest";
  action.addEventListener("click", () => {
    try {
      // S12 c5 — spine-aware: surface the Bring-in pane first so the refresh
      // lands in a VISIBLE region (since the params:saved SSE fan-out, this
      // hint can fire while the operator is on another stage).
      if (isSpineShellActive(document)) {
        const stage = spineStageForDrawerTarget("ingest");
        if (stage) setActiveStage(stage);
      }
      if (typeof opts.onAction === "function") opts.onAction();
      const btn = region.querySelector("[data-ingest-refresh]");
      if (btn instanceof HTMLElement) btn.click();
    } finally {
      pill.remove();
    }
  });
  pill.appendChild(action);

  const dismiss = document.createElement("button");
  dismiss.type = "button";
  dismiss.className = `${READY_HINT_CLASS}-dismiss`;
  dismiss.setAttribute("aria-label", "Dismiss ingest hint");
  dismiss.textContent = "×";
  dismiss.addEventListener("click", () => pill.remove());
  pill.appendChild(dismiss);

  // Prepend so it sits visually above the ingest table.
  region.insertBefore(pill, region.firstChild);

  // Soft auto-focus on the region root so Tab/Esc land in the right place.
  region.dataset.workflowFocus = "true";
  try {
    region.focus({ preventScroll: true });
  } catch {
    /* focus is best-effort */
  }
  // Drop the visual focus ring after ~1.5s so it stays subtle.
  window.setTimeout(() => {
    region.dataset.workflowFocus = "false";
  }, 1500);

  let timer = window.setTimeout(() => {
    pill.remove();
  }, READY_HINT_AUTODISMISS_MS);

  return {
    dispose() {
      if (timer != null) {
        window.clearTimeout(timer);
        timer = null;
      }
      pill.remove();
    },
  };
}

function clearSceneHighlights() {
  if (typeof document === "undefined") return;
  for (const btn of document.querySelectorAll(`.scene-tab.${SCENE_HIGHLIGHT_CLASS}`)) {
    btn.classList.remove(SCENE_HIGHLIGHT_CLASS);
  }
  // Also clear our fallback highlight used by the current scene-box rows
  for (const row of document.querySelectorAll(".scene-box-other-row.scene-high-readiness")) {
    row.classList.remove("scene-high-readiness");
  }
}

/**
 * Apply the soft highlight to scene picker buttons matching `sceneIds`.
 * Idempotent and safe when no scene picker is mounted yet.
 *
 * @param {string[]} sceneIds
 */
export function applySceneHighlights(sceneIds) {
  injectStylesOnce();
  clearSceneHighlights();
  if (!Array.isArray(sceneIds) || sceneIds.length === 0) return;
  if (typeof document === "undefined") return;
  const ids = new Set(sceneIds.map(String));
  // Legacy scene-tab picker (if present in some shells)
  for (const btn of document.querySelectorAll(".scene-tab")) {
    const sid = btn instanceof HTMLElement ? String(btn.dataset.sceneId || "") : "";
    if (sid && ids.has(sid)) {
      btn.classList.add(SCENE_HIGHLIGHT_CLASS);
    }
  }
  // Current scene-box implementation: lightly highlight matching "other scene" rows
  // by label / filename (the derive returns sceneIds, but rows show labels).
  // Uses the soft .scene-high-readiness rule injected by scene_box (or falls back).
  for (const row of document.querySelectorAll(".scene-box-other-row")) {
    const txt = (row.textContent || "").toLowerCase();
    let match = false;
    for (const id of ids) {
      if (txt.includes(String(id).toLowerCase())) {
        match = true;
        break;
      }
    }
    if (match) {
      row.classList.add("scene-high-readiness");
    }
  }
}

/**
 * Jump the operator to the highest-priority DFMA issue.
 *
 * Strategy:
 *   - Find the matching DFMA badge (Gate / Human override / lane) in the
 *     decision strip and focus it visually + give it keyboard focus.
 *   - If the badge has a direct action (e.g. "open-ea"), trigger the
 *     associated drawer panel via `host.openDrawer(actionId)`.
 *
 * No-op (returns null) when nothing is open.
 *
 * @param {object} [opts]
 * @param {object} [opts.host] viewer shell host (provides openDrawer)
 * @param {() => (object|null)} [opts.getState] supplier of current kernel state
 * @returns {PriorityTarget | null}
 */
export function jumpToPriorityTarget(opts = {}) {
  const supplier =
    typeof opts.getState === "function"
      ? opts.getState
      : () => {
          try {
            return typeof window !== "undefined" && window.dfmaKernel
              ? window.dfmaKernel.getCurrent()
              : null;
          } catch {
            return null;
          }
        };
  const state = supplier();
  const target = derivePriorityTarget(state);
  if (!target.kind) return null;

  // Try to focus the most relevant DFMA badge so the highlight is visible.
  const badgeId =
    target.kind === "human-override" ? "human" : "gate";
  if (typeof document !== "undefined") {
    const badge = document.querySelector(
      `.dfma-badges [data-dfma-badge="${badgeId}"]`,
    );
    if (badge instanceof HTMLElement) {
      try {
        badge.focus({ preventScroll: true });
      } catch {
        /* focus optional */
      }
      // Pulse highlight so the operator sees where they were sent.
      badge.style.transition = "box-shadow 280ms ease-out";
      badge.style.boxShadow = "0 0 0 2px #ffd166, 0 0 10px rgba(255, 209, 102, 0.6)";
      window.setTimeout(() => {
        badge.style.boxShadow = "";
      }, 1200);
    }
  }

  // Open the corresponding drawer panel (best-effort).
  if (target.actionId && opts.host && typeof opts.host.openDrawer === "function") {
    try {
      opts.host.openDrawer(target.actionId);
    } catch {
      /* host may not have the panel mounted yet */
    }
  }

  if (opts.host && typeof opts.host.notify === "function") {
    try {
      opts.host.notify("info", `Workflow jump: ${target.message}`, {
        source: "workflow-efficiency",
        kind: target.kind,
        tag: "workflow_efficiency.self",
        ...(target.laneId ? { laneId: target.laneId } : {}),
      });
    } catch {
      /* notify optional */
    }
  }

  return target;
}

/* ------------------------------------------------------------------ */
/* Mount                                                               */
/* ------------------------------------------------------------------ */

function isEditableTarget(target) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return false;
}

/**
 * Wire the workflow-efficiency micro-interactions to the shared event bus
 * and the global kernel. Returns a disposer.
 *
 * @param {object} [opts]
 * @param {object} [opts.eventBus] publish/subscribe surface
 * @param {object} [opts.host] viewer shell host (openDrawer, notify)
 * @param {() => (object|null)} [opts.getState] kernel state supplier (test hook)
 * @returns {{ dispose: () => void }}
 */
export function mountWorkflowEfficiency(opts = {}) {
  injectStylesOnce();

  const eventBus =
    (opts.eventBus && typeof opts.eventBus.subscribe === "function")
      ? opts.eventBus
      : (typeof window !== "undefined" && window.eventBus) || null;
  const host = opts.host || {};
  const getState =
    typeof opts.getState === "function"
      ? opts.getState
      : () => {
          try {
            return typeof window !== "undefined" && window.dfmaKernel
              ? window.dfmaKernel.getCurrent()
              : null;
          } catch {
            return null;
          }
        };

  const unsubs = [];

  // 1. params:saved → focus ingest + show "Ready to ingest?" hint.
  if (eventBus && typeof eventBus.subscribe === "function") {
    unsubs.push(
      eventBus.subscribe("params:saved", () => {
        showIngestReadyHint();
      }),
    );
  }

  // 2. dfma:coordination_state_updated → maybe highlight scenes.
  function recomputeSceneHighlights() {
    const state = getState();
    const ids = deriveSceneHighlights(state);
    applySceneHighlights(ids);
  }
  if (eventBus && typeof eventBus.subscribe === "function") {
    unsubs.push(
      eventBus.subscribe("dfma:coordination_state_updated", () => {
        recomputeSceneHighlights();
      }),
    );
  }
  // Seed once at mount in case the kernel already has a state.
  recomputeSceneHighlights();

  // 3. Keyboard shortcut: "g" (when not in an editable field) or Ctrl/Cmd+G.
  function onKeyDown(ev) {
    if (!ev || ev.defaultPrevented) return;
    const key = String(ev.key || "").toLowerCase();
    if (key !== "g") return;
    const ctrlOrMeta = Boolean(ev.ctrlKey || ev.metaKey);
    if (!ctrlOrMeta && isEditableTarget(ev.target)) return;
    // Don't steal the browser's Cmd+G "find next" inside a search input.
    if (ctrlOrMeta && isEditableTarget(ev.target)) return;
    ev.preventDefault();
    jumpToPriorityTarget({ host, getState });
  }
  if (typeof document !== "undefined") {
    document.addEventListener("keydown", onKeyDown);
    unsubs.push(() => document.removeEventListener("keydown", onKeyDown));
  }

  return {
    dispose() {
      for (const u of unsubs) {
        try {
          u && u();
        } catch {
          /* ignore */
        }
      }
      clearSceneHighlights();
    },
  };
}

export default {
  derivePriorityTarget,
  deriveSceneHighlights,
  showIngestReadyHint,
  applySceneHighlights,
  jumpToPriorityTarget,
  mountWorkflowEfficiency,
};
