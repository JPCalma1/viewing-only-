/**
 * Day-one → Approve corridor strip — Upload → … → ONM → Withdraw.
 * Lives in Bring-in (same column as ops_after_open). Tip Slip: CTA quiets when
 * spine Suggested next already owns the same panel (amber stays on spine).
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { deriveDayOneJourney } from "./day_one_journey.js";
import { waitingOnViewModel } from "./runtime_waiting_on.js";
import { readDeliverablesAwaiting } from "./ready_for_approve_signal.js";
import { readFffWipStreams } from "./platform_fff_wip.js";
import { getOpenManifest } from "./open_manifest_bridge.js";
import { isPreSplitOwnerGltf } from "./primary_gltf_open.js";
import { isOwnerGltfMintPending } from "./owner_step_mint_pending.js";
import {
  DAY_ONE_LOOP_VISITED,
  DAY_ONE_ONM_VISITED,
  DAY_ONE_PLATFORM_VISITED,
  DAY_ONE_STEP_VISITED,
} from "./day_one_parts_evidence.js";
import { mountDayOneMenuChrome } from "./day_one_menu.js";
import {
  bidContext as _bidContext,
  processWaiting as _processWaiting,
  bidNeedsProcess as _bidNeedsProcess,
  bidHasOpenable as _bidHasOpenable,
  reuseRatio as _reuseRatio,
  dfmaState as _dfmaState,
  nextActionPlan as _nextActionPlan,
  dfmaGate as _dfmaGate,
  runtimeObjective as _runtimeObjective,
  partsBankPartTypes as _partsBankPartTypes,
} from "./state/stores.js";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { ensureHarnessTypography } from "./harness_typography.js";

const STYLE_ID = "luxon-day-one-journey-strip";

let reservedHost = null;

function ensureStyles(doc) {
  if (!doc?.head) return;
  ensureHarnessTypography(doc);
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = "#day_one_journey_strip{margin:0 0 8px;padding:8px 10px;border:1px solid #3a4658;border-radius:8px;background:#161b24;color:#e8eef8}#day_one_journey_strip[hidden]{display:none!important}.day-one-journey__label{font-weight:800;color:#8eb4f0;margin:0 0 4px}.day-one-journey__ask{margin:0 0 6px;color:#9aa1ad}.day-one-journey__steps,.day-one-journey__actions{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.day-one-journey__steps{margin:0 0 8px}.day-one-journey__step{padding:3px 8px;border-radius:999px;border:1px solid #3a4658;background:#222833;color:#9aa1ad}";
  doc.head.appendChild(style);
}

/**
 * @param {object} [opts]
 * @returns {() => void}
 */
