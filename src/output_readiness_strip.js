/**
 * Output readiness strip — declares "ready to issue" or the single blocker.
 *
 * Mounted at the top of Issue (via issue_outputs_card) and Decide (via
 * decision_register_card) so the finish line is always visible without growing
 * frozen spine_shell / main.js.
 */
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";
import { waitingOnViewModel } from "./runtime_waiting_on.js";
import { doThisPathwayLabel } from "./runtime_plain_labels.js";
import {
  dfmaGate as _dfmaGate,
  dfmaState as _dfmaState,
  runtimeObjective as _runtimeObjective,
  nextActionPlan as _nextActionPlan,
  bidContext as _bidContext,
  processWaiting as _processWaiting,
  bidNeedsProcess as _bidNeedsProcess,
  bidHasOpenable as _bidHasOpenable,
  partsBankPartTypes as _partsBankPartTypes,
} from "./state/stores.js";

const STYLE_ID = "luxon-output-readiness-styles";
const CSS = `
  .output-readiness-strip {
    background: rgba(18, 20, 26, 0.96);
    border: 1px solid #2c2f36;
    border-radius: var(--lux-r-card, 6px);
    padding: 8px 12px;
    margin: 0 0 8px;
    font-size: var(--lux-fs-md, 1rem);
    color: #c9d1d9;
  }
  .output-readiness-strip[data-ready="1"] {
    border-color: var(--lux-go-border, #2f6b3a);
  }
  .output-readiness-strip[data-ready="0"] {
    border-color: var(--lux-check-border, #5a4524);
  }
  .output-readiness-title {
    font-weight: 600;
    color: #f0f4f8;
    font-size: var(--lux-fs-lg, 1.125rem);
    margin: 0 0 2px;
  }
  .output-readiness-detail {
    color: #9aa0a6;
    font-size: var(--lux-fs-sm, 0.875rem);
    margin: 0 0 6px;
  }
  .output-readiness-actions { margin-top: 4px; }
`;

/**
 * Pure readiness projection.
 * @param {{
 *   gate?: string|null,
 *   objective?: object|null,
 *   nextTop?: object|null,
 *   bidContext?: object|null,
 *   reuseRatio?: number|null,
 *   sosLadder?: object|null,
 * }} [input]
 * @returns {{ ready: boolean, title: string, detail: string, pathway: object|null, waiting: object, quiet?: boolean }}
 */
export function outputReadinessViewModel({
  gate = null,
  objective = null,
  nextTop = null,
  bidContext = null,
  reuseRatio = null,
  sosLadder = null,
  processWaiting = false,
  needsProcess = false,
  hasOpenable = false,
  partTypes = null,
} = {}) {
  const waiting = waitingOnViewModel({
    gate,
    nextTop,
    objective,
    bidContext,
    reuseRatio,
    sosLadder,
    processWaiting,
    needsProcess,
    hasOpenable,
    partTypes,
  });
  if (waiting.state === "quiet") {
    return {
      ready: false,
      quiet: true,
      title: "",
      detail: "",
      pathway: null,
      waiting,
    };
  }
  const g = String(gate || "").trim().toLowerCase();
  const gateOk = g === "pass" || g === "go";
  // Any ranked planner tone (act/warn) or SOS arbitration blocks "Ready".
  const sev = String(nextTop?.severity || "").toLowerCase();
  const nextBlocking = Boolean(nextTop && (sev === "act" || sev === "warn" || sev === "error"));
  const ready = waiting.state === "idle" && gateOk && !nextBlocking;
  if (ready) {
    return {
      ready: true,
      title: tr("Ready to issue"),
      detail: tr("Suggested next: gate is green — open Deliverables when you are ready."),
      pathway: { id: "withdraw" },
      waiting,
    };
  }
  return {
    ready: false,
    title: `${tr("Waiting on")}: ${waiting.label}`,
    detail: waiting.detail || tr("Suggested next: clear this blocker, then return to Issue."),
    pathway: waiting.pathway,
    waiting,
  };
}

function ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const styleEl = doc.createElement("style");
  styleEl.id = STYLE_ID;
  styleEl.textContent = CSS;
  doc.head.appendChild(styleEl);
}

/**
 * Pure DOM render of a readiness snapshot.
 * @param {ReturnType<typeof outputReadinessViewModel>} vm
 * @param {Document} [doc]
 * @returns {HTMLElement}
 */
