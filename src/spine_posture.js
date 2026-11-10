/**
 * spine_posture.js — the persistent posture pill's label + *alive* tooltip +
 * waiting-on chip (always-active runtime seal).
 *
 * Extracted from `spine_shell.js` (a frozen, budget-capped file) so the
 * CER-2-tail "alive tooltip" wiring lives in its own testable unit. The pill
 * itself is still rendered by the spine's lit template; this module owns:
 *   • `postureText`      — the one-line gate + reuse KPI label (pure; lit-safe).
 *   • `postureWhyLine`   — one-line "why / next" for Hold/No-go (UAT #12).
 *   • `postureTooltip`   — multi-line hover: why + gate/reuse + waiting-on +
 *                          objective + in-session freshness (pure).
 *   • `bindPostureTooltip` — binds tooltip + a sibling waiting-on chip to live
 *                          stores (never mutates lit's ChildPart markers).
 */
import { bindLiveTooltip } from "./live_tooltip.js";
import { freshnessLine, topDirectionLabel } from "./runtime_objective_widget.js";
import { waitingOnViewModel, sessionIsLive } from "./runtime_waiting_on.js";
import { subscribeClimbFocus, readClimbFocus } from "./platform_climb_clarity.js";
import { depthForWaitingSignal } from "./fff_signal_depth.js";
import { buildSignalTrail } from "./signal_trail.js";
import {
  plainBand,
  reuseTargetHint,
  WHATS_NEXT_TAG,
  whatsNextActionLine,
} from "./runtime_plain_labels.js";
import { waitingChipVisibilityInlineStyle } from "./spine_sos_visibility.js";
import { appendCadenceEchoSpan, cadenceEchoForChip } from "./yellow_cadence_echo.js";
import { tr } from "./i18n.js";
import * as eventBus from "./event_bus.js";
import {
  runtimeObjective as _runtimeObjective,
  nextActionPlan as _nextActionPlan,
  bidContext as _bidContext,
  dfmaState as _dfmaState,
  processWaiting as _processWaiting,
  bidNeedsProcess as _bidNeedsProcess,
  bidHasOpenable as _bidHasOpenable,
  partsBankPartTypes as _partsBankPartTypes,
} from "./state/stores.js";
import { pulseState as _pulseState } from "./runtime_pulse.js";
import {
  DAY_ONE_LOOP_VISITED,
  DAY_ONE_ONM_VISITED,
  DAY_ONE_PLATFORM_VISITED,
  DAY_ONE_STEP_VISITED,
  readStepLibraryVisited,
} from "./day_one_parts_evidence.js";

/**
 * Human posture label for the persistent pill: release gate + reuse KPI.
 * Waiting-on lives on the sibling chip (see bindPostureTooltip) so lit's
 * posture template stays a pure gate/reuse ChildPart.
 * @param {{gate?: string|null, reuseRatio?: number|null}} [state]
 * @returns {string}
 */
export function postureText({ gate = null, reuseRatio = null } = {}) {
  // "reading" is load-bearing (field feedback 2026-08-27): the pill's
  // gate word is a machine reading of evidence, never a decision the AI made.
  const gateLabel = gate ? `Release gate reading: ${String(gate)}` : "Release gate reading: —";
  return `${gateLabel} · ${reuseTargetHint(reuseRatio)}`;
}

/**
 * Pure: one-line "why is the gate on hold / what's next?" for the posture pill.
 * Prefer the planner's next title, then its detail, then an objective driver,
 * then a plain gate-state sentence — never invent a blocker that isn't live.
 * @param {{gate?:string|null, reuseRatio?:number|null, objective?:object|null, nextTop?:object|null, bidContext?:object|null}} [state]
 * @returns {string}
 */
