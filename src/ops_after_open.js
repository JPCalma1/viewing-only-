/**
 * Post-open orientation — answers "ano ang next after open project?"
 * Dismissible banner under the canvas chrome; one job: name the live next
 * move. When the bid still needs Process, stay compact (no stage wall).
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import {
  waitingOnViewModel,
  sessionIsLive,
  bidIsOpened,
} from "./runtime_waiting_on.js";
import { suppressWelcomeCard } from "./welcome_card.js";
import { bidHasOpenable as _bidHasOpenable } from "./state/stores.js";
import { doThisPathwayLabel } from "./runtime_plain_labels.js";
import * as eventBus from "./event_bus.js";
import {
  DAY_ONE_LOOP_VISITED,
  DAY_ONE_ONM_VISITED,
  DAY_ONE_PLATFORM_VISITED,
  DAY_ONE_STEP_VISITED,
} from "./day_one_parts_evidence.js";
import {
  dfmaGate as _dfmaGate,
  dfmaState as _dfmaState,
  runtimeObjective as _runtimeObjective,
  nextActionPlan as _nextActionPlan,
  bidContext as _bidContext,
  reuseRatio as _reuseRatio,
  processWaiting as _processWaiting,
  bidNeedsProcess as _bidNeedsProcess,
} from "./state/stores.js";

/** Plain stage map — same four tabs, operator English (not jargon). */
export const STAGE_PURPOSE_LINES = Object.freeze([
  Object.freeze({
    id: "bring_in",
    line: "Bring in — Files / Versions. Pull starts a dry; Approve writes live; Open at any depth.",
  }),
  Object.freeze({
    id: "understand",
    line: "Understand — Pattern is Loop Monitor. STEP library is types, not a reuse dashboard.",
  }),
  Object.freeze({
    id: "decide",
    line: "Decide — Decision Space: Accept / Reject what holds this bid, with one reason. Vendor Links is in Menu after types exist. OE card also says Decide · N prepared.",
  }),
  Object.freeze({
    id: "issue",
    line: "Issue · Platform Command — Shared problem board. Then POs / deliverables.",
  }),
]);

const DISMISS_PREFIX = "luxon.opsAfterOpen.dismissed:";

/**
 * @param {object|null|undefined} bidContext
 * @returns {string}
 */
export function dismissKeyForBid(bidContext) {
  const p = String(bidContext?.project || "").trim();
  const b = String(bidContext?.bid || "").trim();
  const prefix = String(bidContext?.keyPrefix || bidContext?.prefix || "").trim();
  return `${DISMISS_PREFIX}${prefix || `${p}/${b}` || "none"}`;
}

/**
 * Pure: build banner model from live stores (unit-testable).
 * @param {object} [input]
 */
