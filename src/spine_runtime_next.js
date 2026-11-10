/**
 * Spine Suggested-next chrome — completion face + runtime navigate driver.
 * Extracted from frozen spine_shell.js.
 */

import { html, render } from "lit-html";
import { runtimeCompletion } from "./runtime_completion.js";
import { mountRuntimeDriver } from "./runtime_driver.js";
import { steerSceneToMove } from "./viewer_climb_steer.js";
import { nextStageId, navTemplate } from "./spine_stage_nav.js";
import { stageProgress } from "./stage_progress.js";
import { TOPICS } from "./event_topics.js";
import { tr } from "./i18n.js";
import { WHATS_NEXT_TAG } from "./runtime_plain_labels.js";
import { followWhatsNextAsk } from "./chat_prefill.js";
import { depthForWaitingSignal } from "./fff_signal_depth.js";
import { cadenceEchoForChip } from "./yellow_cadence_echo.js";
import { readClimbFocus } from "./platform_climb_clarity.js";
import { buildSignalTrail } from "./signal_trail.js";
import {
  DAY_ONE_LOOP_VISITED,
  DAY_ONE_ONM_VISITED,
  DAY_ONE_PLATFORM_VISITED,
  DAY_ONE_STEP_VISITED,
  readStepLibraryVisited,
} from "./day_one_parts_evidence.js";
import { bindIssueStageHome } from "./issue_stage_home.js";
import { mountPlatformCommandDock } from "./platform_command_dock.js";
import { ensureSosChromeHeightObserver } from "./spine_sos_visibility.js";
import { bindPartsBankHydrateOnOpen } from "./loop_context_client.js";
import { bindSendBackDestOnUpload } from "./send_back_dest_ui.js";
import { bindClimbEvidence } from "./climb_evidence.js";
import {
  partsBankPartTypes as _partsBankPartTypes,
  activeStage as _activeStage,
} from "./state/stores.js";

/**
 * Pause auto-steer when the operator deliberately opens a non-recommended stage.
 * @param {{
 *   pickedStage?: string,
 *   progress?: Record<string,string>|null,
 *   runtimeDriver?: { isEnabled?: () => boolean, setEnabled?: (on: boolean) => void }|null,
 * }} [opts]
 * @returns {boolean} true when steer was paused
 */
export function pauseAutoSteerOnManualStage(opts = {}) {
  const driver = opts.runtimeDriver;
  if (!driver || typeof driver.setEnabled !== "function") return false;
  if (typeof driver.isEnabled === "function" && !driver.isEnabled()) return false;
  const picked = String(opts.pickedStage || "").trim();
  if (!picked) return false;
  const recommended = nextStageId(opts.progress || null);
  if (recommended && picked === recommended) return false;
  driver.setEnabled(false);
  return true;
}

export function nextTone(severity) {
  const s = String(severity || "").trim().toLowerCase();
  if (s === "act" || s === "error") return "act";
  if (s === "warn" || s === "warning") return "warn";
  if (s === "ready" || s === "pass" || s === "go") return "ready";
  return "neutral";
}

/**
 * @param {object|null} completion
 * @param {{ autoSteerOn?: boolean, cadenceEcho?: string }} [opts]
 */
export function nextTemplate(completion, { autoSteerOn = false, cadenceEcho = "" } = {}) {
  if (!completion) return html``;
  const tone = nextTone(completion.severity);
  // Traceability on the visible yellow button (the waiting chip is CSS-hidden
  // whenever this button exists): signal → root → depth in the tooltip.
  const trail = buildSignalTrail({
    signal: completion.signal,
    rootId: readClimbFocus()?.rootCauseId || "",
  });
  const drivingBase =
    autoSteerOn && completion.autoSteer
      ? tr("What's next is driving — opens this surface; Approve stays in-panel. Alt-click to pause auto-steer.")
      : autoSteerOn
        ? completion.detail || completion.title
        : tr("What's next — click to open that panel. Alt-click to enable auto-steer.");
  const driving = [drivingBase, trail].filter(Boolean).join("\n");
  return html`<button
    type="button"
    class=${`spine-next spine-next--${tone}`}
    data-spine-next=""
    data-next-id=${completion.id || ""}
    data-next-stage=${completion.stage || ""}
    data-next-command=${completion.command || ""}
    data-next-panel=${completion.panelId || ""}
    data-next-signal=${completion.signal || ""}
    data-next-root=${readClimbFocus()?.rootCauseId || ""}
    data-next-depth=${depthForWaitingSignal(
      completion.signal,
      readClimbFocus()?.rootCauseId || completion.id,
    )}
    data-next-auto-steer=${completion.autoSteer ? "1" : "0"}
    title=${driving}
  >
    <span class="spine-next-cue">${tr(WHATS_NEXT_TAG)}</span>
    <span class="spine-next-action">${completion.title}</span>
    ${String(cadenceEcho || "").trim()
      ? html`<span class="spine-next-cadence" data-cadence-echo="">${tr(String(cadenceEcho).trim())}</span>`
      : ""}
  </button>`;
}

