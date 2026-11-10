/**
 * STEP library empty / purpose / deposit guidance — extracted so
 * components_panel stays under budget. Progressive disclosure: short face
 * always on; full deposit doctrine behind <details> so operators don't drown.
 *
 * Deposit strip is state-aware: cold → Process → Open published bid → stay
 * here for geometry browse / climb. Never invents Open of unpublished uploads.
 */

import { paintPartsBankProvenance } from "./parts_bank_provenance.js";
import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import {
  PARTS_BANK_DEPOSIT_ONE_LINER,
  PARTS_BANK_DEPOSIT_BRIDGE,
  FFF_ID_MEP_FACE,
  FFF_OFFSITE_SCOPE_FACE,
  FFF_OFFSITE_SCOPE_BRIDGE,
  FFF_NAME_VS_MODALITY_FACE,
} from "./sos_doctrine.js";
import { bidIsOpened } from "./runtime_waiting_on.js";
import { isPreSplitOwnerGltf, readOwnerGltfFiles } from "./primary_gltf_open.js";
import {
  isOwnerGltfMintPending,
  mintPendingLine,
  mintPendingRefreshLabel,
} from "./owner_step_mint_pending.js";
import { refreshOpenSnapshotForMint } from "./owner_step_check_again.js";
import {
  OCC_DROPLET_LINE,
  isOwnerStepOccBlockedFromManifest,
} from "./owner_step_occ_honesty.js";
import { getOpenManifest } from "./open_manifest_bridge.js";
import { nextAction, openStatusLine, readSnapshotEvidence } from "./snapshot_evidence.js";
import * as eventBus from "./event_bus.js";
import {
  bidContext as _bidContext,
  bidHasOpenable as _bidHasOpenable,
  bidNeedsProcess as _bidNeedsProcess,
  processWaiting as _processWaiting,
  partsBankPartTypes as _partsBankPartTypes,
} from "./state/stores.js";
import { appendFffArtefactOntology } from "./fff_artefact_ontology.js";
import { feedOwnsYellow, yellowFromStage } from "./stage_yellow.js";
import { stepLibraryTitle } from "./stage_depth_labels.js";
import { readFffWipStreams } from "./platform_fff_wip.js";

/** Compact header — table stays the hero; deposit card owns the how-to. */
export const STEP_LIBRARY_PURPOSE = Object.freeze(
  "Offsite parts (FFF) after Process, for this building's interior and services. Not a vendor price list, not the structure, not the factory list.",
);

/** STEP files are not the design-intent table. An empty list is honest. */
export const STEP_NOT_RCD_FACE =
  "A STEP file is not the design-intent table (RCD). An empty list here is honest.";

export {
  PARTS_BANK_DEPOSIT_ONE_LINER,
  PARTS_BANK_DEPOSIT_BRIDGE,
  FFF_ID_MEP_FACE,
  FFF_NAME_VS_MODALITY_FACE,
};

const STYLE_ID = "luxon-parts-bank-deposit-styles";

const ORDER_COLD =
  "No STEP library file needed first. Bring in intentional ID + MEP kit → Request reprocess → Approve → Open. This bid fills after Open. Adding files can continue.";
const ORDER_NEEDS_PROCESS =
  "Receipts only · Request reprocess in Versions → a dry run opens a ticket; Approve writes live. STEP library fills after Open when this snapshot has STEP — not a dump tray.";
const ORDER_PROCESS_WAIT =
  "Process is publishing · stay on Versions until Open appears. STEP library stays empty until you Open.";
const ORDER_NEEDS_OPEN =
  "Process finished · Open this published bid (human) → STEP library fills when this snapshot has STEP. Silence is not consent.";
const ORDER_OPENED_GEOMETRY =
  "Published bid is Open · Formations — STEP geometry bank above — View on canvas. BOQ / LEED table fills when Hotel BOQ mints.";
