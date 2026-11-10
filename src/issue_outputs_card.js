/**
 * Issue outputs card — U3-b convergence for phase 4 of the operator flow:
 * "STEP out — fabrication order, POs by quantity & vendor, deliverables".
 *
 * Those outputs ship from three different surfaces (STEP queue in the EA
 * History lane, fabrication order inside Components, POs in Procurement), so
 * the Issue stage used to show only the deliverables tray and the rest had to
 * be *known about*. This card pins one row of deep-links to the top of the
 * Issue pane; each link rides `request:open_panel` so the spine-aware opener
 * lands on the right stage/panel (and Components reveals the fabrication
 * order via the `view: "schedule"` payload).
 *
 * Plain DOM + own scoped style — kept out of spine_shell.js (frozen god-file).
 */

import { hasDayOnePartsEvidence } from "./day_one_parts_evidence.js";
import * as eventBus from "./event_bus.js";
import { tr } from "./i18n.js";
import { mountOutputReadinessStrip } from "./output_readiness_strip.js";
import { bidIsOpened } from "./runtime_waiting_on.js";
import {
  bidContext as _bidContext,
  dfmaState as _dfmaState,
  partsBankPartTypes as _partsBankPartTypes,
  reuseRatio as _reuseRatio,
} from "./state/stores.js";
import { STEP_HANDOFF_ONE_LINER } from "./step_handoff.js";

const STYLE_ID = "luxon-issue-outputs-styles";
const CSS = `
  .issue-outputs-card {
    background: rgba(18, 20, 26, 0.96);
    border: 1px solid #2c2f36;
    border-radius: var(--lux-r-card, 6px);
    padding: 10px 12px;
    margin: 0 0 8px;
    font-size: var(--lux-fs-md, 1rem);
    color: #c9d1d9;
  }
  .issue-outputs-title {
    font-weight: 600;
    color: #f0f4f8;
    font-size: var(--lux-fs-lg, 1.125rem);
    margin: 0 0 2px;
  }
  .issue-outputs-sub {
    color: #9aa0a6;
    font-size: var(--lux-fs-sm, 0.875rem);
    margin: 0 0 8px;
  }
  .issue-outputs-links {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .issue-outputs-link {
    flex: 1 1 140px;
    text-align: left;
    background: #1b1e25;
    color: #d2d6dc;
    border: 1px solid #2c2f36;
    border-radius: 6px;
    padding: 6px 10px;
    font-size: var(--lux-fs-sm, 0.875rem);
    cursor: pointer;
  }
  .issue-outputs-link:hover { border-color: #3a4250; }
  .issue-outputs-link strong {
    display: block;
    color: #e8eaed;
    font-size: var(--lux-fs-md, 1rem);
    margin-bottom: 1px;
  }
  .issue-outputs-link--ai {
    border-color: var(--lux-check-border, #5a4524);
  }
  .issue-outputs-link--ai strong { color: var(--lux-check-fg, #f6c177); }
  .issue-outputs-disclosure {
    background: rgba(18, 20, 26, 0.96);
    border: 1px solid #2c2f36;
    border-radius: var(--lux-r-card, 6px);
    padding: 8px 12px;
    margin: 0 0 8px;
    color: #9aa0a6;
    font-size: var(--lux-fs-sm, 0.875rem);
  }
  .issue-outputs-disclosure > summary {
    cursor: pointer;
    font-weight: 600;
    color: #c9d1d9;
    font-size: var(--lux-fs-md, 1rem);
  }
  .issue-outputs-disclosure > .issue-outputs-card {
    border: none;
    background: transparent;
    padding: 8px 0 0;
    margin: 0;
  }
`;

/** Collapsed disclosure when Issue downloads are not yet the one move. */
export const ISSUE_OUTPUTS_DISCLOSURE_SUMMARY =
  "Show downloads & outputs (not actionable yet)";