export function postureWhyLine({
  gate = null,
  reuseRatio = null,
  objective = null,
  nextTop = null,
  bidContext = null,
  sosLadder = null,
  processWaiting = false,
  needsProcess = false,
  hasOpenable = false,
} = {}) {
  if (
    !sessionIsLive({
      bidContext,
      gate,
      reuseRatio,
      objective,
      hasOpenable,
      processWaiting,
      needsProcess,
    })
  ) {
    return "";
  }
  const waiting = waitingOnViewModel({
    gate,
    nextTop,
    objective,
    bidContext,
    reuseRatio,
    sosLadder,
    processWaiting: Boolean(processWaiting),
    needsProcess: Boolean(needsProcess),
    hasOpenable: Boolean(hasOpenable),
  });
  if (waiting.state === "quiet") return "";
  if (waiting.state === "idle") {
    return "Suggested next: loop clean — yellow stays mute.";
  }
  // Process / Open published bid beat planner Governance (Visibility V2b/V2c).
  if (
    waiting.signal === "needs_process" ||
    waiting.signal === "process" ||
    waiting.signal === "open_published"
  ) {
    return waiting.detail
      ? `Why: ${waiting.label} — ${waiting.detail}`
      : `Why: ${waiting.label}`;
  }

  const topTitle = nextTop && String(nextTop.title || "").trim();
  const topDetail = nextTop && String(nextTop.detail || "").trim();
  if (topTitle) return topDetail ? `Why: ${topTitle} — ${topDetail}` : `Why: ${topTitle}`;

  if (waiting.detail && waiting.label) {
    return `Why: ${waiting.label} — ${waiting.detail}`;
  }
  if (waiting.label) return `Why: ${waiting.label}`;
  if (waiting.detail) return `Why: ${waiting.detail}`;

  const g = String(gate || "").trim();
  const gl = g.toLowerCase();
  if (gl && gl !== "pass" && gl !== "go" && gl !== "—" && gl !== "-") {
    return `Why: release gate is ${g} — open Platform Command to clear it.`;
  }
  return "";
}

/**
 * Pure: the *alive* tooltip for the persistent posture pill.
 * @param {{gate?:string|null, reuseRatio?:number|null, objective?:object|null, pulse?:object|null, nextTop?:object|null, now?:number}} [state]
 * @returns {string}
 */
export function postureTooltip({
  gate = null,
  reuseRatio = null,
  objective = null,
  pulse = null,
  nextTop = null,
  bidContext = null,
  sosLadder = null,
  processWaiting = false,
  needsProcess = false,
  hasOpenable = false,
  now = Date.now(),
} = {}) {
  if (
    !sessionIsLive({
      bidContext,
      gate,
      reuseRatio,
      objective,
      hasOpenable,
      processWaiting,
      needsProcess,
    })
  ) {
    return "";
  }
  const why = postureWhyLine({
    gate,
    reuseRatio,
    objective,
    nextTop,
    bidContext,
    sosLadder,
    processWaiting,
    needsProcess,
    hasOpenable,
  });
  const lines = [];
  if (why) lines.push(why);
  lines.push(postureText({ gate, reuseRatio }));
  const waiting = waitingOnViewModel({
    gate,
    nextTop,
    objective,
    bidContext,
    reuseRatio,
    sosLadder,
    processWaiting: Boolean(processWaiting),
    needsProcess: Boolean(needsProcess),
    hasOpenable: Boolean(hasOpenable),
  });
  // Avoid duplicating the why line when it already carries waiting.label/detail.
  if (waiting.shortLine && !(why && why.includes(waiting.label))) {
    lines.push(waiting.shortLine);
  }
  if (
    waiting.state === "waiting" &&
    waiting.detail &&
    !(why && why.includes(waiting.detail))
  ) {
    lines.push(waiting.detail);
  }
  const obj = objective && typeof objective === "object" ? objective : null;
  const score = obj ? Number(obj.scorePercent) : NaN;
  if (obj && Number.isFinite(score)) {
    const bandWord = plainBand(obj.band);
    lines.push(
      `Runtime objective ${Math.round(score)}% — ${bandWord} (${String(obj.band || "na")})`,
    );
    const top = topDirectionLabel(obj);
    if (top && !(why && why.includes(top))) lines.push(`Next: ${top}`);
  }
  const fresh = freshnessLine(pulse, now);
  if (fresh) lines.push(fresh);
  return lines.join("\n");
}

/**
 * Ensure a waiting-on chip sits as a sibling after `posture` (outside lit's
 * render root). Idempotent.
 * @param {HTMLElement} posture
 * @returns {HTMLElement|null}
 */