export function opsAfterOpenModel(input = {}) {
  const bidContext = input.bidContext || null;
  const plan = input.nextPlan || null;
  const gate = input.gate ?? null;
  const reuseRatio = input.reuseRatio ?? null;
  const objective = input.objective || null;
  const dfma = input.dfma || null;
  const processWaiting = Boolean(input.processWaiting);
  const needsProcess = Boolean(input.needsProcess);
  const hasOpenable = Boolean(input.hasOpenable);
  const opened = bidIsOpened(bidContext);

  const snap = {
    gate,
    reuseRatio,
    objective,
    nextTop: plan && plan.top ? plan.top : null,
    bidContext,
    sosLadder: dfma && typeof dfma === "object" ? dfma.sosLadder : null,
    processWaiting,
    needsProcess,
    hasOpenable,
    streams: input.streams,
  };
  const live = sessionIsLive(snap);
  // Banner only after a real Bring-in signal — never on dropdown selection alone.
  const bringInLive =
    opened || needsProcess || processWaiting || hasOpenable;
  if (!live || !bringInLive) {
    return {
      visible: false,
      title: "",
      nextLine: "",
      rideLine: "",
      pathwayId: "versions",
      stages: STAGE_PURPOSE_LINES,
      processNote: "",
      compact: false,
      primaryLabel: "",
    };
  }

  const waiting = waitingOnViewModel({ ...snap, hasSession: true });
  const pathwayId = waiting.pathway?.id || "versions";
  const project = String(bidContext?.project || "").trim();
  const bid = String(bidContext?.bid || "").trim();
  const bidLabel =
    project && bid ? `${project} / ${bid}` : project || bid || tr("this bid");

  const compact =
    waiting.signal === "needs_process" ||
    waiting.signal === "process" ||
    waiting.signal === "open_published";

  // Tip Slip: Process/Open keep a Bring-in face; mid-climb never reprints
  // spine shortLine (amber Suggested next owns that tip).
  const tipSlipClimb =
    waiting.signal === "step_library" ||
    waiting.signal === "parts_empty" ||
    waiting.signal === "sos" ||
    waiting.signal === "climb_focus" ||
    waiting.signal === "platform_command" ||
    waiting.signal === "fff_wip" ||
    waiting.signal === "pattern_climb" ||
    waiting.signal === "onm_climb" ||
    waiting.signal === "create_draft" ||
    waiting.signal === "ready_for_approve";

  let nextLine = waiting.shortLine || "";
  if (!nextLine && waiting.label) nextLine = `Next: ${waiting.label}`;
  if (!nextLine) nextLine = tr("Next: follow the yellow waiting chip (Suggested next).");
  if (tipSlipClimb && !compact) {
    nextLine = tr(
      "Follow yellow Suggested next — Bring-in is the map, not a second tip.",
    );
  }

  let processNote = "";
  if (waiting.signal === "process") {
    processNote = tr(
      "Process is still running — Review / Approve on Platform Command writes live. STEP library fills after Open when this snapshot has STEP.",
    );
  } else if (waiting.signal === "needs_process") {
    processNote = tr(
      "Upload landed as receipts only — panels stay empty until you Request reprocess in Versions.",
    );
  } else if (waiting.signal === "open_published") {
    processNote = tr(
      "Process finished — open this snapshot in Versions. STEP library stays empty until Open.",
    );
  }

  let title;
  if (waiting.signal === "open_published") {
    title = tr("Process finished — open this snapshot") + ` — ${bidLabel}`;
  } else if (compact && waiting.signal === "needs_process") {
    title = tr("Request reprocess before anything else") + ` — ${bidLabel}`;
  } else if (compact && waiting.signal === "process") {
    title = tr("Process before anything else") + ` — ${bidLabel}`;
  } else if (opened) {
    title = tr("You opened") + ` ${bidLabel}`;
  } else {
    title = tr("Process finished — open this snapshot") + ` — ${bidLabel}`;
  }

  return {
    visible: true,
    title,
    nextLine,
    rideLine: compact
      ? waiting.signal === "open_published"
        ? tr("You need to Open this snapshot — it won’t open on its own. Silence is not consent.")
        : waiting.signal === "needs_process"
          ? tr("You need to Request reprocess — it won’t run on its own. Silence is not consent.")
          : tr("Process is already running — wait. Silence is not consent.")
      : tr(
          "The app opens the next panel; you Approve. Silence is not consent.",
        ),
    pathwayId,
    stages: STAGE_PURPOSE_LINES,
    processNote,
    // Tip Slip: drop waiting.detail mid-climb — it twins spine chip title.
    detail: compact || tipSlipClimb ? "" : waiting.detail || "",
    compact,
    tipSlip: tipSlipClimb,
    signal: waiting.signal || "",
    primaryLabel:
      waiting.signal === "needs_process"
        ? tr("Do this: Open Versions → Request reprocess")
        : waiting.signal === "process"
          ? tr("Do this: Open Versions →")
          : waiting.signal === "open_published"
            ? tr("Open this snapshot →")
            : waiting.signal === "create_draft"
              ? tr("Do this: Create draft in Withdraw →")
              : waiting.signal === "ready_for_approve"
                ? tr("Do this: Create draft in Withdraw → Approve")
                : waiting.signal === "fff_wip"
                  ? tr("Do this: Clear FFF WIP on Platform Command →")
                  : waiting.signal === "platform_command"
                    ? tr("Do this: Clear FFF WIP on Platform Command →")
                    : waiting.signal === "step_library"
                      ? tr("Do this: Open STEP library →")
                      : waiting.signal === "parts_empty"
                        ? pathwayId === "versions"
                          ? tr("Reprocess this bid →")
                          : tr("Do this: Open STEP library →")
                        : waiting.signal === "mint_pending"
                          ? tr("Do this: Check again — minting in background →")
                          : waiting.signal === "pattern_climb"
                            ? tr("Do this: Finish Pattern in Loop Monitor →")
                            : waiting.signal === "onm_climb"
                              ? tr("Do this: Open ONM →")
                              : "",
  };
}

/**
 * Mount (or refresh) the orientation banner. Idempotent.
 * @param {object} [opts]
 * @returns {() => void}
 */
