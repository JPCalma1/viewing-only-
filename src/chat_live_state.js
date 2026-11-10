/**
 * Chat look-class: live "You are here" + yellow Do this #1.
 *
 * Same header trail (`contextualLocationModel`) and same GPS snap the yellow
 * What's next chip reads (`waitingOnViewModel`). Chat looks; yellow drives —
 * this turn offers a pathway button and never auto-opens a panel.
 */

import { contextualLocationModel } from "./contextual_location.js";
import { readStepLibraryVisited } from "./day_one_parts_evidence.js";
import { tr } from "./i18n.js";
import { journeyNextLine } from "./journey_next_step.js";
import { prefixFromBidContext } from "./open_stamps.js";
import { pathwayButton } from "./pathway_button.js";
import { COLD_GPS_LINE } from "./product_chrome.js";
import { readFffWipStreams } from "./platform_fff_wip.js";
import {
  doThisPathwayLabel,
  pathwayLabelForPanelId,
  whatsNextActionLine,
} from "./runtime_plain_labels.js";
import { sessionIsLive, waitingOnViewModel } from "./runtime_waiting_on.js";
import { readClimbFocus } from "./platform_climb_clarity.js";
import { buildSignalTrail } from "./signal_trail.js";
import { bidPassportRecital } from "./bid_passport_state.js";
import { AWAITS_NOT_READ_YET, awaitsRecital, matchAwaitsAsk } from "./awaits_me_face.js";
import { PLACES_NOT_READ_YET, matchPlacesAsk, placesRecital } from "./runtime_state_face.js";
import { VOLUME_NOT_READ_YET, matchVolumeAsk, volumeRecital } from "./event_volume_ask.js";
import { lastPdfReconstruction } from "./loop_context_client.js";
import {
  matchReconstructionMissingAsk,
  reconstructionMissingTurn,
} from "./reconstruction_missing_ask.js";
import { ISSUE_NOT_READ_YET, issueRecital, matchIssueAsk } from "./event_issue_ask.js";
import { FORM_NOT_READ_YET, formRecital, matchFormAsk } from "./event_form_ask.js";
import { FORMLESS_NOT_READ_YET, formlessRecital, matchFormlessAsk } from "./event_formless_ask.js";
import { APPROVE_NOT_READ_YET, approveRecital, matchApproveAsk } from "./event_approve_ask.js";
import { BOQ_NOT_READ_YET, boqRecital, matchBoqAsk } from "./event_boq_ask.js";
import { VENDOR_NOT_READ_YET, matchVendorAsk, vendorRecital } from "./event_vendor_ask.js";
import { TICKETS_NOT_READ_YET, matchWhereAmI, ticketsRecital } from "./reprocess_tickets_face.js";
import { TRACE_NOT_READ_YET, traceRecital } from "./traceability_face.js";
import { STALE_MAP_NOT_READ_YET, staleMapRecital } from "./stale_map_state.js";
import { visibleClimbPanelId } from "./stage_yellow.js";
import {
  activeStage as _activeStage,
  bidContext as _bidContext,
  bidHasOpenable as _bidHasOpenable,
  bidNeedsProcess as _bidNeedsProcess,
  dfmaGate as _dfmaGate,
  dfmaState as _dfmaState,
  nextActionPlan as _nextActionPlan,
  partsBankPartTypes as _partsBankPartTypes,
  processWaiting as _processWaiting,
  reuseRatio as _reuseRatio,
  runtimeObjective as _runtimeObjective,
} from "./state/stores.js";

function _normAsk(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
}

function _read(store) {
  return store && typeof store.get === "function" ? store.get() : null;
}

/**
 * Current-state / next-step asks (EN + Tagalog). Conservative: bare "next"
 * only when that is the whole turn — "next best action" stays Decision Space.
 * @param {string} text
 * @returns {boolean}
 */