function ensureWaitingChip(posture) {
  if (!posture || !posture.parentElement) return null;
  const parent = posture.parentElement;
  let chip = parent.querySelector("[data-spine-waiting]");
  if (chip) return chip;
  chip = posture.ownerDocument.createElement("span");
  chip.setAttribute("class", "luxon-pill");
  chip.dataset.spineWaiting = "";
  chip.setAttribute("role", "status");
  // Visibility: wrap SOS face (laptop + PC) — see spine_sos_visibility.js
  chip.setAttribute("style", waitingChipVisibilityInlineStyle());
  if (posture.nextSibling) parent.insertBefore(chip, posture.nextSibling);
  else parent.appendChild(chip);
  return chip;
}

/**
 * Bind the alive posture tooltip + waiting-on chip to the live stores.
 *
 * @param {HTMLElement} posture                     The stable posture container.
 * @param {Object} stores
 * @param {{get:Function,subscribe:Function}} stores.dfmaGate
 * @param {{get:Function,subscribe:Function}} stores.reuseRatio
 * @param {{get:Function,subscribe:Function}} [stores.objectiveStore]
 * @param {{get:Function,subscribe:Function}} [stores.pulseStore]
 * @param {{get:Function,subscribe:Function}} [stores.nextPlanStore]
 * @param {{get:Function,subscribe:Function}} [stores.bidContextStore]
 * @param {number} [stores.tickMs]
 * @returns {() => void} dispose
 */
