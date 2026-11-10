/**
 * Three-pane layout, Sprint 7 — Right pane AI Transformation Queue (THREE_PANE_LAYOUT.md §17).
 *
 * Lazy-loaded by `panes_right.js`. Surfaces structured AI transformation cards above Chat:
 *   - RCD¹ baseline proposals (`rcd_proposals`)
 *   - Unminted STEP leaves (`step_leaf_minting`)
 *   - `document_control` review items (`document_control_review`)
 *   - Decision Space `Interpret` drafts (`decision_interpret`)
 *   - Component Families ready to promote or draft an RFQ (`component_family_ready`)
 *   - A blocked MAI journey step (`mai_blocker_focus`)
 *
 * Each card offers a look-only Preview button (`panes:transform_preview`) and an owning-screen
 * pathway door (`pathwayButton`). Never polls on a timer (`P9`), clears immediately on bid switch
 * (`P3`), never invents counts, and never renders an approve/mutate button in the right pane (`§5 rule 4`).
 */
import { diagnoseBoqLines, paintBoqJoinDiagnostics, resolveLiveBoqJoinInputs } from "./boq_join_diagnostics.js";
import { componentFamiliesStore, fetchComponentFamiliesForPrefix } from "./component_families_read.js";
import { TOPICS } from "./event_topics.js";
import { tr } from "./i18n.js";
import {
  fetchMaiStepsForPrefix,
  maiStepsStore,
  nextSequentialMaiStep,
  panelForMaiStep,
} from "./mai_step_read.js";
import { paintPanesGlmPinBanner, pinToGlmCopilot } from "./panes_glm_context.js";
import { panesLeftScope } from "./panes_left_control.js";
import { resolveTransformSpatialStamp, resolveTransformTargetIds } from "./panes_target_ids.js";
import { pathwayButton } from "./pathway_button.js";
import { normalizeBidPrefix, openedPrefixFromContext } from "./rcd_bid_match.js";
import { evidenceAppliesToBid, readSnapshotEvidence } from "./snapshot_evidence.js";
import { bidContext, dfmaState, rcdDescriptor } from "./state/stores.js";
import { S } from "./viewer_main_state.js";

export const PANES_RIGHT_TRANSFORMS_ATTR = "data-panes-right-transforms";