/**
 * @param {object} opts
 * @returns {{ renderNext: () => void, dispose: () => void }}
 */
export function bindRuntimeNextChrome({
  nextHost,
  bus,
  registry,
  setActiveStage,
  nextActionPlan,
  dfmaGate,
  dfmaState,
  runtimeObjective,
  bidContext,
  reuseRatio,
  processWaiting,
  bidNeedsProcess,
  bidHasOpenable,
  partsBankPartTypes = _partsBankPartTypes,
  activeStage = _activeStage,
  document: doc = typeof document !== "undefined" ? document : null,
  storage = typeof localStorage !== "undefined" ? localStorage : null,
} = {}) {
  // Strategy A: Issue stage → Platform Command (even if next chrome is absent).
  let disposeIssueHome = () => {};
  try {
    disposeIssueHome = bindIssueStageHome({ document: doc, bus }) || (() => {});
  } catch {
    disposeIssueHome = () => {};
  }
  let disposeHydrate = () => {};
  try {
    disposeHydrate = bindPartsBankHydrateOnOpen({ bus }) || (() => {});
  } catch {
    disposeHydrate = () => {};
  }
  try {
    bindSendBackDestOnUpload({ bus });
  } catch {
    /* dest chooser is best-effort */
  }
  // Milestone 3 witness — passive local first-seen log (no fetch, no DOM).
  try {
    bindClimbEvidence({ bus });
  } catch {
    /* witness is best-effort */
  }
  // Strategy C: persistent dock (singleton — also mounted from bid_context_strip).
  try {
    mountPlatformCommandDock({ document: doc });
  } catch {
    /* best-effort */
  }
  // Measure chrome / disclaimer / rail so wrapped rows never bury What's next
  // or the stage column (§26a: the disclaimer sat on What's next at 390px).
  try {
    ensureSosChromeHeightObserver(doc);
  } catch {
    /* best-effort */
  }
  // C4: phone layout — What's next first, chips wrap below the card. A lazy
  // leaf (same door as panes_layout) so the entry chunk stays flat.
  void import("./phone_layout.js")
    .then((m) => m.installPhoneLayout(doc))
    .catch(() => {
      /* best-effort */
    });

  if (!nextHost) {
    return {
      renderNext: () => {},
      dispose: () => {
        try {
          disposeIssueHome();
        } catch {
          /* idempotent */
        }
        try {
          disposeHydrate();
        } catch {
          /* idempotent */
        }
      },
      pauseOnManualStage: () => false,
    };
  }

  const runtimeDriver = mountRuntimeDriver({
    eventBus: bus,
    document: doc,
    storage,
    runCommand: (cmd) => {
      if (registry && typeof registry.has === "function" && registry.has(cmd)) {
        try {
          registry.run(cmd);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    },
    setActiveStage,
    // Same knob, deeper reach: the camera follows the move (look-only).
    steerScene: (completion) =>
      steerSceneToMove(
        typeof window !== "undefined" ? window.__luxon_viewer__ : null,
        completion,
      ),
  });

  let lastProposedId = null;
  function emitProposed(completion, plan) {
    const topId = completion?.id || null;
    if (!topId || completion.signal === "idle" || completion.signal === "quiet") {
      lastProposedId = null;
      return;
    }
    if (topId === lastProposedId) return;
    lastProposedId = topId;
    if (bus && typeof bus.publish === "function") {
      const top = plan && plan.top ? plan.top : null;
      bus.publish(TOPICS.AUTONOMY_PROPOSED, {
        id: topId,
        source: top?.source || completion.signal || "runtime",
        stage: completion.stage || top?.stage || null,
        severity: completion.severity || top?.severity || null,
        actionClass: completion.actionClass || "navigate",
        autoSteer: Boolean(completion.autoSteer),
      });
    }
  }

  function onNextClick(e) {
    const t = e.target;
    const btn =
      t && typeof t.closest === "function" ? t.closest("[data-spine-next]") : null;
    if (!btn) return;
    e.preventDefault();
    if (e.altKey) {
      runtimeDriver.setEnabled(!runtimeDriver.isEnabled());
      renderNext();
      return;
    }
    const cmd = btn.dataset.nextCommand;
    const stage = btn.dataset.nextStage;
    const panelId = btn.dataset.nextPanel;
    if (bus && typeof bus.publish === "function") {
      bus.publish(TOPICS.AUTONOMY_ACCEPTED, {
        id: btn.dataset.nextId || null,
        command: cmd || null,
        stage: stage || null,
        panelId: panelId || null,
      });
    }
    // Already on the panel this Ask names: reopening it changes nothing she can see.
    if (
      followWhatsNextAsk(doc, btn, (topic, payload) => {
        try {
          bus?.publish?.(topic, payload);
        } catch {
          /* opening Chat is best-effort */
        }
      })
    ) {
      return;
    }
    if (cmd && registry && typeof registry.has === "function" && registry.has(cmd)) {
      try {
        registry.run(cmd);
        return;
      } catch {
        /* fall through */
      }
    }
    if (panelId && bus && typeof bus.publish === "function") {
      bus.publish(TOPICS.REQUEST_OPEN_PANEL, {
        id: panelId,
        source: "runtime_completion",
      });
      return;
    }
    if (stage && typeof setActiveStage === "function") setActiveStage(stage);
  }
  nextHost.addEventListener("click", onNextClick);

  function renderNext() {
    const plan = nextActionPlan?.get?.();
    const dfma = dfmaState?.get?.();
    const bid = bidContext?.get?.() || null;
    const completion = runtimeCompletion({
      plan,
      gate: dfmaGate?.get?.(),
      objective: runtimeObjective?.get?.(),
      bidContext: bid,
      reuseRatio: reuseRatio?.get?.(),
      sosLadder: dfma?.sosLadder,
      processWaiting: Boolean(processWaiting?.get?.()),
      needsProcess: Boolean(bidNeedsProcess?.get?.()),
      hasOpenable: Boolean(bidHasOpenable?.get?.()),
      partTypes: partsBankPartTypes?.get?.() ?? null,
      stepLibraryVisited: readStepLibraryVisited(bid),
    });
    const cadenceEcho = cadenceEchoForChip({
      bidContext: bid,
      partTypes: partsBankPartTypes?.get?.() ?? null,
      sosLadder: dfma?.sosLadder,
      needsProcess: Boolean(bidNeedsProcess?.get?.()),
      processWaiting: Boolean(processWaiting?.get?.()),
      document: doc,
    });
    render(
      nextTemplate(completion, {
        autoSteerOn: runtimeDriver.isEnabled(),
        cadenceEcho,
      }),
      nextHost,
    );
    emitProposed(completion, plan);
    runtimeDriver.consider(completion);
  }

  function pauseOnManualStage(pickedStage, progress) {
    const paused = pauseAutoSteerOnManualStage({
      pickedStage,
      progress,
      runtimeDriver,
    });
    if (paused) renderNext();
    return paused;
  }

  const visitUnsubs = [];
  try {
    const u1 = bus?.subscribe?.(DAY_ONE_STEP_VISITED, () => renderNext());
    const u2 = bus?.subscribe?.(DAY_ONE_PLATFORM_VISITED, () => renderNext());
    const u3 = bus?.subscribe?.(DAY_ONE_LOOP_VISITED, () => renderNext());
    const u4 = bus?.subscribe?.(DAY_ONE_ONM_VISITED, () => renderNext());
    if (u1) visitUnsubs.push(u1);
    if (u2) visitUnsubs.push(u2);
    if (u3) visitUnsubs.push(u3);
    if (u4) visitUnsubs.push(u4);
  } catch {
    /* optional */
  }
  function paintNav() {
    try {
      const navHost = doc?.querySelector?.(".spine-nav-host");
      if (navHost) {
        render(navTemplate(activeStage?.get?.(), stageProgress.get()), navHost);
      }
    } catch {
      /* nav optional */
    }
  }
  try {
    const uParts = partsBankPartTypes?.subscribe?.(() => {
      renderNext();
      paintNav();
    });
    if (uParts) visitUnsubs.push(uParts);
  } catch {
    /* optional */
  }
  try {
    const uBid = bidContext?.subscribe?.(paintNav);
    if (uBid) visitUnsubs.push(uBid);
  } catch {
    /* optional */
  }
  try {
    const uPromote = bus?.subscribe?.(TOPICS.REQUEST_OPEN_PANEL, (payload) => {
      if (String(payload?.reason || "") === "formless_promoted") paintNav();
    });
    if (uPromote) visitUnsubs.push(uPromote);
  } catch {
    /* optional */
  }

  return {
    renderNext,
    pauseOnManualStage,
    dispose: () => {
      nextHost.removeEventListener("click", onNextClick);
      for (const u of visitUnsubs) {
        try {
          u?.();
        } catch {
          /* idempotent */
        }
      }
      try {
        disposeIssueHome();
      } catch {
        /* idempotent */
      }
      try {
        disposeHydrate();
      } catch {
        /* idempotent */
      }
      try {
        runtimeDriver.dispose();
      } catch {
        /* idempotent */
      }
    },
  };
}