const ORDER_OPENED_GEOMETRY_EMPTY_TYPES =
  "The bid is open. The canvas preview is not part types. Next: stay on this list until part types show a count.";
const ORDER_OPENED_PRE_SPLIT =
  "The bid is open. This snapshot predates the part-split fix and cannot split into part types. Next: Re-Process this bid in Versions. Uploaded files stay as they are.";
const ORDER_OPENED_OCC_BLOCKED = OCC_DROPLET_LINE;
const ORDER_OPENED_EMPTY =
  "Published bid is Open · no parts minted yet — Bring in ID + MEP kit → Request reprocess. Not a dump tray.";

/**
 * Pure deposit-strip face from session state (doctrine-safe).
 * @param {object} [input]
 * @param {number|null} [input.partTypes] live parts_bank.part_types; 0 = empty
 * @returns {{
 *   phase: string,
 *   orderLine: string,
 *   primary: { label: string, id: string, next?: boolean, primary?: boolean },
 *   secondary: Array<{ label: string, id: string }>,
 *   showClimb: boolean,
 * }}
 */
export function partsBankDepositViewModel(input = {}) {
  const opened = bidIsOpened(input.bidContext);
  const hasOpenable = Boolean(input.hasOpenable);
  const needsProcess = Boolean(input.needsProcess);
  const processWaiting = Boolean(input.processWaiting);
  const ownerFiles = Math.max(0, Number(input.ownerFileCount) || 0);

  if (processWaiting) {
    return {
      phase: "process_waiting",
      orderLine: ORDER_PROCESS_WAIT,
      primary: {
        label: "Open Versions →",
        id: "versions",
        next: true,
      },
      secondary: [{ label: "Bring in bid package →", id: "bid_upload" }],
      showClimb: false,
    };
  }
  const typesEmpty =
    input.partTypes == null ||
    input.partTypes === "" ||
    Number(input.partTypes) === 0;
  // After Open, leftover receipts must not drown an in-flight leaf mint.
  // Types that already exist mean mint finished — do not keep the wait face
  // on a stale mint_pending stamp.
  if (opened && Boolean(input.mintPending) && typesEmpty) {
    return {
      phase: "opened_mint_pending",
      orderLine: mintPendingLine(),
      primary: {
        label: mintPendingRefreshLabel(),
        id: "components",
        next: true,
        refresh: true,
      },
      secondary: [],
      showClimb: false,
    };
  }
  // After Open, leftover _bid_manifest.jsonl receipts must not re-lock Process.
  if (needsProcess && !opened) {
    return {
      phase: "needs_process",
      orderLine: ORDER_NEEDS_PROCESS,
      primary: {
        label: "Request reprocess →",
        id: "versions",
        next: true,
      },
      secondary: [{ label: "Bring in bid package →", id: "bid_upload" }],
      showClimb: false,
    };
  }
  if (hasOpenable && !opened) {
    return {
      phase: "needs_open",
      orderLine: ORDER_NEEDS_OPEN,
      primary: {
        label: "Open this published bid →",
        id: "versions",
        next: true,
      },
      secondary: [{ label: "Bring in bid package →", id: "bid_upload" }],
      showClimb: false,
    };
  }
  if (opened && ownerFiles >= 1 && Boolean(input.preSplit)) {
    return {
      phase: "opened_pre_split",
      orderLine: ORDER_OPENED_PRE_SPLIT,
      primary: {
        label: "Reprocess this bid in Versions →",
        id: "versions",
        next: true,
      },
      secondary: [{ label: "Bring in ID + MEP kit →", id: "bid_upload" }],
      showClimb: false,
    };
  }
  // .stp landed; types cannot mint — name OCC / droplet, not "empty bank".
  if (opened && ownerFiles >= 1 && Boolean(input.occBlocked) && typesEmpty) {
    return {
      phase: "opened_occ_blocked",
      orderLine: ORDER_OPENED_OCC_BLOCKED,
      primary: {
        label: "Reprocess this bid in Versions →",
        id: "versions",
        next: true,
      },
      secondary: [],
      showClimb: false,
    };
  }
  if (
    opened &&
    input.evidence &&
    !input.evidence.geometryReady &&
    (input.evidence.kind === "model_extraction_unavailable" || input.evidence.kind === "mixed_partial")
  ) {
    const retry = Boolean(input.evidence.retryCanHelp);
    return {
      phase: "opened_extraction_unavailable",
      orderLine: openStatusLine(input.evidence),
      primary: {
        label: retry ? "Request reprocess in Versions →" : "Inspect this snapshot in Versions →",
        id: "versions",
        primary: true,
      },
      // FE-014: only point at Docs when it lists something.
      secondary: input.evidence.kind === "mixed_partial" && input.evidence.documentControlRows > 0
        ? [{ label: "Review drawings list →", id: "docs" }]
        : [],
      showClimb: false,
    };
  }
  if (opened && ownerFiles >= 1) {
    // Geometry on canvas ≠ types bank. One yellow from Feed · Formations · Detail.
    const y = yellowFromStage({
      bidOpened: true,
      partTypes: input.partTypes,
      currentPanelId: "components",
      streams: input.streams,
      patternGreen: input.patternGreen,
      rootPanelId: input.rootPanelId,
    });
    if (feedOwnsYellow({
      bidOpened: true,
      partTypes: input.partTypes,
      streams: input.streams,
    })) {
      return {
        phase: "opened_geometry_empty_types",
        orderLine: ORDER_OPENED_GEOMETRY_EMPTY_TYPES,
        primary: {
          label: y.label,
          id: y.panelId,
          next: true,
        },
        secondary: [{ label: "Request reprocess in Versions →", id: "versions" }],
        showClimb: false,
      };
    }
    return {
      phase: "opened_geometry",
      orderLine: ORDER_OPENED_GEOMETRY,
      primary: {
        label: y.label,
        id: y.panelId,
        next: true,
      },
      secondary: y.feedOwed
        ? [{ label: "Request reprocess in Versions →", id: "versions" }]
        : y.panelId === "loop_monitor"
          ? [{ label: "Open Platform Command →", id: "manufacturing" }]
          : [{ label: "Open Loop Monitor →", id: "loop_monitor" }],
      showClimb: true,
    };
  }
  if (opened && input.evidence && input.evidence.kind === "document_only") {
    const action = nextAction(input.evidence);
    return {
      phase: "opened_documents",
      orderLine: action.detail,
      primary: {
        label: action.button,
        id: action.panelId,
        primary: true,
      },
      secondary: [{ label: "Add a model (optional) →", id: "bid_upload" }],
      showClimb: false,
    };
  }
  if (opened) {
    return {
      phase: "opened_empty",
      orderLine: ORDER_OPENED_EMPTY,
      primary: {
        label: "Bring in ID + MEP kit →",
        id: "bid_upload",
        primary: true,
      },
      secondary: [{ label: "Request reprocess in Versions →", id: "versions" }],
      showClimb: false,
    };
  }
  return {
    phase: "cold",
    orderLine: ORDER_COLD,
    primary: {
      label: "Request reprocess / Open →",
      id: "versions",
      primary: true,
    },
    secondary: [{ label: "Bring in bid package →", id: "bid_upload" }],
    showClimb: true,
  };
}

function ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `.components-deposit-howto{margin:0 0 8px;padding:8px 10px;border:1px solid var(--lux-border,#3a3f48);border-radius:8px;background:rgba(0,0,0,.16)}.components-deposit-howto__title{font-weight:700;font-size:var(--lux-fs-xs,0.8rem);color:#e8eaed;margin:0 0 4px}.components-deposit-howto__order{font-size:var(--lux-fs-xs,0.8rem);color:#c8d0da;margin:0 0 8px;line-height:1.4}.components-deposit-howto__order strong{color:#e8eaed;font-weight:600}.components-deposit-howto__actions,.components-deposit-howto__later{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 4px}.components-deposit-howto__later{margin-bottom:6px}.components-deposit-howto details{margin:2px 0 0;font-size:var(--lux-fs-xs,0.8rem);color:#a8b0ba}.components-deposit-howto summary{cursor:pointer;color:#9ab4d8;user-select:none;list-style:none}.components-deposit-howto summary::-webkit-details-marker{display:none}.components-deposit-howto summary::before{content:"▸ ";color:#7a8aa0}.components-deposit-howto details[open] summary::before{content:"▾ "}.components-deposit-howto__detail{margin:6px 0 0;padding:6px 8px;border-left:2px solid #3a4a60;line-height:1.45;color:#a8b0ba}.components-deposit-howto__detail p{margin:0 0 6px}.components-deposit-howto__detail p:last-child{margin:0}`;
  doc.head.appendChild(style);
}