export function mountDayOneJourneyStrip(opts = {}) {
  const doc = opts.document || document;
  const read = (s) => (s && typeof s.get === "function" ? s.get() : null);
  const bidStore = opts.bidContextStore || _bidContext;
  const processWaitingStore = opts.processWaitingStore || _processWaiting;
  const needsProcessStore = opts.needsProcessStore || _bidNeedsProcess;
  const hasOpenableStore = opts.hasOpenableStore || _bidHasOpenable;
  const reuseRatioStore = opts.reuseRatioStore || _reuseRatio;
  const dfmaStore = opts.dfmaStateStore || _dfmaState;
  const nextPlanStore = opts.nextActionPlanStore || _nextActionPlan;
  const dfmaGateStore = opts.dfmaGateStore || _dfmaGate;
  const objectiveStore = opts.runtimeObjectiveStore || _runtimeObjective;
  const partTypesStore = opts.partTypesStore || _partsBankPartTypes;

  ensureStyles(doc);

  let host = doc.getElementById("day_one_journey_strip");
  if (!host && reservedHost && reservedHost.ownerDocument === doc) host = reservedHost;
  if (!host) {
    host = doc.createElement("div");
    host.id = "day_one_journey_strip";
    host.setAttribute("role", "navigation");
    host.setAttribute("aria-label", tr("Day-one path"));
  }
  reservedHost = host;

  function bringInPane() {
    return (
      opts.bringInPane ||
      doc.querySelector?.(
        '.luxon-shell-root[data-spine="1"] .spine-pane[data-stage="bring_in"]',
      ) ||
      null
    );
  }

  /** True once the strip lives in Bring-in. Never park it on the first screen. */
  function placeHost() {
    const pane = bringInPane();
    if (!pane) return false;
    if (host.parentElement !== pane) {
      const ops = pane.querySelector?.("#ops_after_open_banner");
      if (ops) pane.insertBefore(host, ops);
      else {
        const chip = pane.querySelector?.("[data-spine-rcd-chip-host]");
        if (chip) chip.after(host);
        else pane.insertBefore(host, pane.firstChild);
      }
    }
    return true;
  }

  let paneWatch = null;
  function watchForPane() {
    if (paneWatch || placeHost()) return;
    const root = doc.querySelector?.(".luxon-shell-root") || doc.body;
    if (!root) return;
    paneWatch = new MutationObserver(() => {
      if (!placeHost()) return;
      paneWatch.disconnect();
      paneWatch = null;
      paint();
    });
    paneWatch.observe(root, { childList: true, subtree: true });
  }

  const paint = () => {
    if (!placeHost()) {
      watchForPane();
      return;
    }
    const dfma = read(dfmaStore);
    let preSplit = false;
    let mintPending = false;
    try {
      const man = getOpenManifest();
      preSplit = isPreSplitOwnerGltf(man);
      mintPending = isOwnerGltfMintPending(man);
    } catch {
      preSplit = false;
      mintPending = false;
    }
    const journey = deriveDayOneJourney({
      bidContext: read(bidStore),
      processWaiting: Boolean(read(processWaitingStore)),
      needsProcess: Boolean(read(needsProcessStore)),
      hasOpenable: Boolean(read(hasOpenableStore)),
      reuseRatio: read(reuseRatioStore),
      partTypes: read(partTypesStore),
      sosLadder: dfma && typeof dfma === "object" ? dfma.sosLadder : null,
      streams: readFffWipStreams().streams,
      // Slip Approve corridor — gate Hold → Create draft after ONM bind.
      gate: read(dfmaGateStore),
      // Live count from Platform Command refresh; null = never witnessed,
      // which keeps checkpoint 8 honest (never false-green Withdraw).
      deliverablesAwaiting: readDeliverablesAwaiting(),
      preSplit,
      mintPending,
    });

    // Always visible in Bring-in — cold start highlights Upload.
    host.hidden = false;
    host.replaceChildren();
    host.dataset.dayOneJourney = "1";
    host.dataset.currentStep = journey.currentId;

    const label = doc.createElement("div");
    label.className = "day-one-journey__label";
    label.textContent = tr("Day-one path");
    host.appendChild(label);

    const row = doc.createElement("div");
    row.className = "day-one-journey__steps";
    for (const step of journey.steps) {
      const pill = doc.createElement("button");
      pill.type = "button";
      pill.className = "day-one-journey__step";
      pill.dataset.step = step.id;
      pill.dataset.level = step.level;
      pill.textContent = tr(step.label);
      pill.title = tr(step.label);
      pill.addEventListener("click", () => {
        try {
          eventBus.publish("request:open_panel", {
            id: step.panelId,
            source: "day_one_journey",
          });
        } catch {
          /* best-effort */
        }
      });
      row.appendChild(pill);
    }
    host.appendChild(row);

    const actions = doc.createElement("div");
    actions.className = "day-one-journey__actions";
    // Tip Slip: spine Suggested next owns amber when it already points here.
    let sameAsSuggested = false;
    try {
      const dfmaSnap = dfma && typeof dfma === "object" ? dfma : null;
      const waiting = waitingOnViewModel({
        gate: read(dfmaGateStore),
        reuseRatio: read(reuseRatioStore),
        partTypes: read(partTypesStore),
        objective: read(objectiveStore),
        nextTop: read(nextPlanStore)?.top || null,
        bidContext: read(bidStore),
        sosLadder: dfmaSnap?.sosLadder || null,
        processWaiting: Boolean(read(processWaitingStore)),
        needsProcess: Boolean(read(needsProcessStore)),
        hasOpenable: Boolean(read(hasOpenableStore)),
        streams: readFffWipStreams().streams,
      });
      sameAsSuggested =
        Boolean(waiting?.pathway?.id) &&
        String(waiting.pathway.id) === String(journey.ctaPanelId);
    } catch {
      sameAsSuggested = false;
    }
    const ctaFace = sameAsSuggested
      ? tr("Same panel as Suggested next →")
      : tr(journey.ctaLabel);
    const ctaPayload = { id: journey.ctaPanelId };
    if (journey.ctaRoute) ctaPayload.route = journey.ctaRoute;
    actions.appendChild(
      pathwayButton(ctaFace, ctaPayload, {
        document: doc,
        next: !sameAsSuggested,
        quiet: sameAsSuggested,
      }),
    );
    host.appendChild(actions);
  };

  paint();
  const unsubs = [];
  for (const store of [
    bidStore,
    processWaitingStore,
    needsProcessStore,
    hasOpenableStore,
    reuseRatioStore,
    partTypesStore,
    dfmaStore,
    nextPlanStore,
    dfmaGateStore,
    objectiveStore,
  ]) {
    if (store && typeof store.subscribe === "function") {
      unsubs.push(store.subscribe(() => paint()));
    }
  }
  try {
    unsubs.push(eventBus.subscribe("bid:context_changed", () => paint()));
    unsubs.push(eventBus.subscribe(DAY_ONE_STEP_VISITED, () => paint()));
    unsubs.push(eventBus.subscribe(DAY_ONE_PLATFORM_VISITED, () => paint()));
    unsubs.push(eventBus.subscribe(DAY_ONE_LOOP_VISITED, () => paint()));
    unsubs.push(eventBus.subscribe(DAY_ONE_ONM_VISITED, () => paint()));
    unsubs.push(
      eventBus.subscribe(TOPICS.REQUEST_OPEN_PANEL, (payload) => {
        if (String(payload?.reason || "") === "formless_promoted") paint();
      }),
    );
  } catch {
    /* optional */
  }

  // High-impact: collapse Menu button forest until Open + STEP visit.
  let disposeMenu = () => {};
  try {
    disposeMenu = mountDayOneMenuChrome({
      bidContext: bidStore,
      reuseRatio: reuseRatioStore,
      document: doc,
    });
  } catch {
    disposeMenu = () => {};
  }

  return () => {
    try {
      paneWatch?.disconnect();
      paneWatch = null;
    } catch {
      /* ignore */
    }
    try {
      disposeMenu?.();
    } catch {
      /* ignore */
    }
    for (const u of unsubs) {
      try {
        u?.();
      } catch {
        /* ignore */
      }
    }
  };
}
