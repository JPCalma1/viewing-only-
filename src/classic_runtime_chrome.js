/**
 * Classic-shell autocomplete chrome — waiting chip parity with spine.
 * Mounted from bid_context_strip (identity header) so frozen files stay frozen.
 * Skips when spine already owns [data-spine-waiting].
 */

import { waitingOnViewModel, sessionIsLive } from "./runtime_waiting_on.js";
import {
  WHATS_NEXT_TAG,
  whatsNextActionLine,
} from "./runtime_plain_labels.js";
import { tr } from "./i18n.js";
import {
  DAY_ONE_LOOP_VISITED,
  DAY_ONE_ONM_VISITED,
  DAY_ONE_PLATFORM_VISITED,
  DAY_ONE_STEP_VISITED,
} from "./day_one_parts_evidence.js";
import {
  ensureSosPathVisibilityStyles,
  waitingChipVisibilityInlineStyle,
} from "./spine_sos_visibility.js";
import * as eventBus from "./event_bus.js";
import {
  dfmaGate as _dfmaGate,
  dfmaState as _dfmaState,
  runtimeObjective as _runtimeObjective,
  nextActionPlan as _nextActionPlan,
  bidContext as _bidContext,
  reuseRatio as _reuseRatio,
  processWaiting as _processWaiting,
  bidNeedsProcess as _bidNeedsProcess,
  bidHasOpenable as _bidHasOpenable,
  partsBankPartTypes as _partsBankPartTypes,
} from "./state/stores.js";
import { pulseState as _pulseState } from "./runtime_pulse.js";
import { readStepLibraryVisited } from "./day_one_parts_evidence.js";
import { depthForWaitingSignal } from "./fff_signal_depth.js";
import { readClimbFocus } from "./platform_climb_clarity.js";
import { buildSignalTrail } from "./signal_trail.js";
import { appendCadenceEchoSpan, cadenceEchoForChip } from "./yellow_cadence_echo.js";

/**
 * @param {HTMLElement} host  chips row or identity header fragment
 * @param {object} [opts]
 * @returns {() => void}
 */