export function mountOpsAfterOpen(opts = {}) {
  const doc = opts.document || document;
  const storage = opts.storage || (typeof sessionStorage !== "undefined" ? sessionStorage : null);
  const read = (s) => (s && typeof s.get === "function" ? s.get() : null);
  const bidStore = opts.bidContextStore || _bidContext;
  const nextPlanStore = opts.nextPlanStore || _nextActionPlan;
  const dfmaGate = opts.dfmaGate || _dfmaGate;
  const dfmaStore = opts.dfmaStore || _dfmaState;
  const objectiveStore = opts.objectiveStore || _runtimeObjective;
  const reuseRatio = opts.reuseRatio || _reuseRatio;
  const processWaitingStore = opts.processWaitingStore || _processWaiting;
  const needsProcessStore = opts.needsProcessStore || _bidNeedsProcess;
  const hasOpenableStore = opts.hasOpenableStore || _bidHasOpenable;

  let host = doc.getElementById("ops_after_open_banner");
  if (!host) {
    host = doc.createElement("div");
    host.id = "ops_after_open_banner";
    host.setAttribute("role", "region");
    host.setAttribute("aria-label", tr("What to do after opening a bid"));
  }

  // The spine mounts after this banner (async imports): a float parked before
  // Bring-in exists moves in once that column is built — it never waits over
  // the stage column for a store write to repaint it (390×844).
  let paneWatch = null;

  /** Prefer in-flow Bring-in column; fall back to left dock (never center float). */
  function placeHost() {
    const bringInPane =
      opts.bringInPane ||
      doc.querySelector?.(
        '.luxon-shell-root[data-spine="1"] .spine-pane[data-stage="bring_in"]',
      );
    const cardCss = [
      "box-sizing:border-box",
      "padding:12px 14px",
      "border:1px solid #3a6ea5",
      "border-left:4px solid #4a90e2",
      "border-radius:10px",
      "background:rgba(15,22,34,0.94)",
      "color:#e8eaed",
      "font:13px/1.45 ui-sans-serif,system-ui,sans-serif",
      "box-shadow:0 8px 24px rgba(0,0,0,0.35)",
    ];
    const wasDisplay = host.style.display || "none";
    if (bringInPane) {
      paneWatch?.disconnect();
      host.style.cssText = [
        ...cardCss,
        `display:${wasDisplay}`,
        "position:relative",
        "left:auto",
        "right:auto",
        "top:auto",
        "z-index:auto",
        "width:auto",
        "max-width:none",
        "margin:0 0 10px",
        "flex:0 0 auto",
      ].join(";");
      if (host.parentElement !== bringInPane) {
        const chip = bringInPane.querySelector?.("[data-spine-rcd-chip-host]");
        if (chip) chip.after(host);
        else bringInPane.insertBefore(host, bringInPane.firstChild);
      }
      return;
    }
    host.style.cssText = [
      ...cardCss,
      `display:${wasDisplay}`,
      "position:absolute",
      "left:var(--luxon-shell-gutter, 12px)",
      "right:auto",
      "top:calc(var(--luxon-float-top, calc(var(--luxon-shell-header-h, 48px) + var(--luxon-shell-timeline-h, 0px) + var(--luxon-spine-chrome-h, 38px) + var(--luxon-shell-disclaimer-offset, 0px))) + 8px)",
      "z-index:35",
      "width:min(36rem, calc(100vw - var(--luxon-shell-rail-w, 380px) - 48px))",
      "max-width:min(560px, calc(100vw - 56px))",
      "margin:0",
    ].join(";");
    if (!host.parentElement) {
      const canvasParent =
        opts.host ||
        doc.getElementById("xeokit_canvas")?.parentElement ||
        doc.body;
      canvasParent.appendChild(host);
    }
    (paneWatch ||= new MutationObserver(placeHost)).observe(
      doc.querySelector?.(".luxon-shell-root") || doc.body,
      { childList: true, subtree: true },
    );
  }
  placeHost();

  const paint = () => {
    placeHost();
    const bidContext = read(bidStore);
    const model = opsAfterOpenModel({
      bidContext,
      nextPlan: read(nextPlanStore),
      gate: read(dfmaGate),
      dfma: read(dfmaStore),
      objective: read(objectiveStore),
      reuseRatio: read(reuseRatio),
      processWaiting: Boolean(read(processWaitingStore)),
      needsProcess: Boolean(read(needsProcessStore)),
      hasOpenable: Boolean(read(hasOpenableStore)),
    });

    if (!model.visible) {
      host.style.display = "none";
      host.replaceChildren();
      return;
    }
    // One front door: Welcome must not stack (or remount) over Bring-in next-path.
    suppressWelcomeCard(storage);

    const key = dismissKeyForBid(bidContext);
    try {
      if (storage && storage.getItem(key) === "1") {
        host.style.display = "none";
        host.replaceChildren();
        return;
      }
    } catch {
      /* storage blocked — still show */
    }

    host.replaceChildren();
    host.style.display = "block";
    host.dataset.opsCompact = model.compact ? "1" : "0";

    const head = doc.createElement("div");
    head.style.cssText =
      "display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin:0 0 8px";
    const title = doc.createElement("strong");
    title.textContent = model.title;
    title.style.cssText = "font-size:var(--lux-fs-sm, 0.875rem)";
    head.appendChild(title);

    const dismiss = doc.createElement("button");
    dismiss.type = "button";
    dismiss.textContent = tr("Got it");
    dismiss.title = tr("Hide this tip for this bid (this tab)");
    dismiss.style.cssText =
      "flex:0 0 auto;border:1px solid #3a6ea5;background:#1b1e25;color:#9ecbff;border-radius:6px;padding:2px 10px;font:12px/1.3 inherit;cursor:pointer";
    dismiss.addEventListener("click", () => {
      try {
        storage?.setItem?.(key, "1");
      } catch {
        /* ignore */
      }
      host.style.display = "none";
    });
    head.appendChild(dismiss);
    host.appendChild(head);

    const next = doc.createElement("div");
    next.style.cssText = "font-weight:700;color:#9ecbff;margin:0 0 6px";
    next.textContent = model.nextLine;
    host.appendChild(next);

    if (model.rideLine) {
      const ride = doc.createElement("div");
      ride.dataset.opsRide = "1";
      ride.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#b9c1cc;margin:0 0 8px";
      ride.textContent = model.rideLine;
      host.appendChild(ride);
    }

    if (model.detail) {
      const det = doc.createElement("div");
      det.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da;margin:0 0 8px";
      det.textContent = model.detail;
      host.appendChild(det);
    }

    if (model.processNote) {
      const note = doc.createElement("div");
      note.style.cssText =
        "font-size:var(--lux-fs-xs, 0.8rem);color:#f6c177;margin:0 0 8px;padding:6px 8px;border-radius:6px;background:rgba(246,193,119,0.12)";
      note.textContent = model.processNote;
      host.appendChild(note);
    }

    if (!model.compact) {
      const map = doc.createElement("details");
      map.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#aeb8c4;margin:0 0 10px";
      const sum = doc.createElement("summary");
      sum.textContent = tr("The four tabs (left → right):");
      sum.style.cursor = "pointer";
      map.appendChild(sum);
      for (const s of model.stages) {
        const row = doc.createElement("div");
        row.textContent = tr(s.line);
        map.appendChild(row);
      }
      host.appendChild(map);
    }

    const actions = doc.createElement("div");
    actions.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center";
    const openSnapshot = model.signal === "open_published";
    const climbAmber =
      openSnapshot ||
      model.signal === "needs_process" ||
      model.signal === "step_library" ||
      model.signal === "parts_empty" ||
      model.signal === "sos" ||
      model.signal === "climb_focus" ||
      model.signal === "platform_command" ||
      model.signal === "fff_wip" ||
      model.signal === "pattern_climb" ||
      model.signal === "onm_climb" ||
      model.signal === "create_draft" ||
      model.signal === "ready_for_approve";
    actions.appendChild(
      pathwayButton(
        model.primaryLabel || doThisPathwayLabel(model.pathwayId),
        { id: model.pathwayId },
        {
          document: doc,
          // Spine Suggested next owns amber — this banner mirrors quietly when
          // the climb signal is the same live next (Strategy A: one Next face).
          next: false,
          primary: !climbAmber,
          quiet: climbAmber,
        },
      ),
    );
    if (!model.compact) {
      // Two taught sentences, two different brains (sealed — do not merge):
      // "what's next" = zero-token SOS walk; "what's the opportunity" = OE look.
      const askChat = (label, prompt) => {
        const btn = doc.createElement("button");
        btn.type = "button";
        btn.textContent = tr(label);
        btn.style.cssText =
          "border:1px solid #3a6ea5;background:transparent;color:#9ecbff;border-radius:6px;padding:4px 10px;font:12px/1.3 inherit;cursor:pointer;font-weight:700";
        btn.addEventListener("click", () => {
          try {
            eventBus.publish("request:open_panel", {
              id: "chat",
              source: "ops_after_open",
              prompt,
            });
          } catch {
            /* best-effort */
          }
        });
        actions.appendChild(btn);
      };
      askChat("Ask Chat: What's next?", "what's next");
      askChat("Ask Chat: What's the opportunity?", "what's the opportunity");
    }
    host.appendChild(actions);
  };

  paint();
  const unsubs = [];
  for (const store of [
    bidStore,
    nextPlanStore,
    dfmaGate,
    dfmaStore,
    objectiveStore,
    reuseRatio,
    processWaitingStore,
    needsProcessStore,
    hasOpenableStore,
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
  } catch {
    /* optional */
  }

  return () => {
    paneWatch?.disconnect();
    for (const u of unsubs) {
      try {
        u?.();
      } catch {
        /* ignore */
      }
    }
  };
}