export function matchLiveStateAsk(text) {
  const t = _normAsk(text);
  if (!t) return false;
  // SOS-specific phrasing belongs to the SOS walk; precedent / material
  // evidence "what's next" asks belong to their doctors (later matchers).
  if (/\bsos\b/.test(t)) return false;
  if (/\bprecedents?\b/.test(t) || /\bmaterial evidence\b/.test(t)) return false;
  // "what's next for X" belongs to the named doctor / OE, not live state.
  if (
    /\bnext for (?:the )?(generation|evidence|ingest|opportunity|precedents?|materials?)\b/.test(
      t,
    )
  ) {
    return false;
  }
  const bare = t.replace(/[?!.,]+$/g, "").trim();
  if (/^(whats? )?next$/.test(bare) || /^ano(ng)? next$/.test(bare)) return true;
  if (/\b(whats? next|what is next|what next)\b/.test(t)) return true;
  if (/\bnext steps?\b/.test(t)) return true;
  if (/\bwhat now\b/.test(t)) return true;
  if (/\bwhat (?:do i|should i) do\b/.test(t)) return true;
  if (/\bwhere am i\b/.test(t)) return true;
  if (/\bcurrent (?:state|stage|step|workflow)\b/.test(t)) return true;
  if (/\bwhy am i (?:back|in)\b/.test(t)) return true;
  if (/\bwhy back\b/.test(t)) return true;
  if (/\bwhere(?:s| is)(?: the)? boq\b/.test(t)) return true;
  if (/\bano(?:ng)?\s+(?:ang\s+)?(?:next|susunod|gagawin)(?:\s+step)?\b/.test(t)) {
    return true;
  }
  if (/\bano\s+ngayon\b/.test(t)) return true;
  if (/\b(?:saan|nasaan)\s+ako\b/.test(t)) return true;
  if (/\bbakit\s+(?:ako\s+)?bumalik\b/.test(t)) return true;
  if (/\b(?:saan|nasaan)\s+(?:ang|yung)\s+boq\b/.test(t)) return true;
  if (matchIssueAsk(t)) return true;
  if (matchStaleMapAsk(t)) return true;
  if (matchAwaitsAsk(t)) return true;
  if (matchPlacesAsk(t)) return true;
  if (matchVolumeAsk(t)) return true;
  if (matchFormlessAsk(t)) return true;
  if (matchApproveAsk(t)) return true;
  if (matchFormAsk(t)) return true;
  if (matchBoqAsk(t)) return true;
  if (matchVendorAsk(t)) return true;
  if (matchReconstructionMissingAsk(text)) return true;
  return false;
}

/**
 * "What changed since my pull" — the stale map's ask (RECONCILIATION_LOOP.md §4, C3).
 * @param {string} text already-normalised or raw
 */
