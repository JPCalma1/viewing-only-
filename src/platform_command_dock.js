/**
 * Strategy C — Platform Command persistent dock.
 *
 * Always-on glance into the command centre (fixed above the decision strip).
 * Not a Menu twin, not a sixth SOS rung, not a second problem board.
 * Opens the existing manufacturing panel; spine Suggested next keeps amber.
 *
 * Visibility: armed only when the portal is active (not body.luxon-landing),
 * so we never inflate bottom chrome on the public landing / hide a phantom gap.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { waitingOnViewModel, sessionIsLive, approveCorridorOwed } from "./runtime_waiting_on.js";
import { snapshotIsOpen } from "./state/open_snapshot.js";
import {
  PLATFORM_COMMAND_DOCK_FACE,
  FFF_WIP_OPEN_LABEL,
  isSosPatternGreen,
} from "./sos_doctrine.js";
import {
  optimizationSecondGearLine,
  readFffWipStreams,
} from "./platform_fff_wip.js";
import { hasDayOnePartsEvidence } from "./day_one_parts_evidence.js";
import { readClimbFocus, subscribeClimbFocus } from "./platform_climb_clarity.js";
import { fffDepthStageColor, readFffDepthStage } from "./fff_depth_stages.js";
import { feedOwedAfterOpen } from "./stage_yellow.js";
import {
  buildStamp,
  fetchDeployedVersion,
  isStaleBuild,
  reloadPastStaleCache,
} from "./build_stamp.js";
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
import * as eventBus from "./event_bus.js";
import {
  DAY_ONE_LOOP_VISITED,
  DAY_ONE_ONM_VISITED,
  DAY_ONE_PLATFORM_VISITED,
  DAY_ONE_STEP_VISITED,
} from "./day_one_parts_evidence.js";

export const DOCK_ID = "platform_command_dock";
export const DOCK_PANEL_ID = "manufacturing";
const STYLE_ID = "luxon-platform-command-dock";
const EXPAND_KEY = "luxon.pc.dock.expand.v1";

/** @type {null | (() => void)} */
let _singletonDispose = null;

/**
 * Pure view model for the persistent dock.
 * @param {{
 *   waiting?: { state?: string, signal?: string, shortLine?: string, detail?: string, pathway?: { id?: string } }|null,
 *   panelOpen?: boolean,
 *   expanded?: boolean,
 *   stale?: boolean,
 *   secondGearLine?: string|null,
 *   climbFocus?: { nextStripLine?: string, afterClearLine?: string, focusLine?: string }|null,
 *   depthStages?: { active?: string, liveLine?: string, caption?: string }|null,
 *   bidOpened?: boolean,
 *   partTypes?: number|null,
 * }} [input]
 */
export function platformCommandDockModel(input = {}) {
  const waiting = input.waiting && typeof input.waiting === "object" ? input.waiting : null;
  const panelOpen = Boolean(input.panelOpen);
  const expanded = Boolean(input.expanded);
  const stale = Boolean(input.stale);
  const quiet = !waiting || waiting.state === "quiet";
  const fff = waiting?.signal === "fff_wip";
  const secondGear =
    !fff && !stale
      ? String(input.secondGearLine || "").trim() || null
      : null;
  const climbFocus =
    input.climbFocus && typeof input.climbFocus === "object"
      ? input.climbFocus
      : readClimbFocus();
  const focusStatus = String(
    climbFocus?.nextStripLine || climbFocus?.focusLine || "",
  ).trim();
  const depth =
    input.depthStages && typeof input.depthStages === "object"
      ? input.depthStages
      : readFffDepthStage();
  const depthLine = String(depth?.liveLine || depth?.caption || "").trim();
  const depthActive = String(depth?.active || "").trim();
  let statusLine = tr("Clear open problems on Platform Command");
  if (stale) {
    statusLine = tr("New build available — reload to see Platform Command updates");
  } else if (focusStatus && (panelOpen || !quiet || fff)) {
    // Same brain as Shared problem board Do this #1.
    statusLine = focusStatus;
  } else if (panelOpen) {
    statusLine = tr("Command centre open — Approve stays in-panel");
  } else if (!quiet && waiting?.shortLine) {
    statusLine = String(waiting.shortLine).trim();
  } else if (depthActive === "quiet" || secondGear) {
    statusLine = tr(
      "Engineered (as-built) — operations can produce. That's the end.",
    );
  }
  const ctaLabel = fff ? FFF_WIP_OPEN_LABEL : tr("Open Platform Command →");
  /** @type {"open"|"act"|"check"|"quiet"|"stale"} */
  let tone = "quiet";
  if (stale) tone = "stale";
  else if (panelOpen) tone = "open";
  else if (waiting?.state === "act" || waiting?.state === "error") tone = "act";
  else if (!quiet || focusStatus) tone = "check";
  const detailBits = [
    String(climbFocus?.afterClearLine || "").trim(),
    depthLine,
    secondGear,
    PLATFORM_COMMAND_DOCK_FACE,
  ].filter(Boolean);
  const waitPanel = String(waiting?.pathway?.id || "");
  return {
    brand: tr("Platform Command"),
    statusLine,
    detail: detailBits[0] || PLATFORM_COMMAND_DOCK_FACE,
    secondGearLine: secondGear,
    climbFocusLine: focusStatus,
    depthLine,
    depthActive,
    tone,
    panelOpen,
    showOpenCta:
      !panelOpen &&
      !stale &&
      waitPanel !== "components" &&
      !feedOwedAfterOpen({
        bidOpened: input.bidOpened,
        partTypes: input.partTypes,
      }),
    showReload: stale,
    ctaLabel,
    pathwayId: DOCK_PANEL_ID,
    expanded,
    waitingSignal: waiting?.signal || "",
  };
}

