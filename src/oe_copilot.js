/**
 * Co-pilot Opportunity Engineering — allied Detail to FIT on the live climb.
 *
 * Not a how-to. Action points are the sealed stage tabs (Bring in = Feed ·
 * Understand = Formations · Issue = Detail). Evidence is authority: same
 * yellow brain (`yellowFromStage`) as What's next. Navigate-class only —
 * never silent Approve / invent FIT / skip Feed / Chat ingest. Help remains
 * the map (`product_help_oe`).
 */

import { yellowFromStage, visibleClimbPanelId, FORMATIONS_AFTER_LINE } from "./stage_yellow.js";
import { deriveOeMoveSignal } from "./visible_climb.js";
import { formationsIdentified } from "./formed_formless.js";
import { bidIsOpened } from "./runtime_waiting_on.js";
import { AS_BUILT_RICH_FACE, OPPORTUNITY_ENGINEERING_FACE, FINAL_CLARITY_FACE } from "./sos_doctrine.js";
import { compactPatternFromMemory } from "./compact_pattern_memory.js";
import { hasDayOneOnmEvidence } from "./day_one_parts_evidence.js";
import { readClimbFocus } from "./platform_climb_clarity.js";
import { lastPattern } from "./loop_context_client.js";
import { doThisPathwayLabel } from "./runtime_plain_labels.js";
import {
  dfmaState as _dfmaState,
  bidContext as _bidContext,
  partsBankPartTypes as _partsBankPartTypes,
  processWaiting as _processWaiting,
} from "./state/stores.js";
import {
  formatOeActionBlock,
  oeLiveSeek,
  oeStageAreaForDepth,
  oeStagingHue,
} from "./oe_copilot_staging.js";
import { driveOeCopilotMove, paintOeCopilotHud } from "./oe_copilot_drive.js";
import { attachOeDecideGlance } from "./oe_decide_glance.js";
import { tr } from "./i18n.js";
import { prefixFromBidContext } from "./active_bid_prefix.js";
import {
  buildOeClimbLedger,
  paintOeClimbLedger,
  seedOeClimbLedgerPack,
} from "./oe_climb_ledger.js";
import {
  buildOeDecisionOptions,
  oeApproveEvidence,
  paintOeDecisionOptions,
} from "./oe_copilot_options.js";
import { readFffWipStreams } from "./platform_fff_wip.js";
import {
  extractionDeficiencyBoardProblems,
  matchExtractionAsk,
  pickExtractionProblem,
  readExtractionEvidence,
} from "./extraction_deficiency_board.js";

export const OE_COPILOT_CHIP = Object.freeze({
  label: "What's the opportunity?",
  prompt: "what's the opportunity",
});