export function mountClassicWaitingChip(host, opts = {}) {
  if (!host || !(host instanceof HTMLElement)) return () => {};
  const doc = opts.document || host.ownerDocument || document;
  // Spine already paints its own chip — do not double up.
  try {
    if (doc.querySelector?.('.luxon-shell-root[data-spine="1"] [data-spine-waiting]')) {
      return () => {};
    }
    if (doc.querySelector?.("[data-spine-waiting]")) return () => {};
  } catch {
    /* ignore */
  }
  if (host.parentElement?.querySelector?.("[data-classic-waiting]")) {
    return () => {};
  }

  const dfmaGate = opts.dfmaGate || _dfmaGate;
  const dfmaStore = opts.dfmaStore || _dfmaState;
  const objectiveStore = opts.objectiveStore || _runtimeObjective;
  const nextPlanStore = opts.nextPlanStore || _nextActionPlan;
  const bidContextStore = opts.bidContextStore || _bidContext;
  const reuseRatio = opts.reuseRatio || _reuseRatio;
  const processWaitingStore = opts.processWaitingStore || _processWaiting;
  const needsProcessStore = opts.needsProcessStore || _bidNeedsProcess;
  const hasOpenableStore = opts.hasOpenableStore || _bidHasOpenable;
  const partsTypesStore = opts.partsBankPartTypes || _partsBankPartTypes;
  const pulseStore = opts.pulseStore || _pulseState;
  const read = (s) => (s && typeof s.get === "function" ? s.get() : null);

  ensureSosPathVisibilityStyles(doc);
  const chip = doc.createElement("span");
  chip.setAttribute("class", "luxon-pill");
  chip.dataset.classicWaiting = "";
  chip.dataset.spineWaiting = ""; // shared selector for tests / CSS
  chip.setAttribute("role", "status");
  chip.setAttribute(
    "style",
    waitingChipVisibilityInlineStyle({ display: "none" }),
  );
  if (host.nextSibling) host.parentElement?.insertBefore(chip, host.nextSibling);
  else host.parentElement?.appendChild(chip) || host.appendChild(chip);

  /** @type {(() => void)|null} */
  let clickDispose = null;

  const paint = () => {
    try {
      // If spine mounted later, hide classic chip.
      if (doc.querySelector?.('.luxon-shell-root[data-spine="1"]')) {
        chip.style.display = "none";
        return;
      }
      const plan = read(nextPlanStore);
      const dfma = read(dfmaStore);
      const bidCtx = read(bidContextStore);
      const snap = {
        gate: read(dfmaGate),
        reuseRatio: read(reuseRatio),
        objective: read(objectiveStore),
        nextTop: plan && plan.top ? plan.top : null,
        bidContext: bidCtx,
        sosLadder: dfma && typeof dfma === "object" ? dfma.sosLadder : null,
        processWaiting: Boolean(read(processWaitingStore)),
        needsProcess: Boolean(read(needsProcessStore)),
        hasOpenable: Boolean(read(hasOpenableStore)),
        partTypes: read(partsTypesStore),
        stepLibraryVisited: readStepLibraryVisited(bidCtx),
      };
      const live = sessionIsLive(snap);
      const waiting = waitingOnViewModel({ ...snap, hasSession: live });
      if (clickDispose) {
        clickDispose();
        clickDispose = null;
      }
      if (!live) {
        // Bid/session resume already owns the Switch face — do not twin it
        // with a cold "Open a bid" that pretends nothing happened.
        if (
          doc.querySelector?.('[data-resume-notice="1"]') ||
          doc.querySelector?.('[data-session-resume-notice="1"]')
        ) {
          chip.style.display = "none";
          chip.textContent = "";
          return;
        }
        // Field audit: hiding the chip on a cold session left a new operator
        // with no GPS at all on classic. Cold face: point at Versions.
        chip.style.display = "inline-flex";
        chip.replaceChildren();
        const coldTag = chip.ownerDocument.createElement("span");
        coldTag.className = "spine-next-cue";
        coldTag.textContent = tr(WHATS_NEXT_TAG);
        const coldBody = chip.ownerDocument.createElement("span");
        coldBody.textContent = tr("Open a bid — Versions →");
        chip.append(coldTag, coldBody);
        appendCadenceEchoSpan(
          chip.ownerDocument,
          chip,
          cadenceEchoForChip({ bidOpened: false }),
        );
        chip.title = tr("No bid is live yet. Request reprocess / Open in Versions to start the climb.");
        chip.dataset.waitingState = "cold";
        chip.dataset.signal = "cold";
        chip.dataset.depth = "";
        chip.style.borderColor = "var(--lux-check-border, #5a4524)";
        chip.style.color = "var(--lux-check-fg, #f6c177)";
        chip.style.cursor = "pointer";
        chip.dataset.clickable = "1";
        chip.setAttribute("role", "button");
        chip.tabIndex = 0;
        const goCold = () => {
          try {
            eventBus.publish?.("request:open_panel", { id: "versions" });
          } catch {
            /* best-effort */
          }
        };
        const onColdKey = (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            goCold();
          }
        };
        chip.addEventListener("click", goCold);
        chip.addEventListener("keydown", onColdKey);
        clickDispose = () => {
          chip.removeEventListener("click", goCold);
          chip.removeEventListener("keydown", onColdKey);
        };
        return;
      }
      if (waiting.state === "quiet") {
        chip.style.display = "none";
        chip.textContent = "";
        return;
      }
      chip.style.display = "inline-flex";
      chip.replaceChildren();
      const tag = chip.ownerDocument.createElement("span");
      tag.className = "spine-next-cue";
      tag.textContent = tr(WHATS_NEXT_TAG);
      const body = chip.ownerDocument.createElement("span");
      body.textContent = whatsNextActionLine(waiting) || waiting.shortLine;
      chip.append(tag, body);
      appendCadenceEchoSpan(
        chip.ownerDocument,
        chip,
        cadenceEchoForChip({
          bidContext: bidCtx,
          partTypes: snap.partTypes,
          sosLadder: snap.sosLadder,
          needsProcess: snap.needsProcess,
          processWaiting: snap.processWaiting,
        }),
      );
      const rootId = readClimbFocus()?.rootCauseId || "";
      const trail = buildSignalTrail({ signal: waiting.signal, rootId });
      chip.title = [waiting.detail || waiting.shortLine, trail]
        .filter(Boolean)
        .join("\n");
      chip.dataset.waitingState = waiting.state;
      chip.dataset.signal = waiting.signal || waiting.state;
      chip.dataset.rootId = rootId;
      // One depth truth (fff_signal_depth) — carriers derive from Do this #1.
      chip.dataset.depth = depthForWaitingSignal(
        waiting.signal,
        readClimbFocus()?.rootCauseId,
      );
      const sosLive = waiting.signal === "sos";
      chip.style.borderColor =
        waiting.state === "idle"
          ? "var(--lux-go-border, #2f6b3a)"
          : sosLive
            ? "var(--lux-info-border, #3a6ea5)"
            : "var(--lux-check-border, #5a4524)";
      chip.style.color =
        waiting.state === "idle"
          ? "var(--lux-go-fg, #9be6a8)"
          : sosLive
            ? "var(--lux-info-fg, #9ecbff)"
            : "var(--lux-check-fg, #f6c177)";
      const pathId = waiting.pathway?.id;
      if (pathId) {
        chip.style.cursor = "pointer";
        chip.dataset.clickable = "1";
        chip.setAttribute("role", "button");
        chip.tabIndex = 0;
        const go = () => {
          try {
            eventBus.publish?.("request:open_panel", { id: pathId });
          } catch {
            /* best-effort */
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
        clickDispose = () => {
          chip.removeEventListener("click", go);
          chip.removeEventListener("keydown", onKey);
        };
      } else {
        chip.style.cursor = "";
        delete chip.dataset.clickable;
        chip.setAttribute("role", "status");
        chip.removeAttribute("tabindex");
      }
      const pulse = read(pulseStore);
      chip.style.boxShadow =
        sosLive && pulse?.pending
          ? "0 0 0 1px color-mix(in srgb, #9ecbff 55%, transparent)"
          : "";
    } catch {
      /* chip paint is best-effort */
    }
  };

  const unsubs = [
    dfmaGate,
    dfmaStore,
    objectiveStore,
    nextPlanStore,
    bidContextStore,
    reuseRatio,
    pulseStore,
    processWaitingStore,
    needsProcessStore,
    hasOpenableStore,
    partsTypesStore,
  ]
    .filter((s) => s && typeof s.subscribe === "function")
    .map((s) => s.subscribe(() => paint()));
  try {
    unsubs.push(eventBus.subscribe(DAY_ONE_STEP_VISITED, () => paint()));
    unsubs.push(eventBus.subscribe(DAY_ONE_PLATFORM_VISITED, () => paint()));
    unsubs.push(eventBus.subscribe(DAY_ONE_LOOP_VISITED, () => paint()));
    unsubs.push(eventBus.subscribe(DAY_ONE_ONM_VISITED, () => paint()));
  } catch {
    /* optional */
  }
  paint();

  return () => {
    try {
      clickDispose?.();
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
      chip.remove();
    } catch {
      /* idempotent */
    }
  };
}