/** Downloads + converged Issue outputs, in the order operators look for them. */
export const ISSUE_OUTPUT_LINKS = Object.freeze([
  {
    id: "outputs",
    label: "File downloads",
    desc: "STEP · CSV · envelope-DXF — Download to inspect. Authored DWG stay people's work.",
    payload: { id: "outputs" },
  },
  {
    id: "withdraw",
    label: "Deliverables",
    desc: "Approve → Withdraw fab signed URLs",
    payload: { id: "withdraw" },
  },
  {
    id: "step_decisions",
    label: "STEP review",
    desc: "Sign off exported STEP rows",
    payload: { id: "step_decisions" },
  },
  {
    id: "components_schedule",
    label: "Fabrication order",
    desc: "Batched production order",
    payload: { id: "components", view: "schedule" },
  },
  {
    id: "procurement",
    label: "Purchase orders",
    desc: "POs by quantity & vendor",
    payload: { id: "procurement" },
  },
]);

function ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const styleEl = doc.createElement("style");
  styleEl.id = STYLE_ID;
  styleEl.textContent = CSS;
  doc.head.appendChild(styleEl);
}

const _read = (s) => (s && typeof s.get === "function" ? s.get() : null);

/**
 * Issue downloads / Deliverables are the one move only after Open + parts
 * (or when downloads already exist). Same evidence the readiness strip uses —
 * no new store.
 * @param {{
 *   bidContext?: object|null,
 *   reuseRatio?: number|null,
 *   partTypes?: number|null,
 *   sosLadder?: object|null,
 *   hasDownloads?: boolean,
 * }} [input]
 * @returns {boolean}
 */
export function issueOutputsActionable(input = {}) {
  if (Boolean(input.hasDownloads)) return true;
  if (!bidIsOpened(input.bidContext)) return false;
  return hasDayOnePartsEvidence({
    bidContext: input.bidContext,
    reuseRatio: input.reuseRatio,
    partTypes: input.partTypes,
    sosLadder: input.sosLadder,
  });
}

/** Wave-1 Issue fallback card ("Open deliverables") — not the re-hosted panel. */
function isWave1DeliverablesFallback(el) {
  return Boolean(
    el &&
      el.classList &&
      el.classList.contains("spine-pane-empty") &&
      el.querySelector?.('[data-spine-open="withdraw"]'),
  );
}

/**
 * @param {Document} doc
 * @param {{ onQualityCheck?: () => unknown }} opts
 * @returns {HTMLElement}
 */
function buildIssueOutputsCard(doc, opts) {
  const card = doc.createElement("section");
  card.className = "issue-outputs-card";
  card.dataset.issueOutputs = "";

  const title = doc.createElement("h4");
  title.className = "issue-outputs-title";
  title.textContent = tr("Downloads & outputs");
  card.appendChild(title);

  const sub = doc.createElement("p");
  sub.className = "issue-outputs-sub";
  sub.textContent = tr(STEP_HANDOFF_ONE_LINER);
  card.appendChild(sub);

  const links = doc.createElement("div");
  links.className = "issue-outputs-links";
  for (const link of ISSUE_OUTPUT_LINKS) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "issue-outputs-link";
    btn.dataset.issueOutput = link.id;
    const strong = doc.createElement("strong");
    strong.textContent = tr(link.label);
    btn.appendChild(strong);
    btn.appendChild(doc.createTextNode(tr(link.desc)));
    btn.addEventListener("click", () => {
      try {
        eventBus.publish("request:open_panel", { ...link.payload, source: "issue_outputs" });
      } catch {
        /* deep-link is best-effort */
      }
    });
    links.appendChild(btn);
  }
  if (typeof opts.onQualityCheck === "function") {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "issue-outputs-link issue-outputs-link--ai";
    btn.dataset.issueOutput = "quality_check";
    const strong = doc.createElement("strong");
    strong.textContent = tr("AI quality check");
    btn.appendChild(strong);
    btn.appendChild(
      doc.createTextNode(tr("One click — the copilot audits gate, assumptions, drawings & POs")),
    );
    btn.addEventListener("click", () => {
      try {
        opts.onQualityCheck();
      } catch {
        /* the copilot may be unavailable; the click must never throw */
      }
    });
    links.appendChild(btn);
  }
  card.appendChild(links);
  return card;
}