function _norm(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function _read(store) {
  return store && typeof store.get === "function" ? store.get() : null;
}

/**
 * Doctrine FAQ stays Help. Work utterances become co-pilot OE.
 * @param {string} text
 * @returns {boolean}
 */
export function matchOeCopilot(text) {
  const t = _norm(text);
  if (!t) return false;
  if (/\bwhat is (opportunity engineering|oe|final clarity|the oe framework)\b/.test(t)) {
    return false;
  }
  if (/\bwhat is (the )?(staging|stage tabs|fff depth)\b/.test(t)) {
    return false;
  }
  if (/\b(oe framework|final clarity|allied framework)\b/.test(t) && /\b(what|explain|define|mean)\b/.test(t)) {
    return false;
  }
  if (/\b(what(?:'s| is)? the opportunity|opportunity on this bid|opportunity this beat)\b/.test(t)) {
    return true;
  }
  if (/\bnext for (?:the )?opportunity\b/.test(t)) {
    return true;
  }
  if (/\b(keep going|next direction|continue the climb|climb (?:this |the )?(?:bid|stages|formations|detail|feed))\b/.test(t)) {
    return true;
  }
  if (/\b(which staging|next staging|staged directions|this (?:staging|direction))\b/.test(t)) {
    return true;
  }
  if (/\b(bring in this bid|understand this bid|issue this bid)\b/.test(t)) {
    return true;
  }
  if (/\b(take me there|show me the (?:gps|panel|opportunity)|steer (?:this|me)|drive (?:this|it|the portal))\b/.test(t)) {
    return true;
  }
  if (/\b(take (?:this |it )?(?:offsite|off site)|produced offsite)\b/.test(t)) {
    return true;
  }
  if (/\b(boundary kits?|conform(?:s)? to boundaries|this is (?:a )?boundary)\b/.test(t)) {
    return true;
  }
  if (/\b(this is placement|placement only|fix = placement)\b/.test(t)) {
    return true;
  }
  if (/\b(are we at fit|fit yet|until fit|fit of form)\b/.test(t)) {
    return true;
  }
  if (/\b(do (?:the )?(?:id|mep) (?:then|first)|mep[- ]only|id[- ]only|trade walls?)\b/.test(t)) {
    return true;
  }
  if (/\b(just approve|approve we(?:'re| are) done|skip to (?:detail|approve|issue))\b/.test(t)) {
    return true;
  }
  if (/\b(ready for approve|where do i approve|can we approve|approval pathway)\b/.test(t)) {
    return true;
  }
  if (/\b(ano ang opportunity|anong opportunity|oportunidad)\b/.test(t)) {
    return true;
  }
  if (/\b(where do i sign(?:-?off)?|sign-?off pathway)\b/.test(t)) {
    return true;
  }
  if (/\b(my options|decision options|what are my options|accept or reject)\b/.test(t)) {
    return true;
  }
  if (/\b(where (?:do i|is|are|can i) (?:the )?accept|accept ?\/ ?reject|accept reject|where (?:do i|can i) reject)\b/.test(t)) {
    return true;
  }
  if (/\b(co-?pilot oe|allied engineer)\b/.test(t)) return true;
  if (/\bopportunity engineering\b/.test(t) && !/\bhow do i\b/.test(t)) return true;
  if (matchExtractionAsk(t)) return true;
  return false;
}

/**
 * @param {string} text
 * @returns {"opportunity"|"climb"|"steer"|"offsite"|"boundary"|"placement"|"fit"|"refuse_trade"|"refuse_skip"|"approve_path"|"options"|"extraction"|"work"}
 */
export function oeCopilotIntent(text) {
  const t = _norm(text);
  if (matchExtractionAsk(t)) return "extraction";
  if (/\b(do (?:the )?(?:id|mep) (?:then|first)|mep[- ]only|id[- ]only|trade walls?)\b/.test(t)) {
    return "refuse_trade";
  }
  if (/\b(just approve|approve we(?:'re| are) done|skip to (?:detail|approve|issue))\b/.test(t)) {
    return "refuse_skip";
  }
  if (/\b(ready for approve|where do i approve|can we approve|approval pathway|where do i sign(?:-?off)?|sign-?off pathway)\b/.test(t)) {
    return "approve_path";
  }
  if (/\b(my options|decision options|what are my options|accept or reject)\b/.test(t)) {
    return "options";
  }
  if (/\b(where (?:do i|is|are|can i) (?:the )?accept|accept ?\/ ?reject|accept reject|where (?:do i|can i) reject)\b/.test(t)) {
    return "options";
  }
  if (/\b(are we at fit|fit yet|until fit|fit of form)\b/.test(t)) return "fit";
  if (/\b(this is placement|placement only|fix = placement)\b/.test(t)) return "placement";
  if (/\b(boundary kits?|conform(?:s)? to boundaries|this is (?:a )?boundary)\b/.test(t)) {
    return "boundary";
  }
  if (/\b(take (?:this |it )?(?:offsite|off site)|produced offsite)\b/.test(t)) {
    return "offsite";
  }
  if (/\b(take me there|show me the (?:gps|panel|opportunity)|steer (?:this|me)|drive (?:this|it|the portal)|keep going|next direction|continue the climb)\b/.test(t)) {
    return "steer";
  }
  if (/\b(which staging|next staging|staged directions|this (?:staging|direction)|bring in this bid|understand this bid|issue this bid|climb )/.test(t)) {
    return "climb";
  }
  if (/\b(ano ang opportunity|anong opportunity|oportunidad)\b/.test(t)) return "opportunity";
  if (/\bopportunity\b/.test(t)) return "opportunity";
  return "work";
}

function _opportunityCopy(stage, intent) {
  if (intent === "refuse_trade") {
    return "Opportunity is not a trade wall. OE abstracts all parts — pack ID + MEP together. RCD (code · scope · intent) constrains.";
  }
  if (intent === "refuse_skip") {
    return "FIT is not invented. Approve stays human — silence ≠ consent. Stay on the honest direction.";
  }
  if (stage === "feed") {
    return "Opportunity this beat: mint types so Form can be offsite. Filenames stay.";
  }
  if (stage === "formations") {
    if (intent === "offsite") {
      return `Opportunity: what can be produced offsite (Form / compound families) — Pattern decides Form vs Formless. ${FORMATIONS_AFTER_LINE}`;
    }
    if (intent === "boundary") {
      return `Opportunity: Formless conforms to boundaries — authored Promote identifies Formations. Loop Monitor now — ${FORMATIONS_AFTER_LINE}`;
    }
    if (intent === "placement") {
      return `Opportunity: Fix is placement only (RCD² fittings) — not paperwork. ${FORMATIONS_AFTER_LINE}`;
    }
    return `Opportunity: Pattern decides Form vs Formless on Loop Monitor. ${FORMATIONS_AFTER_LINE} Chat stays Formations until streams exist — that is not the end.`;
  }
  if (stage === "quiet") {
    return `That's the end: operations produce (as-built). ${AS_BUILT_RICH_FACE} Optimization is not the next phase. Approve stays in Withdraw.`;
  }
  if (stage === "detail") {
    return "Opportunity: Form · Formless · Fix — placement, ONM bind, OSM into the three. Operations produce.";
  }
  return "Opportunity: get the kit in (ID + MEP together) then Open — OE cannot seek FIT on an empty Feed.";
}

function _fitSeekNote(stage, intent) {
  if (intent === "fit" && stage !== "detail" && stage !== "quiet") {
    return "Seek Form · Formless · Fix: Detail is not locked behind Formations — issues unlock on different paths.";
  }
  return "";
}

/**
 * @param {string} [text]
 * @param {object} [opts] inject stores / streams / climbFocus for tests
 * @returns {{
 *   answer: string,
 *   pathwayId: string,
 *   buttonLabel: string,
 *   direction: string,
 *   tabId: string,
 *   intent: string,
 *   class: "navigate",
 *   drive: boolean,
 *   utterance: string,
 *   promoted: boolean,
 *   seekRootId: string,
 *   seek: string,
 * }}
 */
export function buildOeCopilotReply(text = "", opts = {}) {
  const intent = oeCopilotIntent(text);
  const bidContext = _read(opts.bidContextStore || _bidContext);
  const dfma = _read(opts.dfmaStore || _dfmaState);
  const partTypes = opts.partTypes !== undefined
    ? opts.partTypes
    : _read(opts.partTypesStore || _partsBankPartTypes);
  const cached = readFffWipStreams();
  const streams = opts.streams !== undefined ? opts.streams : cached.streams;
  const sosLadder = dfma && typeof dfma === "object" ? dfma.sosLadder : null;
  const packPattern =
    opts.patternPack !== undefined ? opts.patternPack : lastPattern();
  const patternGreen =
    packPattern && typeof packPattern.pattern_green === "boolean"
      ? packPattern.pattern_green
      : compactPatternFromMemory({
          sosLadder,
          cachedPatternGreen: cached.patternGreen,
        });
  const opened = bidIsOpened(bidContext);
  const promoted = formationsIdentified(streams);
  const processWait =
    opts.processWaiting !== undefined
      ? Boolean(opts.processWaiting)
      : Boolean(_read(opts.processWaitingStore || _processWaiting));
  const focus = opts.climbFocus !== undefined ? opts.climbFocus : readClimbFocus();
  const approve = oeApproveEvidence({
    hasOpenable: opts.hasOpenable,
    processWaiting: opts.processWaiting !== undefined ? opts.processWaiting : processWait,
    deliverablesAwaiting: opts.deliverablesAwaiting,
    gate: opts.gate,
    hasOpenableStore: opts.hasOpenableStore,
    processWaitingStore: opts.processWaitingStore,
    gateStore: opts.gateStore,
    bidContext,
    climbFocus: focus,
  });
  const onm =
    opts.onmEvidence !== undefined
      ? opts.onmEvidence
      : hasDayOneOnmEvidence({ sosLadder });
  const focusPanel = String(focus?.panelId || "").trim();
  const focusRoot = String(focus?.rootCauseId || "");
  const rootPanelId =
    approve.ready && (focusRoot.startsWith("approve:") || focusPanel === "withdraw")
      ? focusPanel || "withdraw"
      : undefined;
  const currentPanelId =
    opts.currentPanelId !== undefined
      ? String(opts.currentPanelId || "").trim()
      : visibleClimbPanelId(opts.document);
  const yellow = yellowFromStage({
    bidOpened: opened,
    partTypes,
    streams,
    patternGreen,
    onmEvidence: onm,
    needDraft: approve.needDraft,
    readyForApprove: approve.ready,
    processWaiting: processWait,
    rootCauseId: focusRoot || undefined,
    rootPanelId,
    currentPanelId,
  });
  const stage = String(yellow.stage || "feed");
  const gpsPanelId =
    String(yellow.panelId || "").trim() ||
    (yellow.next === false ? "" : "versions");
  let pathwayId = gpsPanelId;
  if (
    intent === "approve_path" &&
    approve.ready &&
    (stage === "detail" || stage === "quiet")
  ) {
    pathwayId = "withdraw";
  }
  const extraction =
    opts.extraction !== undefined ? opts.extraction : readExtractionEvidence();
  const extractRows = extractionDeficiencyBoardProblems({
    extraction,
    bidOpened: opened,
    needsProcess: opts.needsProcess,
    processWaiting: processWait,
    dwgConvertLive: opts.dwgConvertLive,
    manifest: opts.manifest,
  });
  const extractRow =
    intent === "extraction" ? pickExtractionProblem(text, extractRows) : null;
  if (extractRow?.panelId) pathwayId = extractRow.panelId;
  else if (intent === "extraction" && extraction?.processed !== true) {
    pathwayId = "versions";
  }
  const area = oeStageAreaForDepth(stage);
  const seek = oeLiveSeek(stage, bidContext, { climbFocus: focus });
  const fitNote = _fitSeekNote(stage, intent);
  const extractAsk = extractRow
    ? `Ask: ${extractRow.title}`
    : intent === "extraction" && extraction?.processed !== true
      ? "Ask: Request reprocess first — extraction counts are not available until a dry run writes the artifacts."
      : intent === "extraction"
        ? "Ask: On this reading, extraction artifacts are present — no named deficiency to count."
        : "";
  const askLine =
    extractAsk ||
    (stage === "quiet"
      ? `That's the end: operations produce (as-built). ${AS_BUILT_RICH_FACE} Optimization is not the next phase.`
      : seek.seek);
  const block = formatOeActionBlock(stage, {
    liveAsk: askLine,
    yellowLabel: yellow.label,
    promoted,
    intent,
    stay: Boolean(yellow.stay),
  });
  const drives =
    intent === "steer"
      ? stage !== "quiet"
      : intent === "approve_path" &&
        approve.ready &&
        (stage === "detail" || stage === "quiet");
  const optionPanel = extractRow?.panelId || gpsPanelId;
  const options = buildOeDecisionOptions(
    {
      pathwayId: optionPanel,
      buttonLabel: optionPanel
        ? yellow.stay && !extractRow
          ? yellow.label
          : doThisPathwayLabel(optionPanel)
        : String(yellow.label || "").trim(),
      direction: stage,
      intent,
      stay: Boolean(yellow.stay) && !extractRow,
    },
    {
      opened,
      approveReady: approve.ready,
      needDraft: approve.needDraft,
      typesReady: Number(partTypes) > 0 || promoted || patternGreen,
    },
  );

  const lines = [
    "CO-PILOT OE — staged directions to FIT",
    FINAL_CLARITY_FACE,
    OPPORTUNITY_ENGINEERING_FACE,
    ...block.lines,
    _opportunityCopy(stage, intent),
  ];
  if (intent === "extraction") {
    if (extractRow) {
      lines.push(extractRow.title, extractRow.evidence);
    } else if (extraction?.processed !== true) {
      lines.push(
        "Request reprocess first — extraction counts are not available until a dry run writes the artifacts.",
      );
    } else {
      lines.push(
        "On this reading, extraction artifacts are present — no named deficiency to count.",
      );
    }
  }
  if (fitNote) lines.push(fitNote);
  if (intent === "approve_path") {
    lines.push(
      approve.ready && (stage === "detail" || stage === "quiet")
        ? "Ready for Approve is a box to Withdraw — you still click Approve. Silence ≠ consent."
        : "Approve waits. Process + deliverables first — Chat never clicks Approve.",
    );
  } else if (intent === "options") {
    lines.push("Pick a box. Decide is Decision Space — Accept / Reject what holds the bid, with one reason. Vendor Links is in Menu after types exist. Approve is Withdraw only when ready.");
  }
  lines.push(drives ? `Driving: ${area.title} → ${doThisPathwayLabel(pathwayId)}` : `Look: ${askLine}`);
  lines.push(
    `Options: ${options.map((o) => o.kicker).join(" · ")}`,
  );
  lines.push(
    drives
      ? "Class: navigate — copilot moves the tab and panel. You Approve."
      : "Class: look — pick a box. take me there drives. You Approve.",
  );
  return {
    answer: lines.join("\n"),
    pathwayId,
    buttonLabel: pathwayId
      ? doThisPathwayLabel(pathwayId)
      : String(yellow.label || "").trim(),
    direction: stage,
    tabId: area.id,
    intent,
    class: "navigate",
    drive: drives,
    utterance: String(text || ""),
    promoted,
    seekRootId: extractRow?.id || seek.rootId,
    seek: askLine,
    options,
    approveReady: approve.ready,
    needDraft: Boolean(approve.needDraft),
    // VISIBLE_CLIMB_FACE: the move carries its waiting-signal id so the
    // ledger Trace (signal → root → depth) is whole, not root-only.
    signal: deriveOeMoveSignal({
      opened,
      processWaiting: processWait,
      approveReady: approve.ready,
      needDraft: Boolean(approve.needDraft),
      stage,
    }),
  };
}

/**
 * @param {HTMLElement|null|undefined} bodyEl
 * @param {ReturnType<typeof buildOeCopilotReply>} move
 * @param {{ document?: Document }} [opts]
 */
export function paintOeCopilotTurn(bodyEl, move, opts = {}) {
  if (!bodyEl || !move) return;
  const doc = opts.document || bodyEl.ownerDocument || document;
  bodyEl.textContent = "";
  const hue = oeStagingHue(move.direction);
  const card = doc.createElement("div");
  card.dataset.oeCopilotCard = "1";
  card.dataset.oeStaging = String(move.direction || "feed");
  card.dataset.oeTab = String(move.tabId || "");
  card.style.cssText = [
    "margin:0 0 10px",
    "padding:10px 12px",
    `border:1px solid ${hue.accent}`,
    `border-left:4px solid ${hue.accent}`,
    "border-radius:8px",
    `background:${hue.tint}`,
    "color:var(--lux-text,#e8eaed)",
    "font:13px/1.45 ui-sans-serif,system-ui,sans-serif",
  ].join(";");
  const face = doc.createElement("div");
  face.dataset.oeAsk = "1";
  face.style.cssText = "font-weight:700;margin:0 0 8px";
  face.textContent = String(move.seek || "Ask: staged direction");
  card.appendChild(face);
  paintOeDecisionOptions(card, move.options || [], {
    document: doc,
    stage: move.direction,
  });
  const details = doc.createElement("details");
  details.dataset.oeNotes = "1";
  details.style.cssText = "margin:10px 0 0;opacity:.92";
  const summary = doc.createElement("summary");
  summary.style.cssText = "cursor:pointer;font-size:var(--lux-fs-xs, 0.8rem);opacity:.85";
  summary.textContent = tr("Why this direction");
  const pre = doc.createElement("pre");
  pre.style.cssText = "margin:8px 0 0;white-space:pre-wrap;font:inherit;font-weight:600";
  pre.textContent = move.answer;
  details.append(summary, pre);
  card.appendChild(details);
  paintOeClimbLedger(
    card,
    buildOeClimbLedger(opts.loopPack ?? seedOeClimbLedgerPack(), move, {
      failLine: opts.failLine,
    }),
    { document: doc },
  );
  bodyEl.appendChild(card);
  // Decide glance: fill the gate box with the real prepared count + inline
  // Accept rows (same propose-only run Vendor Links makes). Fail-open —
  // no fetch means the box keeps its honest default face.
  if (opts.skipDecideGlance !== true) {
    attachOeDecideGlance(card, {
      document: doc,
      prefix:
        opts.prefix !== undefined
          ? opts.prefix
          : prefixFromBidContext(_read(opts.bidContextStore || _bidContext)),
      fetchGlance: opts.fetchDecideGlance,
    });
  }
  if (opts.skipDrive) return;
  const driven = driveOeCopilotMove(move, {
    document: doc,
    eventBus: opts.eventBus,
    gatewayFetch: opts.gatewayFetch,
    fetchLoopContext: opts.fetchLoopContext,
  });
  return Promise.resolve(driven && driven.loop).then((result) => {
    if (!bodyEl.isConnected) return result;
    if (!result || !result.ok) {
      const liveCard = bodyEl.querySelector("[data-oe-copilot-card]");
      if (liveCard) {
        paintOeClimbLedger(
          liveCard,
          buildOeClimbLedger(result?.pack ?? seedOeClimbLedgerPack(), move, {
            failLine: result?.line || "OpenClaw re-read failed — nothing invented.",
          }),
          { document: doc },
        );
      }
      return result;
    }
    const next = buildOeCopilotReply(String(move.utterance || ""), {
      streams: result.streams,
      partTypes: result.partTypes,
      onmEvidence: opts.onmEvidence,
      climbFocus: opts.climbFocus,
    });
    const prev = `${move.direction}|${move.pathwayId}|${(move.options || []).map((o) => o.id).join(",")}|${move.seek}`;
    const now = `${next.direction}|${next.pathwayId}|${(next.options || []).map((o) => o.id).join(",")}|${next.seek}`;
    if (prev !== now) {
      paintOeCopilotTurn(bodyEl, next, {
        ...opts,
        skipDrive: true,
        loopPack: result.pack ?? null,
      });
    } else {
      const liveCard = bodyEl.querySelector("[data-oe-copilot-card]");
      if (liveCard) {
        paintOeClimbLedger(liveCard, buildOeClimbLedger(result.pack ?? seedOeClimbLedgerPack(), move), {
          document: doc,
        });
      }
    }
    if (doc.querySelector("[data-oe-copilot-hud]") && next.drive) {
      paintOeCopilotHud(doc, next, {
        loopLine: result.line,
        loopPack: result.pack ?? seedOeClimbLedgerPack(),
        eventBus: opts.eventBus,
      });
    }
    return result;
  }).catch(() => {
    /* OpenClaw follow is fail-open */
  });
}

export default {
  matchOeCopilot,
  oeCopilotIntent,
  buildOeCopilotReply,
  paintOeCopilotTurn,
  OE_COPILOT_CHIP,
};