/**
 * @param {Document} [doc]
 * @returns {boolean}
 */
export function manufacturingPanelIsOpen(doc = document) {
  const el = doc?.getElementById?.(`${DOCK_PANEL_ID}_panel`);
  return Boolean(el?.classList?.contains("visible"));
}

/**
 * Dock only arms when the operator is inside the portal (not public landing).
 * @param {Document} [doc]
 */
export function dockPortalActive(doc = document) {
  try {
    return !doc?.body?.classList?.contains("luxon-landing");
  } catch {
    return true;
  }
}

function ensureStyles(doc) {
  if (!doc?.head || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    /* Token split (field photo 2026-08-27): the dock must NEVER inflate
       --luxon-shell-strip-h — that is the decision strip's OWN height, and
       inflating it grew the strip into the dock's band (Tier-1 + ticker
       painted mid-dock). The dock publishes the total bottom-stack height
       as --luxon-shell-bottom-h; clearance consumers (canvas, spine rails,
       body-fixed chips) read that instead. */
    .luxon-shell-root[data-pc-dock="1"] {
      --luxon-pc-dock-h: 44px;
      --luxon-shell-bottom-h: calc(var(--luxon-shell-strip-h, 40px) + var(--luxon-pc-dock-h));
      /* Rails/spine used strip-reserve (64px) while canvas used bottom-h —
         unify so the stack clearance matches the dock + strip. */
      --luxon-shell-strip-reserve: var(--luxon-shell-bottom-h);
    }
    .luxon-shell-root[data-pc-dock="1"][data-pc-dock-expand="1"] {
      --luxon-pc-dock-h: 66px;
    }
    /* Body-scope mirror so body-fixed chips (Full-model STEP chip, back
       chip, upload banner) can clear the stack — resolved at body scope. */
    body.has-shell:has(.luxon-shell-root[data-pc-dock="1"]) {
      --luxon-shell-bottom-h: calc(var(--luxon-shell-strip-h, 40px) + var(--luxon-pc-dock-h, 44px));
    }
    body.has-shell:has(.luxon-shell-root[data-pc-dock="1"][data-pc-dock-expand="1"]) {
      --luxon-shell-bottom-h: calc(var(--luxon-shell-strip-h, 40px) + var(--luxon-pc-dock-h, 66px));
    }
    #${DOCK_ID} {
      box-sizing: border-box;
      position: absolute;
      left: 0;
      right: 0;
      bottom: var(--luxon-shell-strip-h, 40px);
      z-index: 8;
      /* Shell root is pointer-events:none; only [data-shell-region]
         children opt back in. The dock is appended to the shell, not a
         region — without this the painted Open Platform Command → CTA
         (and brand / Reload) cannot receive clicks. Same disease as the
         spine bar covering the disclaimer Acknowledge. */
      pointer-events: auto;
      height: var(--luxon-pc-dock-h, 44px);
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 2px;
      padding: 6px 14px 5px;
      border-top: 1px solid rgba(61, 139, 253, 0.55);
      border-bottom: 1px solid rgba(61, 139, 253, 0.35);
      background:
        linear-gradient(90deg, rgba(61, 139, 253, 0.28) 0%, rgba(18, 24, 34, 0.98) 38%, rgba(18, 24, 34, 0.99) 100%);
      color: #e8eef8;
      font: 12px/1.3 ui-sans-serif, system-ui, sans-serif;
      box-shadow: 0 -6px 18px rgba(0, 0, 0, 0.35);
    }
    #${DOCK_ID}[hidden] { display: none !important; }
    body.luxon-landing #${DOCK_ID} { display: none !important; }
    #${DOCK_ID}[data-tone="check"] {
      border-top-color: rgba(214, 168, 75, 0.75);
      background:
        linear-gradient(90deg, rgba(214, 168, 75, 0.28) 0%, rgba(18, 24, 34, 0.98) 38%, rgba(18, 24, 34, 0.99) 100%);
    }
    #${DOCK_ID}[data-tone="act"] {
      border-top-color: rgba(233, 92, 92, 0.75);
      background:
        linear-gradient(90deg, rgba(233, 92, 92, 0.28) 0%, rgba(18, 24, 34, 0.98) 38%, rgba(18, 24, 34, 0.99) 100%);
    }
    #${DOCK_ID}[data-tone="open"] {
      border-top-color: rgba(94, 192, 109, 0.75);
      background:
        linear-gradient(90deg, rgba(94, 192, 109, 0.24) 0%, rgba(18, 24, 34, 0.98) 38%, rgba(18, 24, 34, 0.99) 100%);
    }
    #${DOCK_ID}[data-tone="stale"] {
      border-top-color: rgba(61, 139, 253, 0.9);
      background:
        linear-gradient(90deg, rgba(61, 139, 253, 0.4) 0%, rgba(18, 24, 34, 0.98) 38%, rgba(18, 24, 34, 0.99) 100%);
    }
    #${DOCK_ID} .pc-dock__row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 10px;
      row-gap: 2px;
      min-width: 0;
    }
    #${DOCK_ID} .pc-dock__brand {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 0;
      border: 0;
      background: transparent;
      color: #b7d6ff;
      font: inherit;
      font-weight: 800;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      font-size: var(--lux-fs-xs, 0.8rem);
      cursor: pointer;
    }
    #${DOCK_ID} .pc-dock__brand:focus-visible {
      outline: 2px solid #3d8bfd;
      outline-offset: 2px;
      border-radius: 3px;
    }
    #${DOCK_ID} .pc-dock__mark {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      border-radius: 5px;
      border: 1px solid rgba(61, 139, 253, 0.75);
      background: rgba(61, 139, 253, 0.28);
      color: #eff6ff;
      font-size: var(--lux-fs-xs, 0.8rem);
      font-weight: 900;
    }
    #${DOCK_ID}[data-tone="open"] .pc-dock__mark {
      border-color: rgba(94, 192, 109, 0.75);
      background: rgba(94, 192, 109, 0.28);
      color: #b7f0d2;
    }
    #${DOCK_ID}[data-tone="check"] .pc-dock__mark,
    #${DOCK_ID}[data-tone="stale"] .pc-dock__mark {
      border-color: rgba(214, 168, 75, 0.75);
      background: rgba(214, 168, 75, 0.25);
      color: #f5ecd0;
    }
    #${DOCK_ID} .pc-dock__status {
      flex: 1 1 auto;
      min-width: 0;
      max-width: min(48vw, 420px);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: var(--lux-fs-xs, 0.8rem);
      font-weight: 700;
      color: #f5f7fb;
    }
    @media (max-width: 900px) {
      #${DOCK_ID} .pc-dock__actions {
        flex: 1 1 100%;
        justify-content: flex-end;
      }
      #${DOCK_ID} .pc-dock__status {
        max-width: min(72vw, 520px);
      }
    }
    #${DOCK_ID} .pc-dock__actions {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    #${DOCK_ID} .pc-dock__detail {
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #9aa8bc;
      line-height: 1.3;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 100%;
    }
    #${DOCK_ID}[data-expanded="0"] .pc-dock__detail {
      display: none;
    }
    @media (prefers-reduced-motion: no-preference) {
      #${DOCK_ID} {
        animation: lux-pc-dock-in 280ms ease-out;
      }
      @keyframes lux-pc-dock-in {
        from { opacity: 0; transform: translateY(8px); }
        to { opacity: 1; transform: translateY(0); }
      }
      #${DOCK_ID}[data-tone="check"] .pc-dock__mark,
      #${DOCK_ID}[data-tone="act"] .pc-dock__mark,
      #${DOCK_ID}[data-tone="stale"] .pc-dock__mark {
        animation: lux-pc-dock-pulse 1.8s ease-in-out infinite;
      }
      @keyframes lux-pc-dock-pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.55; }
      }
    }
    @media (max-width: 719px) {
      #${DOCK_ID} .pc-dock__brand span:last-child {
        display: none;
      }
    }
  `;
  doc.head.appendChild(style);
}

function readExpand(storage) {
  try {
    return storage?.getItem?.(EXPAND_KEY) === "1";
  } catch {
    return false;
  }
}

function writeExpand(storage, on) {
  try {
    storage?.setItem?.(EXPAND_KEY, on ? "1" : "0");
  } catch {
    /* ignore */
  }
}

/**
 * Mount the persistent Platform Command dock (singleton).
 * @param {{
 *   document?: Document,
 *   storage?: Storage|null,
 *   bus?: { publish?: Function, subscribe?: Function },
 *   forceRemount?: boolean,
 *   bidContextStore?: object,
 *   nextPlanStore?: object,
 *   dfmaGate?: object,
 *   dfmaStore?: object,
 *   objectiveStore?: object,
 *   reuseRatio?: object,
 *   processWaitingStore?: object,
 *   needsProcessStore?: object,
 *   hasOpenableStore?: object,
 *   fetchDeployedVersion?: typeof fetchDeployedVersion,
 *   buildStamp?: typeof buildStamp,
 * }} [opts]
 * @returns {() => void}
 */
export function mountPlatformCommandDock(opts = {}) {
  const doc = opts.document || document;
  if (_singletonDispose && doc.getElementById(DOCK_ID) && !opts.forceRemount) {
    return _singletonDispose;
  }
  if (opts.forceRemount && _singletonDispose) {
    try {
      _singletonDispose();
    } catch {
      /* ignore */
    }
  }

  const storage =
    opts.storage ||
    (typeof localStorage !== "undefined" ? localStorage : null);
  const bus = opts.bus || eventBus;
  const read = (s) => (s && typeof s.get === "function" ? s.get() : null);
  const fetchVer = opts.fetchDeployedVersion || fetchDeployedVersion;
  const stampFn = opts.buildStamp || buildStamp;

  const bidContextStore = opts.bidContextStore || _bidContext;
  const nextPlanStore = opts.nextPlanStore || _nextActionPlan;
  const dfmaGate = opts.dfmaGate || _dfmaGate;
  const dfmaStore = opts.dfmaStore || _dfmaState;
  const objectiveStore = opts.objectiveStore || _runtimeObjective;
  const reuseRatio = opts.reuseRatio || _reuseRatio;
  const processWaitingStore = opts.processWaitingStore || _processWaiting;
  const needsProcessStore = opts.needsProcessStore || _bidNeedsProcess;
  const hasOpenableStore = opts.hasOpenableStore || _bidHasOpenable;
  const partTypesStore = opts.partTypesStore || _partsBankPartTypes;

  ensureStyles(doc);

  let host = doc.getElementById(DOCK_ID);
  if (!host) {
    host = doc.createElement("div");
    host.id = DOCK_ID;
    host.setAttribute("role", "region");
    host.setAttribute("aria-label", tr("Platform Command dock"));
  }

  const root =
    doc.querySelector?.(".luxon-shell-root") ||
    host.closest?.(".luxon-shell-root") ||
    null;

  function placeHost() {
    const shell =
      root ||
      doc.querySelector?.(".luxon-shell-root") ||
      opts.host ||
      doc.body;
    if (!shell) return;
    if (host.parentElement !== shell) shell.appendChild(host);
  }
  placeHost();

  let expanded = readExpand(storage);
  let stale = false;

  const paint = () => {
    placeHost();
    const active = dockPortalActive(doc);
    const shell = doc.querySelector?.(".luxon-shell-root");
    if (shell) {
      if (active) {
        shell.dataset.pcDock = "1";
        shell.dataset.pcDockExpand = expanded ? "1" : "0";
      } else {
        delete shell.dataset.pcDock;
        delete shell.dataset.pcDockExpand;
      }
    }
    host.hidden = !active;
    if (!active) {
      host.replaceChildren();
      return;
    }

    const plan = read(nextPlanStore);
    const dfma = read(dfmaStore);
    const snap = {
      gate: read(dfmaGate),
      reuseRatio: read(reuseRatio),
      objective: read(objectiveStore),
      nextTop: plan && plan.top ? plan.top : null,
      bidContext: read(bidContextStore),
      sosLadder: dfma && typeof dfma === "object" ? dfma.sosLadder : null,
      processWaiting: Boolean(read(processWaitingStore)),
      needsProcess: Boolean(read(needsProcessStore)),
      hasOpenable: Boolean(read(hasOpenableStore)),
      partTypes: read(partTypesStore),
    };
    const live = sessionIsLive(snap);
    const waiting = waitingOnViewModel({ ...snap, hasSession: live });
    const cached = readFffWipStreams();
    const patternGreen =
      cached.patternGreen !== undefined
        ? Boolean(cached.patternGreen)
        : isSosPatternGreen(snap.sosLadder);
    const secondGearLine = optimizationSecondGearLine({
      streams: cached.streams,
      patternGreen,
      reuseRatio: snap.reuseRatio,
      partTypes: hasDayOnePartsEvidence({
        partTypes: snap.partTypes,
        reuseRatio: snap.reuseRatio,
        bidContext: snap.bidContext,
      })
        ? 1
        : 0,
      waitingSignal: waiting?.signal || "",
      approveCorridorOwed: approveCorridorOwed({
        bidContext: snap.bidContext,
        hasOpenable: snap.hasOpenable,
        processWaiting: snap.processWaiting,
        reuseRatio: snap.reuseRatio,
        streams: cached.streams,
        sosLadder: snap.sosLadder,
        gate: snap.gate,
      }),
    });
    const model = platformCommandDockModel({
      waiting,
      panelOpen: manufacturingPanelIsOpen(doc),
      expanded,
      stale,
      secondGearLine,
      climbFocus: readClimbFocus(),
      bidOpened: snapshotIsOpen(snap.bidContext),
      partTypes: snap.partTypes,
    });

    host.dataset.tone = model.tone;
    host.dataset.expanded = model.expanded ? "1" : "0";
    host.dataset.signal = model.waitingSignal || "";
    host.dataset.depthStage = model.depthActive || "";
    host.title = model.detail;

    host.replaceChildren();

    const row = doc.createElement("div");
    row.className = "pc-dock__row";

    const brand = doc.createElement("button");
    brand.type = "button";
    brand.className = "pc-dock__brand";
    brand.setAttribute("aria-expanded", model.expanded ? "true" : "false");
    brand.title = tr("Show or hide Platform Command dock detail");
    const mark = doc.createElement("span");
    mark.className = "pc-dock__mark";
    mark.textContent = "PC";
    mark.setAttribute("aria-hidden", "true");
    const brandText = doc.createElement("span");
    brandText.textContent = model.brand;
    brand.append(mark, brandText);
    brand.addEventListener("click", () => {
      expanded = !expanded;
      writeExpand(storage, expanded);
      paint();
    });

    const status = doc.createElement("div");
    status.className = "pc-dock__status";
    status.textContent = model.statusLine;

    const depthChip =
      model.depthActive && model.depthActive !== "quiet"
        ? doc.createElement("span")
        : null;
    if (depthChip) {
      const hue = fffDepthStageColor(model.depthActive);
      depthChip.dataset.pcDockDepth = "1";
      depthChip.dataset.depthStage = model.depthActive;
      depthChip.textContent =
        model.depthActive === "feed"
          ? `1 ${tr("Feed")}`
          : model.depthActive === "detail"
            ? `3 ${tr("Detail")}`
            : `2 ${tr("Formations")}`;
      depthChip.style.cssText =
        "flex:0 0 auto;font-size:var(--lux-fs-xs, 0.8rem);font-weight:800;letter-spacing:0.04em;" +
        "padding:2px 7px;border-radius:999px;border:1px solid transparent;" +
        (hue
          ? `color:${hue.fg};border-color:${hue.border};background:${hue.bg}`
          : "color:#9aa8bc");
    }

    const actions = doc.createElement("div");
    actions.className = "pc-dock__actions";
    if (model.showReload) {
      const reloadBtn = doc.createElement("button");
      reloadBtn.type = "button";
      // R6 calm: a stale-build notice is not the screen's next step — it links,
      // it does not fill.
      reloadBtn.className = "luxon-pathway-btn luxon-pathway-btn--quiet";
      reloadBtn.dataset.pathwayTone = "quiet";
      reloadBtn.dataset.pcDockReload = "1";
      reloadBtn.textContent = tr("Reload to latest →");
      reloadBtn.addEventListener("click", () => {
        const sha = String(stampFn()?.sha || "latest");
        reloadPastStaleCache({ sha });
      });
      actions.appendChild(reloadBtn);
    } else if (model.showOpenCta) {
      // Primary (blue Press) — visible; amber Next stays on spine chrome.
      actions.appendChild(
        pathwayButton(model.ctaLabel, { id: model.pathwayId }, {
          document: doc,
          primary: true,
        }),
      );
    } else {
      const openBadge = doc.createElement("span");
      openBadge.textContent = tr("Open");
      openBadge.style.cssText =
        "font-size:var(--lux-fs-xs, 0.8rem);font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#8fd49a;border:1px solid rgba(94,192,109,0.55);border-radius:4px;padding:2px 6px;";
      actions.appendChild(openBadge);
    }

    row.append(brand, status, ...(depthChip ? [depthChip] : []), actions);
    host.appendChild(row);

    const detail = doc.createElement("div");
    detail.className = "pc-dock__detail";
    detail.textContent = model.detail;
    host.appendChild(detail);
  };

  const unsubs = [
    bidContextStore,
    nextPlanStore,
    dfmaGate,
    dfmaStore,
    objectiveStore,
    reuseRatio,
    processWaitingStore,
    needsProcessStore,
    hasOpenableStore,
    partTypesStore,
  ]
    .filter((s) => s && typeof s.subscribe === "function")
    .map((s) => s.subscribe(() => paint()));

  try {
    unsubs.push(bus.subscribe?.(DAY_ONE_STEP_VISITED, () => paint()));
    unsubs.push(bus.subscribe?.(DAY_ONE_PLATFORM_VISITED, () => paint()));
    unsubs.push(bus.subscribe?.(DAY_ONE_LOOP_VISITED, () => paint()));
    unsubs.push(bus.subscribe?.(DAY_ONE_ONM_VISITED, () => paint()));
    unsubs.push(bus.subscribe?.("request:open_panel", () => paint()));
    // Field audit: writes (Approve / Confirm / Validate) never repainted the
    // dock the operator was looking at — the click looked inert.
    unsubs.push(bus.subscribe?.("decision:row_added", () => paint()));
  } catch {
    /* optional */
  }
  unsubs.push(subscribeClimbFocus(() => paint()));

  let mo = null;
  let bodyMo = null;
  try {
    const panel = doc.getElementById(`${DOCK_PANEL_ID}_panel`);
    if (panel && typeof MutationObserver === "function") {
      mo = new MutationObserver(() => paint());
      mo.observe(panel, { attributes: true, attributeFilter: ["class"] });
    }
  } catch {
    mo = null;
  }
  try {
    if (doc.body && typeof MutationObserver === "function") {
      bodyMo = new MutationObserver(() => paint());
      bodyMo.observe(doc.body, { attributes: true, attributeFilter: ["class"] });
    }
  } catch {
    bodyMo = null;
  }

  paint();

  // Self-heal: if CDN still serves an older bundle, surface Reload on the dock.
  try {
    Promise.resolve(fetchVer())
      .then((latest) => {
        if (isStaleBuild(stampFn(), latest)) {
          stale = true;
          paint();
        }
      })
      .catch(() => {});
  } catch {
    /* best-effort */
  }

  const dispose = () => {
    try {
      mo?.disconnect?.();
    } catch {
      /* idempotent */
    }
    try {
      bodyMo?.disconnect?.();
    } catch {
      /* idempotent */
    }
    for (const u of unsubs) {
      try {
        u?.();
      } catch {
        /* idempotent */
      }
    }
    try {
      const shell = doc.querySelector?.(".luxon-shell-root");
      if (shell) {
        delete shell.dataset.pcDock;
        delete shell.dataset.pcDockExpand;
      }
    } catch {
      /* ignore */
    }
    try {
      host.remove();
    } catch {
      /* ignore */
    }
    if (_singletonDispose === dispose) _singletonDispose = null;
  };
  _singletonDispose = dispose;
  return dispose;
}