/**
 * Mount the card into `host`. Returns a dispose that empties the host.
 * When `opts.onQualityCheck` is provided, a fourth button runs the one-click
 * AI readiness audit (the shell wires it to the `qualityCheck` command).
 * Guidance (output readiness strip) stays visible; the downloads grid and
 * Wave-1 Deliverables fallback tuck behind `<details>` until Open + parts
 * (or downloads exist).
 * @param {HTMLElement} host
 * @param {{
 *   document?: Document,
 *   onQualityCheck?: () => unknown,
 *   bidContext?: object|null,
 *   reuseRatio?: number|null,
 *   partTypes?: number|null,
 *   sosLadder?: object|null,
 *   hasDownloads?: boolean,
 * }} [opts]
 */
export function mountIssueOutputsCard(host, opts = {}) {
  if (!host) return () => {};
  const doc = opts.document || host.ownerDocument || document;
  ensureStyles(doc);

  // Always-active seal: declare ready / single blocker above the deep-links.
  const disposeReadiness = mountOutputReadinessStrip(host, { document: doc });

  const bidContextStore = opts.bidContextStore || _bidContext;
  const reuseRatioStore = opts.reuseRatioStore || _reuseRatio;
  const dfmaStore = opts.dfmaStore || _dfmaState;
  const partTypesStore = opts.partTypesStore || _partsBankPartTypes;

  /** @type {HTMLElement|null} */
  let adoptedDeliverables = null;

  function readInput() {
    const dfma = "sosLadder" in opts ? null : _read(dfmaStore);
    return {
      bidContext: "bidContext" in opts ? opts.bidContext : _read(bidContextStore),
      reuseRatio: "reuseRatio" in opts ? opts.reuseRatio : _read(reuseRatioStore),
      partTypes: "partTypes" in opts ? opts.partTypes : _read(partTypesStore),
      sosLadder:
        "sosLadder" in opts
          ? opts.sosLadder
          : dfma && typeof dfma === "object"
            ? dfma.sosLadder
            : null,
      hasDownloads: Boolean(opts.hasDownloads),
    };
  }

  function parkAdopted() {
    if (!adoptedDeliverables) return;
    try {
      if (host.parentNode) host.after(adoptedDeliverables);
    } catch {
      /* sibling may already be gone */
    }
  }

  function findDeliverablesFallback() {
    if (adoptedDeliverables && adoptedDeliverables.isConnected) return adoptedDeliverables;
    let el = host.nextElementSibling;
    while (el) {
      if (isWave1DeliverablesFallback(el)) return el;
      el = el.nextElementSibling;
    }
    return null;
  }

  function clearOutputs() {
    const wasOpen = Boolean(
      host.querySelector("details[data-issue-outputs-disclosure]")?.open,
    );
    parkAdopted();
    for (const child of [...host.children]) {
      if (child.dataset.outputReadinessHost !== undefined) continue;
      child.remove();
    }
    return wasOpen;
  }

  function paint() {
    const wasOpen = clearOutputs();
    const card = buildIssueOutputsCard(doc, opts);
    if (issueOutputsActionable(readInput())) {
      adoptedDeliverables = null;
      host.appendChild(card);
      return;
    }
    const details = doc.createElement("details");
    details.className = "issue-outputs-disclosure";
    details.dataset.issueOutputs = "";
    details.dataset.issueOutputsDisclosure = "";
    if (wasOpen) details.open = true;
    const summary = doc.createElement("summary");
    summary.textContent = tr(ISSUE_OUTPUTS_DISCLOSURE_SUMMARY);
    details.appendChild(summary);
    details.appendChild(card);
    const fallback = findDeliverablesFallback();
    if (fallback) {
      details.appendChild(fallback);
      adoptedDeliverables = fallback;
    }
    host.appendChild(details);
  }

  const unsubs = [];
  for (const s of [bidContextStore, reuseRatioStore, dfmaStore, partTypesStore]) {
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
      parkAdopted();
    } catch {
      /* idempotent */
    }
    try {
      disposeReadiness();
    } catch {
      /* idempotent */
    }
    try {
      host.innerHTML = "";
    } catch {
      /* idempotent */
    }
  };
}