function _num(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** An explicit count, including 0, wins. Otherwise the length of a non-empty list. Never a guessed 0 card. */
function _countOrList(explicitValues, lists) {
  for (const value of explicitValues) {
    if (value == null || value === "") continue;
    const n = Number(value);
    if (Number.isFinite(n) && n >= 0) return Math.floor(n);
  }
  for (const list of lists) {
    if (Array.isArray(list) && list.length > 0) return list.length;
  }
  return 0;
}

function _finiteCount(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}

function _pickCount(bag, keys) {
  if (!bag || typeof bag !== "object") return null;
  for (const key of keys) {
    const n = _finiteCount(bag[key]);
    if (n !== null) return n;
  }
  if (bag.counts && typeof bag.counts === "object") {
    for (const key of keys) {
      const n = _finiteCount(bag.counts[key]);
      if (n !== null) return n;
    }
  }
  return null;
}

/** A count bag that names another project, bid, or prefix is the bid left behind (P3). */
function claimsAnotherBid(bag, ctx) {
  if (!bag || typeof bag !== "object" || !ctx) return false;
  const project = String(bag.project || "").trim();
  const bid = String(bag.bid || "").trim();
  const ctxProject = String(ctx.project || "").trim();
  const ctxBid = String(ctx.bid || "").trim();
  if (project && ctxProject && project !== ctxProject) return true;
  if (bid && ctxBid && bid !== ctxBid) return true;
  const claimed = normalizeBidPrefix(bag.keyPrefix || bag.key_prefix || bag.prefix || bag.spacesKeyPrefix || "");
  const opened = openedPrefixFromContext(ctx);
  return Boolean(claimed && opened && claimed !== opened);
}

function cardTargets(kind, state, fallback = null) {
  const targetIds = resolveTransformTargetIds(kind, state, fallback);
  return { targetIds, objectIds: targetIds, ...resolveTransformSpatialStamp(kind, state) };
}

function _fffCountBags(manifest, dfma, rcd) {
  return [
    dfma,
    dfma?.masterlist,
    dfma?.assemblyMasterlist,
    manifest?.validation,
    manifest?.viewer?.masterlist,
    manifest?.viewer?.assemblyMasterlist,
    manifest?.viewer?.assembly_masterlist,
    manifest?.dfma,
    manifest?.viewer?.dfma,
    rcd,
  ].filter((bag) => bag && typeof bag === "object");
}

/** Form rows present and no Formless kit — explicit flag or counted gap. Never a guessed zero. */
function _formlessToleranceCount(manifest, dfma, rcd) {
  let flagged = false;
  let formed = null;
  let formless = null;
  for (const bag of _fffCountBags(manifest, dfma, rcd)) {
    if (bag.hasToleranceGap === true || bag.has_tolerance_gap === true) flagged = true;
    if (formed === null) formed = _pickCount(bag, ["formedCount", "formCount", "form"]);
    if (formless === null) formless = _pickCount(bag, ["formlessCount", "formless"]);
  }
  const countedGap = formed !== null && formed > 0 && formless === 0;
  if (!flagged && !countedGap) return 0;
  if (formed === null || formed <= 0) return 0;
  return formed;
}

/**
 * Derive structured AI transformation cards for the active bid without inventing zeros.
 * @param {{ manifest?: object|null, ctx?: object|null, rcd?: object|null, dfma?: object|null, families?: object|null, mai?: object|null }} [state]
 * @returns {Array<{ kind: string, label: string, detail: string, count: number, modality: string, source: string, panelId: string, doorLabel: string, targetIds: string[] }>}
 */
export function buildRightTransformQueue({
  manifest = S.manifestData,
  ctx = bidContext.get(),
  rcd = rcdDescriptor.get(),
  dfma = dfmaState.get(),
  families = componentFamiliesStore.get(),
  mai = maiStepsStore.get(),
} = {}) {
  if (!ctx || typeof ctx !== "object") return [];
  if (claimsAnotherBid(rcd, ctx)) rcd = null;
  if (claimsAnotherBid(dfma, ctx)) dfma = null;
  const opened = openedPrefixFromContext(ctx);
  const familiesApply =
    families && Array.isArray(families.families) &&
    (!opened || !normalizeBidPrefix(families.prefix) || normalizeBidPrefix(families.prefix) === opened);
  const maiApply =
    mai && Array.isArray(mai.steps) && mai.steps.length > 0 &&
    (!opened || !normalizeBidPrefix(mai.prefix) || normalizeBidPrefix(mai.prefix) === opened);
  const hasManifest = Boolean(manifest && typeof manifest === "object");
  const ev = hasManifest ? readSnapshotEvidence(manifest) : null;
  if (ev && !evidenceAppliesToBid(ev, ctx)) return [];

  const out = [];
  const state = { manifest, dfma, rcd };
  const addCard = (kind, titleText, detail, count, modality, source, doorLabel, extra = {}, fallback = null) => {
    const label = tr(titleText);
    out.push({
      id: kind,
      kind,
      title: label,
      label,
      detail,
      count,
      modality,
      source,
      doorLabel,
      ...extra,
      ...cardTargets(kind, state, fallback),
    });
  };

  // 1. RCD¹ baseline proposals (from rcdDescriptor or manifest viewer.rcd).
  const rcdProposals =
    _num(rcd?.proposalCount) ||
    _num(manifest?.viewer?.rcd?.proposalCount) ||
    _num(manifest?.viewer?.rcd?.proposal_count);
  const rcdPresent = Boolean(rcd?.present || manifest?.viewer?.rcd?.present);
  if (!rcdPresent && rcdProposals > 0) {
    addCard(
      "rcd_proposals",
      "RCD¹ baseline proposals",
      `${rcdProposals} ${tr("ready in rcd_baseline_proposals.csv")}`,
      rcdProposals,
      "Formless",
      "pdf",
      tr("Review in RCD →"),
      { panelId: "rcd" },
      ["rcd_baseline_proposals.csv"],
    );
  }

  // 2. Unminted STEP leaves (from manifest ownerGltf files or releaseGate SOS blocker).
  const ownerFiles = Array.isArray(manifest?.viewer?.ownerGltf?.files) ? manifest.viewer.ownerGltf.files : [];
  const gateBlockers = Array.isArray(dfma?.releaseGate?.blockers) ? dfma.releaseGate.blockers.map(String) : [];
  const sosBlocked = gateBlockers.some((b) => /sos/i.test(b));
  const stepUnmintedCount =
    ev && !ev.geometryReady && ownerFiles.length > 0
      ? ownerFiles.length
      : sosBlocked
        ? ownerFiles.length
        : 0;
  if (stepUnmintedCount > 0) {
    addCard(
      "step_leaf_minting",
      "Unminted STEP leaves",
      `${stepUnmintedCount} ${tr("STEP leaf items awaiting minting")}`,
      stepUnmintedCount,
      "Fix",
      "step",
      tr("Open STEP Library →"),
      { panelId: "components" },
      ["step_leaf_minting"],
    );
  }

  // 3. document_control review items.
  const docControlRows =
    _num(ev?.documentControlRows) || _num(manifest?.validation?.documentControlRowCount);
  if (docControlRows > 0) {
    addCard(
      "document_control_review",
      "Drawings list review",
      `${docControlRows} ${tr("document_control rows extracted")}`,
      docControlRows,
      "Formless",
      "pdf",
      tr("Review drawings list →"),
      { panelId: "docs" },
      ["document_control.csv"],
    );
  }

  // 4. Decision Space Interpret drafts.
  const interpretCount =
    _num(dfma?.decisionCounts?.interpret) ||
    _num(dfma?.counts?.interpret) ||
    _num(manifest?.validation?.interpretDraftCount);
  if (interpretCount > 0) {
    addCard(
      "decision_interpret",
      "Decision Space Interpret drafts",
      `${interpretCount} ${tr("Interpret rows awaiting review")}`,
      interpretCount,
      "Form",
      "boq",
      tr("Open Decision Space →"),
      { panelId: "decision_space" },
      ["decision_space_interpret"],
    );
  }

  // 5. Formless tolerance gap — Forms present, no Formless kit to absorb site slack.
  const formCount = _formlessToleranceCount(manifest, dfma, rcd);
  if (formCount > 0) {
    addCard(
      "tolerance_gap_formless",
      "Formless tolerance kit needed",
      tr("Forms present without a Formless kit — promote Formless to absorb site slack."),
      formCount,
      "Formless",
      "boq",
      tr("Open Form · Formless · Fix →"),
      { panelId: "formed_formless" },
    );
  }

  // 6. Fix fittings missing an RCD² datum / host lock. Preview only — the RCD door is the human gate.
  const fixUnreadyCount = _countOrList(
    [dfma?.fixUnreadyCount, manifest?.validation?.fixUnreadyCount, rcd?.fixUnreadyCount],
    [dfma?.fixUnready, manifest?.viewer?.fixUnready, manifest?.fixUnready],
  );
  if (fixUnreadyCount > 0) {
    addCard(
      "fix_datum_lock",
      "Fix datum lock (RCD²)",
      `${fixUnreadyCount} ${tr("Fix fittings awaiting RCD² datum & host")}`,
      fixUnreadyCount,
      "Fix",
      "step",
      tr("Lock datum in RCD →"),
      { panelId: "rcd" },
    );
  }

  // 7. Cross-library Parts Bank reuse. Preview and the bank door only — no deposit from this pane.
  const reuseCount = _countOrList(
    [dfma?.reuseCount, manifest?.viewer?.partsBank?.candidateCount, manifest?.validation?.reuseCandidateCount],
    [dfma?.bankedAssemblies, manifest?.viewer?.bankedAssemblies, manifest?.bankedAssemblies],
  );
  if (reuseCount > 0) {
    addCard(
      "parts_bank_reuse",
      "Parts Bank reuse candidates",
      `${reuseCount} ${tr("Form assemblies ready for Parts Bank reuse")}`,
      reuseCount,
      "Form",
      "step",
      tr("Open Parts Bank →"),
      { panelId: "parts_bank" },
    );
  }

  // 8. Actual supply still unmatched to a vendor SKU or an unread envelope. Preview and the catalog door only.
  const vendorWantCount = _countOrList(
    [dfma?.vendorWantCount, manifest?.validation?.vendorWantCount, manifest?.viewer?.vendorWants?.count],
    [dfma?.vendorWants, manifest?.viewer?.vendorWants, manifest?.vendorWants],
  );
  if (vendorWantCount > 0) {
    addCard(
      "vendor_catalog_fit",
      "Vendor catalog fit review",
      `${vendorWantCount} ${tr("assemblies awaiting vendor SKU & envelope fit")}`,
      vendorWantCount,
      "Form",
      "boq",
      tr("Open Vendor Catalog →"),
      { panelId: "vendors" },
    );
  }

  // 9. Owner Supplied Material with no interface into Form, Formless, or Fix. The procurement door is the human gate.
  const osmUnboundCount = _countOrList(
    [dfma?.osmUnboundCount, manifest?.validation?.osmUnboundCount],
    [dfma?.osmItems, manifest?.viewer?.osmItems, manifest?.osmItems],
  );
  if (osmUnboundCount > 0) {
    addCard(
      "osm_unbound_interface",
      "OSM interface binding",
      `${osmUnboundCount} ${tr("OSM items awaiting Form · Formless · Fix interface")}`,
      osmUnboundCount,
      "Fix",
      "boq",
      tr("Bind OSM in Procurement →"),
      { panelId: "procurement" },
    );
  }

  // 10. A later revision marked prior acceptances stale. Preview and the Decision Space door only.
  const revisionStaleCount = _countOrList(
    [dfma?.revisionStaleCount, manifest?.validation?.revisionStaleCount, rcd?.revisionStaleCount],
    [dfma?.revisionStale, manifest?.viewer?.revisionStale, manifest?.revisionStale],
  );
  if (revisionStaleCount > 0) {
    addCard(
      "revision_stale_reconcile",
      "Revision-stale decisions",
      `${revisionStaleCount} ${tr("decisions marked stale by latest revision")}`,
      revisionStaleCount,
      "all",
      "pdf",
      tr("Reconcile in Decision Space →"),
      { panelId: "decision_space" },
    );
  }

  // 11. Human-approved rows ready for a Return pack. The deliverables door is the human gate.
  const returnReadyCount = _countOrList(
    [dfma?.returnReadyCount, manifest?.validation?.returnReadyCount, manifest?.viewer?.returnPack?.readyCount],
    [dfma?.deliverables, manifest?.viewer?.deliverables, manifest?.deliverables],
  );
  if (returnReadyCount > 0) {
    addCard(
      "return_pack_ready",
      "Return pack ready to issue",
      `${returnReadyCount} ${tr("approved items ready for Return pack handoff")}`,
      returnReadyCount,
      "all",
      "boq",
      tr("Open Deliverables & Return →"),
      { panelId: "deliverables" },
    );
  }

  // 12. Approved priced quantities that no longer match the newest BOQ table.
  const pricedMovedCount = _countOrList(
    [dfma?.pricedBoqMovedCount, manifest?.validation?.pricedBoqMovedCount, manifest?.viewer?.pricedBoq?.movedCount],
    [dfma?.pricedBoqMoved, manifest?.viewer?.pricedBoq?.moved, manifest?.pricedBoqMoved],
  );
  if (pricedMovedCount > 0) {
    addCard(
      "priced_boq_moved",
      "Priced BOQ quantities moved",
      `${pricedMovedCount} ${tr("priced BOQ lines moved by latest revision")}`,
      pricedMovedCount,
      "all",
      "boq",
      tr("Review priced BOQ →"),
      { panelId: "decision_space" },
    );
  }

  // 13. Schedule rows ready for a person to sign the production handoff.
  const handoffReadyCount = _countOrList(
    [
      dfma?.productionHandoffReadyCount,
      manifest?.validation?.productionHandoffReadyCount,
      manifest?.viewer?.productionHandoff?.readyCount,
    ],
    [dfma?.productionSchedule, manifest?.viewer?.productionHandoff?.rows, manifest?.productionSchedule],
  );
  if (handoffReadyCount > 0) {
    addCard(
      "production_handoff_ready",
      "Production handoff ready",
      `${handoffReadyCount} ${tr("traced schedule rows ready for production handoff")}`,
      handoffReadyCount,
      "Form",
      "boq",
      tr("Sign production handoff →"),
      { panelId: "decision_space" },
    );
  }

  // 14. Reuse recommendations still waiting for a person to validate them.
  const maiReuseCount = _countOrList(
    [dfma?.maiReusePendingCount, manifest?.validation?.maiReusePendingCount, manifest?.viewer?.maiReuse?.pendingCount],
    [dfma?.maiReusePending, manifest?.viewer?.maiReuse?.items, manifest?.maiReusePending],
  );
  if (maiReuseCount > 0) {
    addCard(
      "mai_reuse_pending",
      "Reuse recommendations awaiting review",
      `${maiReuseCount} ${tr("reuse recommendations awaiting validation")}`,
      maiReuseCount,
      "Form",
      "step",
      tr("Validate reuse in Decision Space →"),
      { panelId: "decision_space" },
    );
  }

  // 15. Component Families with a human next move: draft to promote, approved for a Draft RFQ,
  // or flagged for revalidation. Preview and the Decision Space door only — never a promote,
  // never an RFQ, from this pane.
  if (familiesApply) {
    let draftCount = 0;
    let approvedCount = 0;
    let revalidateCount = 0;
    const memberIds = [];
    for (const family of families.families) {
      if (!family || typeof family !== "object") continue;
      const stateVal = String(family.state || "").toLowerCase();
      if (family.requires_revalidation === true) revalidateCount += 1;
      else if (stateVal === "approved") approvedCount += 1;
      else draftCount += 1;
      for (const member of Array.isArray(family.members) ? family.members : []) {
        const id = String(member?.entry_id || member?.part_id || member?.id || "").trim();
        if (id && !memberIds.includes(id)) memberIds.push(id);
      }
    }
    const familyCount = draftCount + approvedCount + revalidateCount;
    if (familyCount > 0) {
      const parts = [];
      if (draftCount) parts.push(`${draftCount} ${tr("draft to promote")}`);
      if (approvedCount) parts.push(`${approvedCount} ${tr("approved for Draft RFQ")}`);
      if (revalidateCount) parts.push(`${revalidateCount} ${tr("to revalidate")}`);
      addCard(
        "component_family_ready",
        "Component families ready",
        parts.join(" · "),
        familyCount,
        "all",
        "boq",
        tr("Open Decision Space →"),
        { panelId: "decision_space" },
        memberIds,
      );
    }
  }

  // 16. The live MAI step reading names the blocker a person clears next — unfiled open rows,
  // undecided FCD groups, or whichever step is unreached with a door. Ask Co-Pilot pins the
  // blocker; the door opens the owning screen. Never a mutation.
  if (maiApply) {
    const openSteps = mai.steps.filter((row) => row && row.state !== "reached");
    const blockerStep = nextSequentialMaiStep(mai.steps);
    if (openSteps.length > 0 && blockerStep) {
      const door = panelForMaiStep(blockerStep, ev);
      if (door) {
        const blocker = mai.steps.find((row) => String(row?.step || "") === blockerStep);
        const say = String(blocker?.say || "").trim();
        addCard(
          "mai_blocker_focus",
          "MAI journey blocker",
          say || `${openSteps.length} ${tr("MAI steps open")}`,
          openSteps.length,
          "all",
          "boq",
          door.label,
          { panelId: door.id, nextStep: blockerStep },
        );
      }
    }
  }

  return out;
}

export function matchesLeftScope(card, scope = panesLeftScope.get()) {
  if (!scope || typeof scope !== "object") return true;
  for (const k of ["modality", "source", "place", "sheet"]) {
    if (scope[k] && scope[k] !== "all" && card[k] && card[k] !== "all" && card[k] !== scope[k]) return false;
  }
  return true;
}

/**
 * Mount the AI Transformation Queue container inside the right pane section.
 * @param {HTMLElement} section
 * @param {{ document?: Document }} [opts]
 * @returns {HTMLElement|null}
 */
export function mountPanesRightTransforms(section, opts = {}) {
  const doc = opts.document || section?.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!section || !doc) return null;
  const existing = section.querySelector(`[${PANES_RIGHT_TRANSFORMS_ATTR}]`);
  if (existing) return existing;

  const host = doc.createElement("div");
  host.setAttribute(PANES_RIGHT_TRANSFORMS_ATTR, "");
  const QUIET = "luxon-pathway-btn luxon-pathway-btn--quiet";

  const paint = () => {
    const cards = buildRightTransformQueue();
    const scope = panesLeftScope.get() || { modality: "all", source: "all" };
    host.replaceChildren();
    for (const item of cards) {
      const card = doc.createElement("div");
      card.dataset.panesTransform = item.kind;
      card.dataset.panesTransformModality = item.modality;
      card.dataset.panesTransformSource = item.source;
      card.hidden = !matchesLeftScope(item, scope);

      const head = doc.createElement("span");
      head.dataset.panesTransformHead = "";
      head.textContent = `${item.label} · ${item.modality}`;

      const detail = doc.createElement("span");
      detail.dataset.panesTransformDetail = "";
      detail.textContent = item.detail;

      const actions = doc.createElement("div");
      actions.dataset.panesTransformActions = "";

      const previewBtn = doc.createElement("button");
      previewBtn.type = "button";
      previewBtn.className = QUIET;
      previewBtn.dataset.panesTransformPreview = item.kind;
      previewBtn.textContent = tr("Preview in middle →");
      const askBtn = doc.createElement("button");
      askBtn.type = "button";
      askBtn.className = QUIET;
      askBtn.dataset.panesAskCopilot = item.kind;
      askBtn.textContent = tr("Ask Co-Pilot →");
      askBtn.addEventListener("click", () => {
        pinToGlmCopilot(
          {
            card: {
              kind: item.kind,
              title: item.label,
              count: item.count,
              targetIds: item.targetIds,
              objectIds: item.objectIds,
              panelId: item.panelId,
            },
          },
          doc,
        );
      });

      previewBtn.addEventListener("click", () => {
        const win = doc.defaultView || (typeof window !== "undefined" ? window : null);
        try {
          win?.eventBus?.publish?.(TOPICS.PANES_TRANSFORM_PREVIEW, {
            id: item.kind,
            kind: item.kind,
            title: item.label,
            count: item.count,
            modality: item.modality,
            source: item.source,
            panelId: item.panelId,
            doorLabel: item.doorLabel,
            targetIds: item.targetIds,
            objectIds: item.objectIds || item.targetIds,
            label: item.label,
            detail: item.detail,
          });
        } catch {
          /* best-effort bus notification */
        }
      });

      const doorBtn = pathwayButton(item.doorLabel, { id: item.panelId }, { quiet: true, document: doc });
      actions.append(previewBtn, askBtn, doorBtn);
      card.append(head, detail, actions);
      host.appendChild(card);
    }
    const manifest = typeof opts.getManifest === "function" ? opts.getManifest() : (opts.manifest ?? S.manifestData);
    const dfma = typeof opts.getDfma === "function" ? opts.getDfma() : (opts.dfma ?? dfmaState.get());
    const liveJoin = resolveLiveBoqJoinInputs({
      manifest,
      dfma,
      boqLines: typeof opts.getBoqLines === "function" ? opts.getBoqLines() : opts.boqLines,
      rooms: typeof opts.getRooms === "function" ? opts.getRooms() : opts.rooms,
      formMarks: typeof opts.getFormMarks === "function" ? opts.getFormMarks() : opts.formMarks,
    });
    const boqJoin = diagnoseBoqLines(liveJoin.boqLines, {
      rooms: liveJoin.rooms,
      marks: liveJoin.formMarks,
    });
    if (boqJoin.length) {
      const joinHost = doc.createElement("div");
      joinHost.dataset.boqJoinHost = "right";
      paintBoqJoinDiagnostics(joinHost, boqJoin, { document: doc });
      host.appendChild(joinHost);
    }
  };

  const pinHost = doc.createElement("div");
  pinHost.dataset.panesGlmPinHost = "";
  paintPanesGlmPinBanner(pinHost, doc);

  const ticketsHost = section.querySelector("[data-panes-tickets]");
  if (ticketsHost) section.insertBefore(host, ticketsHost);
  else section.appendChild(host);
  section.insertBefore(pinHost, host);

  paint();
  // Event-driven reads only: one fetch per opened bid, never a timer (P9).
  const kickReads = () => {
    const prefix = openedPrefixFromContext(bidContext.get());
    if (!prefix) return;
    const familiesFetch =
      typeof opts.fetchFamiliesFn === "function" ? opts.fetchFamiliesFn : fetchComponentFamiliesForPrefix;
    const maiFetch = typeof opts.fetchMaiStepsFn === "function" ? opts.fetchMaiStepsFn : fetchMaiStepsForPrefix;
    try {
      familiesFetch(prefix);
      maiFetch(prefix);
    } catch {
      /* a failed read renders no card */
    }
  };
  kickReads();
  bidContext.subscribe(kickReads);
  bidContext.subscribe(paint);
  rcdDescriptor.subscribe(paint);
  dfmaState.subscribe(paint);
  panesLeftScope.subscribe(paint);
  componentFamiliesStore.subscribe(paint);
  maiStepsStore.subscribe(paint);
  return host;
}