export function renderOutputReadinessStrip(vm, doc = document) {
  if (vm?.quiet) {
    const empty = doc.createElement("div");
    empty.dataset.outputReadiness = "";
    empty.dataset.quiet = "1";
    empty.hidden = true;
    return empty;
  }
  const root = doc.createElement("section");
  root.className = "output-readiness-strip";
  root.dataset.outputReadiness = "";
  root.dataset.ready = vm.ready ? "1" : "0";
  root.setAttribute("role", "status");

  const title = doc.createElement("h4");
  title.className = "output-readiness-title";
  title.textContent = vm.title;
  root.appendChild(title);

  if (vm.detail) {
    const detail = doc.createElement("p");
    detail.className = "output-readiness-detail";
    detail.textContent = vm.detail;
    root.appendChild(detail);
  }

  // Autocomplete: always offer a Do-this when a pathway exists (ready → Deliverables).
  if (vm.pathway && vm.pathway.id) {
    const actions = doc.createElement("div");
    actions.className = "output-readiness-actions";
    actions.appendChild(
      pathwayButton(doThisPathwayLabel(vm.pathway.id), vm.pathway, {
        primary: true,
      }),
    );
    root.appendChild(actions);
  }
  return root;
}

/**
 * Live-mount the strip into `host` (prepends). Subscribes to shared stores.
 * @param {HTMLElement} host
 * @param {object} [opts]
 * @param {Document} [opts.document]
 * @param {{get:Function,subscribe:Function}} [opts.gateStore]
 * @param {{get:Function,subscribe:Function}} [opts.objectiveStore]
 * @param {{get:Function,subscribe:Function}} [opts.nextPlanStore]
 * @param {{get:Function,subscribe:Function}} [opts.bidContextStore]
 * @returns {() => void} dispose
 */
export function mountOutputReadinessStrip(host, opts = {}) {
  if (!host) return () => {};
  const doc = opts.document || host.ownerDocument || document;
  ensureStyles(doc);

  const gateStore = opts.gateStore || _dfmaGate;
  const dfmaStore = opts.dfmaStore || _dfmaState;
  const objectiveStore = opts.objectiveStore || _runtimeObjective;
  const nextPlanStore = opts.nextPlanStore || _nextActionPlan;
  const bidContextStore = opts.bidContextStore || _bidContext;
  const processWaitingStore = opts.processWaitingStore || _processWaiting;
  const needsProcessStore = opts.needsProcessStore || _bidNeedsProcess;
  const hasOpenableStore = opts.hasOpenableStore || _bidHasOpenable;
  const partTypesStore = opts.partTypesStore || _partsBankPartTypes;

  const slot = doc.createElement("div");
  slot.dataset.outputReadinessHost = "";
  if (host.firstChild) host.insertBefore(slot, host.firstChild);
  else host.appendChild(slot);

  const read = (s) => (s && typeof s.get === "function" ? s.get() : null);

  const paint = () => {
    const plan = read(nextPlanStore);
    const dfma = read(dfmaStore);
    const vm = outputReadinessViewModel({
      gate: read(gateStore),
      objective: read(objectiveStore),
      nextTop: plan && plan.top ? plan.top : null,
      bidContext: read(bidContextStore),
      sosLadder: dfma && typeof dfma === "object" ? dfma.sosLadder : null,
      processWaiting: Boolean(read(processWaitingStore)),
      needsProcess: Boolean(read(needsProcessStore)),
      hasOpenable: Boolean(read(hasOpenableStore)),
      partTypes: read(partTypesStore),
    });
    slot.replaceChildren(renderOutputReadinessStrip(vm, doc));
  };

  const unsubs = [];
  for (const s of [
    gateStore,
    dfmaStore,
    objectiveStore,
    nextPlanStore,
    bidContextStore,
    processWaitingStore,
    needsProcessStore,
    hasOpenableStore,
    partTypesStore,
  ]) {
    if (s && typeof s.subscribe === "function") {
      unsubs.push(s.subscribe(() => paint()));
    }
  }
  paint();

  return () => {
    for (const u of unsubs) {
      try {
        u();
      } catch {
        /* idempotent */
      }
    }
    try {
      slot.remove();
    } catch {
      /* idempotent */
    }
  };
}