/**
 * Compact always-visible deposit strip — ordered path + primary pathways;
 * full doctrine behind disclosure so chrome stays clean.
 * @param {HTMLElement} host  Panel root (append after subtitle).
 * @param {{
 *   document?: Document,
 *   bidContext?: { get?: () => unknown, subscribe?: (fn: () => void) => () => void },
 *   hasOpenable?: { get?: () => unknown, subscribe?: (fn: () => void) => () => void },
 *   needsProcess?: { get?: () => unknown, subscribe?: (fn: () => void) => () => void },
 *   processWaiting?: { get?: () => unknown, subscribe?: (fn: () => void) => () => void },
 *   partTypesStore?: { get?: () => unknown, subscribe?: (fn: () => void) => () => void },
 *   getOwnerFileCount?: () => number,
 *   getPartTypes?: () => number|null,
 * }} [opts]
 * @returns {() => void} dispose
 */
export function mountPartsBankDepositHowTo(host, opts = {}) {
  if (!host) return () => {};
  const doc = opts.document || host.ownerDocument || document;
  ensureStyles(doc);

  const bidStore = opts.bidContext || _bidContext;
  const openableStore = opts.hasOpenable || _bidHasOpenable;
  const needsStore = opts.needsProcess || _bidNeedsProcess;
  const waitingStore = opts.processWaiting || _processWaiting;
  const partTypesStore = opts.partTypesStore || _partsBankPartTypes;
  const read = (s) => (s && typeof s.get === "function" ? s.get() : null);
  const ownerCount = () => {
    if (typeof opts.getOwnerFileCount === "function") {
      return Math.max(0, Number(opts.getOwnerFileCount()) || 0);
    }
    try {
      return readOwnerGltfFiles(getOpenManifest()).length;
    } catch {
      return 0;
    }
  };
  const partTypesOf = () => {
    if (typeof opts.getPartTypes === "function") {
      const raw = opts.getPartTypes();
      if (raw == null || raw === "") return null;
      const n = Number(raw);
      return Number.isFinite(n) ? n : null;
    }
    const raw = read(partTypesStore);
    if (raw == null || raw === "") return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  };

  const paint = () => {
    const existing = host.querySelector("[data-parts-bank-deposit]");
    const detailsOpen = Boolean(
      existing?.querySelector?.("details[data-parts-bank-deposit-details]")?.open,
    );
    if (existing) existing.remove();

    let preSplit = false;
    let mintPending = false;
    let occBlocked = false;
    let evidence = null;
    try {
      const man = getOpenManifest();
      preSplit = isPreSplitOwnerGltf(man);
      mintPending = isOwnerGltfMintPending(man);
      occBlocked = isOwnerStepOccBlockedFromManifest(man);
      evidence = man ? readSnapshotEvidence(man) : null;
    } catch {
      preSplit = false;
      mintPending = false;
      occBlocked = false;
    }
    const model = partsBankDepositViewModel({
      bidContext: read(bidStore),
      hasOpenable: Boolean(read(openableStore)),
      needsProcess: Boolean(read(needsStore)),
      processWaiting: Boolean(read(waitingStore)),
      ownerFileCount: ownerCount(),
      partTypes: partTypesOf(),
      preSplit,
      mintPending,
      occBlocked,
      evidence,
      streams: readFffWipStreams()?.streams ?? null,
    });

    const h4 = host.querySelector(".components-header h4") || host.querySelector("h4");
    if (h4) {
      h4.textContent = tr(
        stepLibraryTitle({
          bidOpened: bidIsOpened(read(bidStore)),
          partTypes: partTypesOf(),
        }),
      );
    }

    const box = doc.createElement("div");
    box.className = "components-deposit-howto";
    box.dataset.partsBankDeposit = "1";
    box.dataset.depositPhase = model.phase;

    const title = doc.createElement("div");
    title.className = "components-deposit-howto__title";
    title.textContent = tr("Deposit parts bank");

    const order = doc.createElement("div");
    order.className = "components-deposit-howto__order";
    order.textContent = tr(model.orderLine);
    const oc = doc.createElement("div");
    oc.className = "components-deposit-howto__order";
    oc.dataset.fffOffsiteScope = "1";
    oc.textContent = tr(FFF_OFFSITE_SCOPE_FACE);
    oc.title = tr(FFF_OFFSITE_SCOPE_BRIDGE);
    const envelope = doc.createElement("div");
    envelope.className = "components-deposit-howto__order";
    envelope.dataset.fffIdMep = "1";
    envelope.textContent = tr(FFF_ID_MEP_FACE);

    const primary = doc.createElement("div");
    primary.className = "components-deposit-howto__actions";
    primary.appendChild(
      pathwayButton(tr(model.primary.label), { id: model.primary.id }, {
        document: doc,
        primary: Boolean(model.primary.primary) && !model.primary.next,
        next: Boolean(model.primary.next),
        onClick: model.primary.refresh
          ? () => {
              void refreshOpenSnapshotForMint().then(() => {
                paint();
                if (typeof opts.onMintCheckAgain === "function") {
                  opts.onMintCheckAgain();
                }
              });
            }
          : undefined,
      }),
    );
    for (const s of model.secondary) {
      primary.appendChild(
        pathwayButton(tr(s.label), { id: s.id }, { document: doc }),
      );
    }

    const later = doc.createElement("div");
    later.className = "components-deposit-howto__later";
    if (model.showClimb) {
      later.appendChild(
        pathwayButton(tr("After deposit · Pattern →"), { id: "loop_monitor" }, {
          document: doc,
          quiet: true,
        }),
      );
      later.appendChild(
        pathwayButton(tr("After types · Vendor Links →"), { id: "vendor_links" }, {
          document: doc,
          quiet: true,
        }),
      );
    }

    const details = doc.createElement("details");
    details.dataset.partsBankDepositDetails = "1";
    if (detailsOpen) details.open = true;
    const summary = doc.createElement("summary");
    summary.textContent = tr("Full deposit path & don'ts");
    const detailBody = doc.createElement("div");
    detailBody.className = "components-deposit-howto__detail";
    const p1 = doc.createElement("p");
    p1.textContent = tr(PARTS_BANK_DEPOSIT_ONE_LINER);
    const p2 = doc.createElement("p");
    p2.textContent = tr(PARTS_BANK_DEPOSIT_BRIDGE);
    const pNames = doc.createElement("p");
    pNames.dataset.nameVsModality = "1";
    pNames.textContent = tr(FFF_NAME_VS_MODALITY_FACE);
    detailBody.appendChild(p1);
    detailBody.appendChild(p2);
    detailBody.appendChild(pNames);
    // Which kind of file clears which FFF stage — document ontology, lean.
    appendFffArtefactOntology(detailBody, { document: doc, tr });
    details.appendChild(summary);
    details.appendChild(detailBody);

    box.appendChild(title);
    box.appendChild(order);
    box.appendChild(oc);
    box.appendChild(envelope);
    box.appendChild(primary);
    if (model.showClimb) box.appendChild(later);
    box.appendChild(details);

    const after =
      host.querySelector(".components-subtitle") ||
      host.querySelector("h4") ||
      null;
    if (after && after.parentElement === host) after.after(box);
    else host.appendChild(box);
  };

  paint();
  const unsubs = [];
  for (const store of [bidStore, openableStore, needsStore, waitingStore, partTypesStore]) {
    if (store && typeof store.subscribe === "function") {
      unsubs.push(store.subscribe(() => paint()));
    }
  }
  try {
    unsubs.push(eventBus.subscribe("bid:context_changed", () => paint()));
  } catch {
    /* optional */
  }

  return () => {
    for (const u of unsubs) {
      try {
        u?.();
      } catch {
        /* ignore */
      }
    }
    try {
      host.querySelector("[data-parts-bank-deposit]")?.remove();
    } catch {
      /* ignore */
    }
  };
}