export function bindPostureTooltip(
  posture,
  {
    dfmaGate,
    reuseRatio,
    objectiveStore = _runtimeObjective,
    pulseStore = _pulseState,
    nextPlanStore = _nextActionPlan,
    bidContextStore = _bidContext,
    dfmaStore = _dfmaState,
    processWaitingStore = _processWaiting,
    needsProcessStore = _bidNeedsProcess,
    hasOpenableStore = _bidHasOpenable,
    partsTypesStore = _partsBankPartTypes,
    tickMs = 5000,
  } = {},
) {
  if (!posture || !dfmaGate || !reuseRatio) return () => {};
  const read = (s) => (s && typeof s.get === "function" ? s.get() : null);

  const snapshot = () => {
    const plan = read(nextPlanStore);
    const dfma = read(dfmaStore);
    const bidCtx = read(bidContextStore);
    return {
      gate: read(dfmaGate),
      reuseRatio: read(reuseRatio),
      objective: read(objectiveStore),
      pulse: read(pulseStore),
      nextTop: plan && plan.top ? plan.top : null,
      bidContext: bidCtx,
      sosLadder: dfma && typeof dfma === "object" ? dfma.sosLadder : null,
      processWaiting: Boolean(read(processWaitingStore)),
      needsProcess: Boolean(read(needsProcessStore)),
      hasOpenable: Boolean(read(hasOpenableStore)),
      partTypes: read(partsTypesStore),
      stepLibraryVisited: readStepLibraryVisited(bidCtx),
    };
  };

  const chip = ensureWaitingChip(posture);
  /** @type {(() => void)|null} */
  let chipClickDispose = null;
  const paintChip = () => {
    if (!chip) return;
    try {
      const snap = snapshot();
      const live = sessionIsLive(snap);
      const waiting = waitingOnViewModel({ ...snap, hasSession: live });
      const why = postureWhyLine(snap);
      posture.hidden = !live;
      if (why) {
        posture.dataset.postureWhy = why;
        posture.setAttribute("aria-description", why);
      } else {
        delete posture.dataset.postureWhy;
        posture.removeAttribute("aria-description");
      }
      chip.hidden = waiting.state === "quiet";
      chip.style.display = waiting.state === "quiet" ? "none" : "inline-flex";
      if (chipClickDispose) {
        chipClickDispose();
        chipClickDispose = null;
      }
      if (waiting.state === "quiet") {
        chip.textContent = "";
        chip.removeAttribute("title");
        chip.style.cursor = "";
        delete chip.dataset.clickable;
        return;
      }
      // Clarity climb: What's next tag + action; why/detail in title.
      const action = whatsNextActionLine(waiting) || waiting.shortLine;
      chip.replaceChildren();
      const tag = chip.ownerDocument.createElement("span");
      tag.className = "spine-next-cue";
      tag.textContent = tr(WHATS_NEXT_TAG);
      const body = chip.ownerDocument.createElement("span");
      body.textContent = action;
      chip.append(tag, body);
      appendCadenceEchoSpan(
        chip.ownerDocument,
        chip,
        cadenceEchoForChip({
          bidContext: snap.bidContext,
          partTypes: snap.partTypes,
          sosLadder: snap.sosLadder,
          needsProcess: snap.needsProcess,
          processWaiting: snap.processWaiting,
        }),
      );
      chip.dataset.waitingState = waiting.state;
      chip.dataset.signal = waiting.signal || waiting.state;
      // One depth truth (fff_signal_depth) — carriers derive from Do this #1.
      chip.dataset.depth = depthForWaitingSignal(
        waiting.signal,
        readClimbFocus()?.rootCauseId,
      );
      const rootId = readClimbFocus()?.rootCauseId || "";
      chip.dataset.rootId = rootId;
      const trail = buildSignalTrail({ signal: waiting.signal, rootId });
      const tipBits = [why, waiting.detail, trail].filter(Boolean);
      chip.title = tipBits.length
        ? [...new Set(tipBits)].join("\n")
        : waiting.shortLine || "";
      const sosLive = waiting.signal === "sos";
      const colour =
        waiting.state === "idle"
          ? "var(--lux-go-border, #2f6b3a)"
          : sosLive
            ? "var(--lux-info-border, #3a6ea5)"
            : "var(--lux-check-border, #5a4524)";
      const fg =
        waiting.state === "idle"
          ? "var(--lux-go-fg, #9be6a8)"
          : sosLive
            ? "var(--lux-info-fg, #9ecbff)"
            : "var(--lux-check-fg, #f6c177)";
      chip.style.borderColor = colour;
      chip.style.color = fg;
      const pulse = read(pulseStore);
      const pending = Boolean(pulse && pulse.pending);
      chip.style.boxShadow =
        sosLive && pending ? "0 0 0 1px color-mix(in srgb, #9ecbff 55%, transparent)" : "";
      const pathId = waiting.pathway?.id;
      // Autocomplete: clickable whenever a completion pathway exists (incl. idle → Issue).
      if (pathId && waiting.state !== "quiet") {
        chip.dataset.clickable = "1";
        chip.style.cursor = "pointer";
        chip.setAttribute("role", "button");
        chip.tabIndex = 0;
        const go = () => {
          try {
            eventBus.publish?.("request:open_panel", { id: pathId });
          } catch {
            /* pathway is best-effort */
          }
        };
        const onKey = (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            go();
          }
        };
        chip.addEventListener("click", go);
        chip.addEventListener("keydown", onKey);
        chipClickDispose = () => {
          chip.removeEventListener("click", go);
          chip.removeEventListener("keydown", onKey);
        };
      } else {
        chip.style.cursor = "";
        delete chip.dataset.clickable;
        chip.setAttribute("role", "status");
        chip.removeAttribute("tabindex");
      }
    } catch {
      /* chip paint is best-effort */
    }
  };

  const disposeTip = bindLiveTooltip(
    posture,
    [
      dfmaGate,
      reuseRatio,
      objectiveStore,
      pulseStore,
      nextPlanStore,
      bidContextStore,
      processWaitingStore,
      needsProcessStore,
      hasOpenableStore,
      partsTypesStore,
    ],
    () => postureTooltip(snapshot()),
    { tickMs },
  );

  const unsubs = [
    dfmaGate,
    reuseRatio,
    objectiveStore,
    nextPlanStore,
    bidContextStore,
    pulseStore,
    dfmaStore,
    processWaitingStore,
    needsProcessStore,
    hasOpenableStore,
    partsTypesStore,
  ]
    .filter((s) => s && typeof s.subscribe === "function")
    .map((s) => s.subscribe(() => paintChip()));
  try {
    unsubs.push(eventBus.subscribe(DAY_ONE_STEP_VISITED, () => paintChip()));
    unsubs.push(eventBus.subscribe(DAY_ONE_PLATFORM_VISITED, () => paintChip()));
    unsubs.push(eventBus.subscribe(DAY_ONE_LOOP_VISITED, () => paintChip()));
    unsubs.push(eventBus.subscribe(DAY_ONE_ONM_VISITED, () => paintChip()));
  } catch {
    /* optional */
  }
  unsubs.push(subscribeClimbFocus(() => paintChip()));
  paintChip();

  return () => {
    disposeTip();
    try {
      chipClickDispose?.();
    } catch {
      /* idempotent */
    }
    for (const u of unsubs) {
      try {
        u();
      } catch {
        /* idempotent */
      }
    }
    try {
      posture.hidden = false;
      chip?.remove?.();
    } catch {
      /* idempotent */
    }
  };
}