export function matchStaleMapAsk(text) {
  const t = _normAsk(text);
  if (!t) return false;
  if (/\bwhat(?:'s| has| is)? changed\b/.test(t) || /\bwhat changed\b/.test(t)) return true;
  if (/\bsince (?:my |the |our )?(?:last |latest )?pull\b/.test(t)) return true;
  if (/\bstale map\b/.test(t) || /\bwhat (?:did|does) (?:the|this) (?:new )?revision (?:break|change|touch)\b/.test(t)) return true;
  if (/\bano(?:ng)? (?:ang )?nagbago\b/.test(t)) return true;
  return false;
}

/**
 * Visible drawer → same panel segment the header trail would show.
 * @param {Document|null|undefined} doc
 * @returns {{ panelId: string, label: string }|null}
 */
export function panelFromVisibleClimb(doc) {
  const id = visibleClimbPanelId(doc);
  if (!id) return null;
  const raw = pathwayLabelForPanelId(id)
    .replace(/^Do this:\s*/i, "")
    .replace(/^Open\s+/i, "")
    .replace(/\s*→\s*$/, "")
    .trim();
  return { panelId: id, label: raw || id };
}

/**
 * Yellow GPS snap — same stores as the spine What's next chip.
 * @param {object} [opts]
 */
export function liveYellowSnap(opts = {}) {
  const plan = _read(opts.nextPlanStore || _nextActionPlan);
  const dfma = _read(opts.dfmaStore || _dfmaState);
  const bidContext = _read(opts.bidContextStore || _bidContext);
  return {
    gate: _read(opts.dfmaGate || _dfmaGate),
    reuseRatio: _read(opts.reuseRatio || _reuseRatio),
    objective: _read(opts.objectiveStore || _runtimeObjective),
    nextTop: plan && plan.top ? plan.top : null,
    bidContext,
    sosLadder: dfma && typeof dfma === "object" ? dfma.sosLadder : null,
    processWaiting: Boolean(_read(opts.processWaitingStore || _processWaiting)),
    needsProcess: Boolean(_read(opts.needsProcessStore || _bidNeedsProcess)),
    hasOpenable: Boolean(_read(opts.hasOpenableStore || _bidHasOpenable)),
    partTypes: _read(opts.partTypesStore || _partsBankPartTypes),
    stepLibraryVisited: readStepLibraryVisited(bidContext),
  };
}

/**
 * Header "You are here" trail as one line (stage · SOS · panel · snapshot).
 * @param {object} [opts]
 * @returns {{ visible: boolean, text: string }}
 */
export function liveHereLine(opts = {}) {
  const bid = _read(opts.bidContextStore || _bidContext);
  const dfma = _read(opts.dfmaStore || _dfmaState);
  const panel =
    opts.panel !== undefined
      ? opts.panel
      : panelFromVisibleClimb(opts.document);
  const model = contextualLocationModel({
    stage: _read(opts.activeStageStore || _activeStage) || "understand",
    sosLadder: dfma && typeof dfma === "object" ? dfma.sosLadder : null,
    panel,
    bid,
    partTypes: _read(opts.partTypesStore || _partsBankPartTypes),
    streams:
      opts.streams !== undefined
        ? opts.streams
        : readFffWipStreams()?.streams ?? null,
  });
  if (!model.visible) return { visible: false, text: "" };
  return {
    visible: true,
    text: model.segments.map((seg) => tr(seg.label)).join(" · "),
  };
}

/**
 * @param {object} [opts]
 * @returns {{
 *   answer: string,
 *   pathwayId: string,
 *   buttonLabel: string,
 *   hereLine: string,
 *   doThisLine: string,
 *   live: boolean,
 * }}
 */
export function buildLiveStateReply(opts = {}) {
  const snap = liveYellowSnap(opts);
  const live = sessionIsLive(snap);
  const waiting = waitingOnViewModel({ ...snap, hasSession: live });
  const here = liveHereLine(opts);
  const action =
    whatsNextActionLine(waiting) ||
    waiting.shortLine ||
    COLD_GPS_LINE;
  const pathId = String(waiting.pathway?.id || "versions").trim() || "versions";
  const doThisLine = `${tr("Do this #1")}: ${tr(action)}`;
  const recon = reconstructionMissingTurn(opts.text || "", lastPdfReconstruction());
  const reconLine = recon && recon.line ? recon.line : "";
  const reconPanel = recon && recon.panelId ? recon.panelId : "";

  if (!live || !here.visible) {
    const hereLine = `${tr("You are here")}: ${tr("not available")} — ${tr(
      "Open a bid to fill these panels",
    )}`;
    // A stale-map ask on a cold session still gets its honest line (C3).
    const coldIssue = matchIssueAsk(opts.text || "")
      ? issueRecital(tr, opts.text || "") || tr(ISSUE_NOT_READ_YET)
      : "";
    const coldStale = !coldIssue && matchStaleMapAsk(opts.text || "")
      ? staleMapRecital(tr) || tr(STALE_MAP_NOT_READ_YET)
      : "";
    const coldAwaits = matchAwaitsAsk(opts.text || "") ? awaitsRecital(tr) || tr(AWAITS_NOT_READ_YET) : "";
    const coldPlaces = matchPlacesAsk(opts.text || "") ? placesRecital(tr) || tr(PLACES_NOT_READ_YET) : "";
    const coldVolume = matchVolumeAsk(opts.text || "")
      ? volumeRecital(tr, opts.text || "") || tr(VOLUME_NOT_READ_YET)
      : "";
    const coldFormless = matchFormlessAsk(opts.text || "")
      ? formlessRecital(tr, opts.text || "") || tr(FORMLESS_NOT_READ_YET)
      : "";
    const coldApprove = matchApproveAsk(opts.text || "")
      ? approveRecital(tr, opts.text || "") || tr(APPROVE_NOT_READ_YET)
      : "";
    const coldForm = matchFormAsk(opts.text || "")
      ? formRecital(tr, opts.text || "") || tr(FORM_NOT_READ_YET)
      : "";
    const coldBoq = matchBoqAsk(opts.text || "")
      ? boqRecital(tr, opts.text || "") || tr(BOQ_NOT_READ_YET)
      : "";
    const coldVendor = matchVendorAsk(opts.text || "")
      ? vendorRecital(tr, opts.text || "") || tr(VENDOR_NOT_READ_YET)
      : "";
    const coldTickets = matchWhereAmI(opts.text || "") ? ticketsRecital(tr) || tr(TICKETS_NOT_READ_YET) : "";
    const coldTrace = matchWhereAmI(opts.text || "") ? traceRecital(tr) || tr(TRACE_NOT_READ_YET) : "";
    return {
      answer: [
        hereLine,
        doThisLine,
        tr("Chat can read this bid's status. It won't take actions for you."),
        ...(coldIssue ? [coldIssue] : []),
        ...(coldStale ? [coldStale] : []),
        ...(coldAwaits ? [coldAwaits] : []),
        ...(coldPlaces ? [coldPlaces] : []),
        ...(coldVolume ? [coldVolume] : []),
        ...(coldFormless ? [coldFormless] : []),
        ...(coldApprove ? [coldApprove] : []),
        ...(coldForm ? [coldForm] : []),
        ...(coldBoq ? [coldBoq] : []),
        ...(coldVendor ? [coldVendor] : []),
        ...(coldTickets ? [coldTickets] : []),
        ...(coldTrace ? [coldTrace] : []),
        ...(reconLine ? [reconLine] : []),
      ].join("\n"),
      pathwayId: reconPanel || pathId,
      buttonLabel: reconPanel ? doThisPathwayLabel(reconPanel) : doThisPathwayLabel(pathId),
      hereLine,
      doThisLine,
      live: false,
      traceLink: Boolean(coldTrace),
    };
  }

  const hereLine = `${tr("You are here")}: ${here.text}`;
  // K3: the journey's one next step, the same one the rail and the panes name.
  const journey = journeyNextLine(prefixFromBidContext(snap.bidContext));
  const trail = buildSignalTrail({
    signal: waiting.signal,
    rootId: readClimbFocus()?.rootCauseId || "",
  });
  // BID_PASSPORT.md §4 — Chat recites the same six lines the board shows
  // (last painted; zero tokens, no second fetch). Absent ⇒ nothing added.
  const passport = bidPassportRecital(tr);
  // RECONCILIATION_LOOP.md §4 (C3) — "what changed since my pull" recites the
  // stale map the delta banner read; asked before any read ⇒ the honest line.
  const issue = matchIssueAsk(opts.text || "")
    ? issueRecital(tr, opts.text || "") || tr(ISSUE_NOT_READ_YET)
    : "";
  const stale = issue
    ? ""
    : staleMapRecital(tr) || (matchStaleMapAsk(opts.text || "") ? tr(STALE_MAP_NOT_READ_YET) : "");
  // D4 — "what awaits me" recites the board's awaits line (zero tokens), or says it was not read yet.
  const awaits = matchAwaitsAsk(opts.text || "") ? awaitsRecital(tr) || tr(AWAITS_NOT_READ_YET) : "";
  const places = matchPlacesAsk(opts.text || "") ? placesRecital(tr) || tr(PLACES_NOT_READ_YET) : "";
  // EVENT_VOLUME.md — "which place / what leftover" recites the same Volume: line
  // the Command board painted. Zero tokens; unread stays said.
  const volume = matchVolumeAsk(opts.text || "")
    ? volumeRecital(tr, opts.text || "") || tr(VOLUME_NOT_READ_YET)
    : "";
  const formless = matchFormlessAsk(opts.text || "")
    ? formlessRecital(tr, opts.text || "") || tr(FORMLESS_NOT_READ_YET)
    : "";
  const approve = matchApproveAsk(opts.text || "")
    ? approveRecital(tr, opts.text || "") || tr(APPROVE_NOT_READ_YET)
    : "";
  const form = matchFormAsk(opts.text || "")
    ? formRecital(tr, opts.text || "") || tr(FORM_NOT_READ_YET)
    : "";
  const boq = matchBoqAsk(opts.text || "")
    ? boqRecital(tr, opts.text || "") || tr(BOQ_NOT_READ_YET)
    : "";
  const vendor = matchVendorAsk(opts.text || "")
    ? vendorRecital(tr, opts.text || "") || tr(VENDOR_NOT_READ_YET)
    : "";
  const tickets = matchWhereAmI(opts.text || "") ? ticketsRecital(tr) || tr(TICKETS_NOT_READ_YET) : "";
  const trace = matchWhereAmI(opts.text || "") ? traceRecital(tr) || tr(TRACE_NOT_READ_YET) : "";
  return {
    answer: [
      hereLine,
      doThisLine,
      ...(journey ? [journey] : []),
      tr("Chat can read this bid's status. It won't take actions for you."),
      ...(trail ? [trail] : []),
      ...(passport ? [passport] : []),
      ...(issue ? [issue] : []),
      ...(stale ? [stale] : []),
      ...(awaits ? [awaits] : []),
      ...(places ? [places] : []),
      ...(volume ? [volume] : []),
      ...(formless ? [formless] : []),
      ...(approve ? [approve] : []),
      ...(form ? [form] : []),
      ...(boq ? [boq] : []),
      ...(vendor ? [vendor] : []),
      ...(tickets ? [tickets] : []),
      ...(trace ? [trace] : []),
      ...(reconLine ? [reconLine] : []),
    ].join("\n"),
    pathwayId: reconPanel || pathId,
    buttonLabel: reconPanel ? doThisPathwayLabel(reconPanel) : doThisPathwayLabel(pathId),
    hereLine,
    doThisLine,
    live: true,
    traceLink: Boolean(trace),
  };
}

/**
 * Paint look-class card + pathway. Does not publish request:open_panel.
 * @param {HTMLElement|null|undefined} bodyEl
 * @param {ReturnType<typeof buildLiveStateReply>} reply
 * @param {{ document?: Document }} [opts]
 */
export function paintLiveStateTurn(bodyEl, reply, opts = {}) {
  if (!bodyEl || !reply) return;
  const doc = opts.document || bodyEl.ownerDocument || document;
  bodyEl.textContent = "";
  const card = doc.createElement("div");
  card.dataset.liveStateCard = "1";
  card.style.cssText = [
    "margin:0 0 10px",
    "padding:10px 12px",
    "border:1px solid var(--lux-gen, #d6a84b)",
    "border-left:4px solid var(--lux-gen, #d6a84b)",
    "border-radius:8px",
    "background:rgba(214,168,75,0.1)",
    "color:var(--lux-text, #e8eaed)",
    "font:13px/1.45 ui-sans-serif,system-ui,sans-serif",
  ].join(";");
  const pre = doc.createElement("pre");
  pre.style.cssText =
    "margin:0 0 10px;white-space:pre-wrap;font:inherit;font-weight:600";
  pre.textContent = reply.answer;
  card.appendChild(pre);
  card.appendChild(
    pathwayButton(reply.buttonLabel, { id: reply.pathwayId }, {
      document: doc,
      primary: true,
    }),
  );
  bodyEl.appendChild(card);
}