/**
 * @param {HTMLElement} host
 * @param {"no_bid"|"no_url"|"not_ready"|"error"} kind
 * @param {{
 *   document?: Document,
 *   errorLine?: string,
 *   hasOpenable?: boolean,
 *   opened?: boolean,
 * }} [opts]
 */
export function renderStepLibraryGuidance(host, kind, opts = {}) {
  if (!host) return;
  const doc = opts.document || host.ownerDocument || document;
  host.replaceChildren();

  const box = doc.createElement("div");
  box.className = "components-empty step-lib-guidance";
  box.dataset.stepLibGuidance = kind;
  box.style.cssText =
    "padding:12px;border:1px solid var(--lux-border,#3a3f48);border-radius:8px;background:rgba(0,0,0,0.2)";

  const title = doc.createElement("div");
  title.style.cssText = "font-weight:700;margin:0 0 6px";
  const body = doc.createElement("div");
  body.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#c8d0da;margin:0 0 10px;line-height:1.45";

  const hasOpenable = Boolean(opts.hasOpenable);
  const opened = Boolean(opts.opened);
  const needsOpen = hasOpenable && !opened && (kind === "no_bid" || kind === "no_url");
  let openEv = null;
  try {
    const man = getOpenManifest();
    openEv = man ? readSnapshotEvidence(man) : null;
  } catch {
    openEv = null;
  }
  const documentOnly = openEv?.kind === "document_only";
  const extractionMissing = openEv?.kind === "model_extraction_unavailable" || (openEv?.kind === "mixed_partial" && !openEv.geometryReady);

  if (needsOpen) {
    box.dataset.stepLibGuidance = "needs_open";
    title.textContent = tr("Process finished — open this published bid");
    body.textContent = tr(
      "Human Open loads this published bid. " +
        "Silence is not consent. STEP library fills after Open when this snapshot has STEP — " +
        "not from Deposit alone.",
    );
  } else if (kind === "no_bid" || kind === "no_url") {
    title.textContent = tr("No published bid open yet — nothing to deposit into");
    body.textContent = tr(
      "Next: bring in the interior and services kit, then Request reprocess, Approve, and Open. This list is not a vendor price list and not the building structure.",
    );
  } else if (kind === "not_ready" && documentOnly) {
    title.textContent = tr("This snapshot does not include a 3D model");
    body.textContent = tr(
      "Document evidence is on this snapshot. STEP library stays empty because no model was supplied. Adding a model is optional.",
    );
  } else if (kind === "not_ready" && extractionMissing) {
    title.textContent = tr("Geometry was not extracted");
    body.textContent = openStatusLine(openEv);
  } else if (kind === "not_ready") {
    title.textContent = tr("No parts on this snapshot yet — deposit not finished");
    body.textContent = tr(
      "Uploaded .stp/.step parts list above after Process (view one by one). " +
        "Axonometric BOQ table needs Hotel BOQ Format.xlsx in the kit. " +
        "Bring in intentional ID + MEP (+ Hotel BOQ for BOQ rows) → Request reprocess → Approve → " +
        "Open the new snapshot. MEP-only leaves BOQ empty by design. Empty is honest — not a dump tray.",
    );
  } else {
    title.textContent = tr("Could not load STEP library");
    body.textContent =
      opts.errorLine ||
      tr("Check connection, then open Versions and confirm the snapshot finished Process.");
  }

  box.appendChild(title);
  box.appendChild(body);

  const actions = doc.createElement("div");
  actions.style.cssText = "display:flex;flex-wrap:wrap;gap:8px";
  if (needsOpen) {
    actions.appendChild(
      pathwayButton(tr("Open this published bid →"), { id: "versions" }, {
        document: doc,
        next: true,
      }),
    );
    actions.appendChild(
      pathwayButton(tr("Bring in bid package →"), { id: "bid_upload" }, {
        document: doc,
      }),
    );
  } else if (kind === "not_ready" && documentOnly && !(openEv.documentControlRows > 0)) {
    // FE-014: no drawings listed — Docs would be empty and point on. Offer the move that adds them.
    actions.appendChild(
      pathwayButton(tr("Pull or add drawings →"), { id: "bid_upload" }, {
        document: doc,
        primary: true,
      }),
    );
  } else if (kind === "not_ready" && documentOnly) {
    actions.appendChild(
      pathwayButton(tr("Review drawings list →"), { id: "docs" }, {
        document: doc,
        primary: true,
      }),
    );
    actions.appendChild(
      pathwayButton(tr("Add a model (optional) →"), { id: "bid_upload" }, {
        document: doc,
      }),
    );
  } else if (kind === "not_ready" && extractionMissing) {
    const retryLabel = openEv.retryCanHelp
      ? tr("Request reprocess in Versions →")
      : tr("Inspect this snapshot in Versions →");
    actions.appendChild(
      pathwayButton(retryLabel, { id: "versions" }, { document: doc, primary: true }),
    );
  } else if (kind === "not_ready" && opened) {
    actions.appendChild(
      pathwayButton(tr("Bring in ID + MEP kit →"), { id: "bid_upload" }, {
        document: doc,
        primary: true,
      }),
    );
    actions.appendChild(
      pathwayButton(tr("Request reprocess in Versions →"), { id: "versions" }, {
        document: doc,
      }),
    );
  } else {
    actions.appendChild(
      pathwayButton(tr("Open Versions →"), { id: "versions" }, {
        document: doc,
        primary: true,
      }),
    );
    actions.appendChild(
      pathwayButton(
        kind === "not_ready" ? tr("Bring in ID + MEP kit →") : tr("Open Live Bid Package →"),
        { id: "bid_upload" },
        { document: doc },
      ),
    );
  }
  if (kind === "not_ready" || kind === "error") {
    actions.appendChild(
      pathwayButton(tr("Ask Chat: What's next?"), { id: "chat" }, {
        document: doc,
        quiet: true,
      }),
    );
  }
  box.appendChild(actions);
  host.appendChild(box);
  const consumed = Array.isArray(opts.consumed) ? opts.consumed[0] : null;
  const manifest = typeof opts.getManifest === "function" ? opts.getManifest() : opts.manifest;
  const viewer = manifest?.viewer && typeof manifest.viewer === "object" ? manifest.viewer : manifest;
  const banked = opts.bankedAssembly
    || (consumed && (consumed.validation_conditions || consumed.consume_check) ? consumed : null)
    || viewer?.banked_assembly
    || viewer?.bankedAssembly
    || null;
  if (banked) {
    const stamp = doc.createElement("div");
    paintPartsBankProvenance(stamp, banked, doc);
    host.appendChild(stamp);
  }
}
