/**
 * Local chat turns that must win over the live LLM: live You-are-here +
 * Do this #1 (look-class), ingest doctor (scorecard deficiencies), SOS walk,
 * co-pilot OE (allied climb to FIT), then navigation commands, then product
 * how-to.
 */
import { answerProductQuestion, isGreeting, greetingReply } from "./product_help.js";
import {
  parseChatIntent,
  renderIntentAction,
  triggerCopilotTransformIfPanes,
  versionsLoadAsk,
  versionsLoadAskReply,
} from "./chat_actions.js";
import { pathwayButton, connectPathwayButton } from "./pathway_button.js";
import { activateWayfindingBid } from "./project_wayfinding.js";
import { pathwayLabelForPanelId } from "./runtime_plain_labels.js";
import { openSharePointAddFilesRoute } from "./sharepoint_add_files_route.js";
import { paintSignedInConnectionCheck } from "./chat_connection_check.js";
import {
  matchSosSignalWalk,
  sosSignalWalkReply,
  paintSosSignalWalkTurn,
} from "./sos_signal_chat.js";
import {
  matchOeCopilot,
  buildOeCopilotReply,
  paintOeCopilotTurn,
} from "./oe_copilot.js";
import {
  matchLiveStateAsk,
  buildLiveStateReply,
  paintLiveStateTurn,
} from "./chat_live_state.js";
import {
  matchIngestDoctorAsk,
  buildIngestDoctorReply,
  paintIngestDoctorTurn,
} from "./chat_ingest_doctor.js";
import {
  matchEvidenceAsk,
  buildEvidenceDoctorReply,
} from "./chat_evidence_doctor.js";
import {
  matchGenerationAsk,
  buildGenerationDoctorReply,
} from "./chat_generation_doctor.js";
import {
  matchXeokitRuntimeAsk,
  buildXeokitRuntimeReply,
} from "./xeokit_runtime_face.js";
import { matchCatchAsk, buildCatchReply } from "./event_catch_face.js";
import {
  matchCircuitBindAsk,
  buildCircuitBindReply,
} from "./chat_circuit_bind_doctor.js";
import {
  matchDecisionZeroWriteAsk,
  buildDecisionZeroWriteReply,
} from "./decision_space_zero_write_ask.js";
import {
  matchMaterialAsk,
  buildMaterialDoctorReply,
} from "./chat_material_doctor.js";
import {
  matchPrecedentAsk,
  buildPrecedentDoctorReply,
} from "./chat_precedent_doctor.js";
import {
  matchFrictionAsk,
  buildFrictionDoctorReply,
} from "./chat_friction_doctor.js";
import {
  matchReturnLaneAsk,
  buildReturnLaneReply,
} from "./sharepoint_return_ask.js";
import {
  matchWorkspaceAsk,
  buildWorkspaceDoctorReply,
} from "./chat_workspace_doctor.js";
import {
  matchPathAsk,
  buildPathDoctorReply,
} from "./chat_path_doctor.js";
import {
  matchClimbAsk,
  buildClimbDoctorReply,
  matchVerdictAsk,
  buildVerdictDoctorReply,
} from "./chat_climb_doctor.js";
import {
  matchCommandScheduleAsk,
  buildCommandScheduleDoctorReply,
} from "./chat_command_schedule_doctor.js";
import { noteFriction } from "./friction_evidence.js";
import { recordChatTurn } from "./climb_evidence.js";
import {
  matchDryRunAsk,
  buildDryRunReply,
  paintDryRunTurn,
} from "./chat_dry_run.js";
import {
  matchReprocessAsk,
  buildReprocessReply,
  paintReprocessTurn,
} from "./chat_reprocess.js";
import { paintTraceChatLink } from "./traceability_face.js";

/** How-to answers that need a click — one primary panel (two for get_started). */
export const HOWTO_PATHWAYS = Object.freeze({
  ingest: Object.freeze(["bid_upload"]),
  versions: Object.freeze(["versions"]),
  decide: Object.freeze(["vendor_links"]),
  deliverables: Object.freeze(["withdraw"]),
  reuse: Object.freeze(["components"]),
  get_started: Object.freeze(["bid_upload", "loop_monitor"]),
  stage_areas: Object.freeze(["manufacturing"]),
  parts_bank_deposit: Object.freeze(["components"]),
  generation_staging: Object.freeze(["outputs"]),
  rcd: Object.freeze(["rcd"]),
  chat_doctors: Object.freeze(["chat"]),
  // Panic / first-contact mouths — already in Chat; do not offer Open Chat.
  menu: Object.freeze(["help", "bid_upload"]),
  greeting: Object.freeze(["versions", "bid_upload"]),
  next_action: Object.freeze(["loop_monitor"]),
  versions_load: Object.freeze(["versions"]),
  promote_formations: Object.freeze(["loop_monitor"]),
  cpc_retired: Object.freeze(["manufacturing"]),
  org_climb_talk: Object.freeze(["help"]),
  aa_seat: Object.freeze(["help"]),
  invite_other_org: Object.freeze(["bid_upload", "help"]),
  live_board: Object.freeze(["live_board"]),
  manual: Object.freeze(["help"]),
  fff_offsite_scope: Object.freeze(["help"]),
  connect: Object.freeze(["help", "versions"]),
  access_token: Object.freeze(["help"]),
  multi_project: Object.freeze(["versions"]),
  outputs_drawer: Object.freeze(["outputs"]),
  osm: Object.freeze(["manufacturing"]),
  opportunity_engineering: Object.freeze(["manufacturing"]),
  ingest_contract: Object.freeze(["bid_upload", "versions"]),
  use_case: Object.freeze(["manufacturing"]),
  sos: Object.freeze(["loop_monitor", "help"]),
  fff_name_vs_modality: Object.freeze(["loop_monitor"]),
  odoo_outside: Object.freeze(["procurement"]),
  pascal: Object.freeze(["loop_monitor"]),
  continuous_runtime: Object.freeze(["manufacturing"]),
  premium_llm: Object.freeze(["help"]),
  api_tap_points: Object.freeze(["help"]),
});

/**
 * @param {string} text
 * @returns {{ kind: "here", reply: object } | { kind: "ingest", reply: object } | { kind: "sos", walk: object } | { kind: "oe", move: object } | { kind: "howto", hit: object } | { kind: "nav", intent: object } | { kind: "llm" }}
 */
export function resolveLocalChatTurn(text) {
  if (matchLiveStateAsk(text)) {
    recordChatTurn("sos");
    return { kind: "here", reply: buildLiveStateReply({ text }) }; // the ask rides along (stale-map asks read it)
  }
  if (matchIngestDoctorAsk(text)) {
    recordChatTurn("sos");
    return { kind: "ingest", reply: buildIngestDoctorReply() };
  }
  if (matchEvidenceAsk(text)) {
    recordChatTurn("sos");
    // Same card painter as the ingest doctor — look only, never auto-opens.
    return { kind: "ingest", reply: buildEvidenceDoctorReply() };
  }
  if (matchGenerationAsk(text)) {
    recordChatTurn("sos");
    // "What did this bid generate?" — look only, pathway to Outputs.
    return { kind: "ingest", reply: buildGenerationDoctorReply() };
  }
  if (matchXeokitRuntimeAsk(text)) {
    recordChatTurn("sos");
    // Remaining slack on the canvas — look only, pathway to Platform Command.
    return { kind: "ingest", reply: buildXeokitRuntimeReply() };
  }
  if (matchCatchAsk(text)) {
    recordChatTurn("sos");
    return { kind: "ingest", reply: buildCatchReply() };
  }
  if (matchCircuitBindAsk(text)) {
    recordChatTurn("sos");
    return { kind: "ingest", reply: buildCircuitBindReply() };
  }
  if (matchDecisionZeroWriteAsk(text)) {
    recordChatTurn("sos");
    // "Bakit need Approve pagbukas?" — camera / a detail does not write DS.
    return { kind: "ingest", reply: buildDecisionZeroWriteReply() };
  }
  if (matchMaterialAsk(text)) {
    recordChatTurn("sos");
    // "What material evidence landed?" — family glance, look only.
    return { kind: "ingest", reply: buildMaterialDoctorReply() };
  }
  if (matchPrecedentAsk(text)) {
    recordChatTurn("sos");
    // "What precedent do we have?" — corpus glance, look only.
    return { kind: "ingest", reply: buildPrecedentDoctorReply() };
  }
  if (matchFrictionAsk(text)) {
    recordChatTurn("sos");
    // "Where do operators get lost?" — aggregate friction glance, look only.
    return { kind: "ingest", reply: buildFrictionDoctorReply() };
  }
  if (matchReturnLaneAsk(text)) {
    recordChatTurn("sos");
    // "Bakit hindi clickable ang Return?" — same status cache as Withdraw.
    return { kind: "ingest", reply: buildReturnLaneReply() };
  }
  if (matchWorkspaceAsk(text)) {
    recordChatTurn("sos");
    // "Why won't SharePoint open?" — live evidence (sign-in + last recorded
    // attempt), not the static recipe. Look only.
    return { kind: "ingest", reply: buildWorkspaceDoctorReply() };
  }
  if (matchPathAsk(text)) {
    recordChatTurn("sos");
    // "Show me the path" — the visible-climb itinerary, computed locally.
    // Zero tokens; never hits the paid LLM (field: 402 wall on path asks).
    return { kind: "ingest", reply: buildPathDoctorReply() };
  }
  if (matchClimbAsk(text)) {
    recordChatTurn("sos");
    // "Why is the board blank / stuck?" — the constant-climb glance, local.
    return { kind: "ingest", reply: buildClimbDoctorReply() };
  }
  if (matchVerdictAsk(text)) {
    recordChatTurn("sos");
    // "What does staged mean / who decided fail / why is RCD approved?" —
    // the board's own words, answered from the sealed faces. Routed BEFORE
    // nav/how-to so `decided`⊃`decide` and `rcd` can never steal the ask
    // into a generic essay (field feedback 2026-08-27).
    return { kind: "ingest", reply: buildVerdictDoctorReply(text) };
  }
  if (matchCommandScheduleAsk(text)) {
    recordChatTurn("sos");
    // Issued authorization · reuse · bought — Command glance only.
    return { kind: "ingest", reply: buildCommandScheduleDoctorReply() };
  }
  if (matchSosSignalWalk(text)) {
    recordChatTurn("sos");
    return { kind: "sos", walk: sosSignalWalkReply() };
  }
  if (matchOeCopilot(text)) {
    recordChatTurn("oe");
    return { kind: "oe", move: buildOeCopilotReply(text) };
  }
  if (matchDryRunAsk(text)) {
    recordChatTurn("sos");
    return { kind: "dryrun", reply: buildDryRunReply() };
  }
  if (matchReprocessAsk(text)) {
    recordChatTurn("sos");
    return { kind: "reprocess", reply: buildReprocessReply() };
  }
  // Imperative "open X" still navigates. How-to ("how do I use SharePoint?")
  // has no nav intent and falls through to the local KB — including when Chat
  // is connected, so the live model cannot replace it with tab-only help.
  const intent = parseChatIntent(text);
  if (intent) {
    return { kind: "nav", intent };
  }
  // Before the how-to catalogue. "connection" contains "connect", so the
  // sign-in topic would answer this Versions error with sign-in steps.
  if (versionsLoadAsk(text)) {
    return {
      kind: "howto",
      hit: {
        matched: true,
        id: "versions_load",
        answer: versionsLoadAskReply(),
      },
    };
  }
  const hit = answerProductQuestion(text);
  if (hit && hit.matched) {
    return { kind: "howto", hit };
  }
  // "hello" must never spend a token (audit 2026-08-27: isGreeting existed
  // but was never wired into dispatch — greetings hit the paid LLM).
  if (isGreeting(text)) {
    return {
      kind: "howto",
      hit: { matched: true, id: "greeting", answer: greetingReply() },
    };
  }
  recordChatTurn("unmatched");
  // Friction evidence: an ask no local doctor answered — aggregate count only.
  noteFriction("chat_fallback");
  // Vocabulary-gap bucket (sealed list, never the asked text): the summary
  // can now say WHICH families of asks fall through, not just how many.
  noteFriction(`chat_gap:${_gapBucket(text)}`);
  return { kind: "llm" };
}

/** Sealed gap buckets — coarse ask families, never free text (privacy fence). */
export function _gapBucket(text) {
  const t = String(text || "").toLowerCase();
  if (/rcd/.test(t)) return "rcd";
  if (/gate|release/.test(t)) return "gate";
  if (/staged|◌|pass|fail|warning|palya|babala|pasado/.test(t)) return "verdict";
  if (/tier/.test(t)) return "tier";
  if (/upload|pumasok|maka-?upload/.test(t)) return "upload";
  if (/bakit|ano|sino|paano|saan/.test(t)) return "taglish";
  if (/why|what|who|how|where/.test(t)) return "question";
  return "other";
}

function _publishFallback(topic, payload) {
  try {
    if (typeof window !== "undefined") window.eventBus?.publish?.(topic, payload);
  } catch {
    /* best-effort */
  }
}

// NS-196: the go-to resolver lives in chat_goto.js, loaded on demand so the
// entry chunk does not carry it. chat_goto.js registers itself here on load;
// until then _chatGoto is null and the send path below skips go-to entirely
// (the opt-in is off by default, so gotoMode is never set either).
let _chatGoto = null;

export function setChatGotoModule(mod) {
  _chatGoto = mod;
}

/**
 * Handle a local turn (mutates history + transcript). Returns true when the
 * caller should skip the gateway.
 *
 * @param {object} args
 * @returns {boolean}
 */
export function tryHandleLocalChatTurn({
  text,
  inputEl,
  history,
  transcriptEl,
  renderTurn,
  document: doc,
  historyLimit = 24,
  redact = (s) => s,
  publish,
} = {}) {
  // NS-196 round 1 (11-09 audit B2): Ctrl/⌘+K go-to mode — the send reads gotoMode
  // and resolves the text as a destination address, never an LLM ask. Off (the
  // default) nothing here runs and gotoMode is never set.
  if (_chatGoto?.chatGotoEnabled() && inputEl?.dataset?.gotoMode === "true") {
    delete inputEl.dataset.gotoMode;
    const dest = _chatGoto.resolveChatGoto(text);
    if (dest) {
      if (inputEl) inputEl.value = "";
      const um = { role: "user", content: redact(text) };
      history.push(um);
      renderTurn(transcriptEl, um);
      const actionTurn = renderTurn(transcriptEl, { role: "assistant", content: "" });
      const body = actionTurn && actionTurn.querySelector
        ? actionTurn.querySelector(".llm-turn-body")
        : null;
      // H6 NS-196: a real sentence per destination, never the button label as a noun.
      const sentence = _chatGoto.chatGotoSentence
        ? _chatGoto.chatGotoSentence(dest.id)
        : `Opened ${pathwayLabelForPanelId(dest.id) || dest.id}.`;
      if (body) body.textContent = sentence;
      history.push({ role: "assistant", content: sentence });
      try {
        (publish || _publishFallback)("request:open_panel", { id: dest.id, source: "chat_goto" });
      } catch {
        /* the address still changed */
      }
      if (history.length > historyLimit) {
        history.splice(0, history.length - historyLimit);
      }
      return true;
    }
  }

  const local = resolveLocalChatTurn(text);
  if (local.kind === "llm") return false;

  void triggerCopilotTransformIfPanes(text, { document: doc, publish });

  if (inputEl) inputEl.value = "";
  const um = { role: "user", content: redact(text) };
  history.push(um);
  renderTurn(transcriptEl, um);
  const actionTurn = renderTurn(transcriptEl, { role: "assistant", content: "" });
  const body = actionTurn && actionTurn.querySelector
    ? actionTurn.querySelector(".llm-turn-body")
    : null;

  if (local.kind === "here") {
    paintLiveStateTurn(body, local.reply, { document: doc });
    if (body && local.reply.traceLink) paintTraceChatLink(body, { document: doc });
    history.push({ role: "assistant", content: local.reply.answer });
  } else if (local.kind === "ingest") {
    paintIngestDoctorTurn(body, local.reply, { document: doc });
    history.push({ role: "assistant", content: local.reply.answer });
  } else if (local.kind === "sos") {
    paintSosSignalWalkTurn(body, local.walk, { document: doc });
    history.push({ role: "assistant", content: local.walk.answer });
  } else if (local.kind === "oe") {
    paintOeCopilotTurn(body, local.move, { document: doc });
    history.push({ role: "assistant", content: local.move.answer });
  } else if (local.kind === "dryrun") {
    paintDryRunTurn(body, local.reply, { document: doc });
    history.push({ role: "assistant", content: local.reply.answer });
  } else if (local.kind === "reprocess") {
    paintReprocessTurn(body, local.reply, { document: doc });
    history.push({ role: "assistant", content: local.reply.answer });
  } else if (local.kind === "howto") {
    const signedInCheck =
      local.hit.id === "connect" && body ? paintSignedInConnectionCheck(body, { document: doc }) : null;
    if (body) {
      if (!signedInCheck) body.textContent = local.hit.answer;
      if (local.hit.id === "workspace" && doc) {
        const row = doc.createElement("div");
        row.setAttribute("data-sharepoint-howto-open", "1");
        row.style.marginTop = "8px";
        row.appendChild(
          pathwayButton("Open From SharePoint →", { id: "bid_upload" }, { document: doc }),
        );
        row.addEventListener("click", () => openSharePointAddFilesRoute(doc));
        body.appendChild(row);
      } else if (doc && HOWTO_PATHWAYS[local.hit.id]) {
        const row = doc.createElement("div");
        row.setAttribute("data-howto-pathways", local.hit.id);
        row.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-top:8px";
        for (const id of HOWTO_PATHWAYS[local.hit.id]) {
          row.appendChild(
            pathwayButton(pathwayLabelForPanelId(id), { id }, { document: doc }),
          );
        }
        // Connect / token asks: Sign in (or Chat settings) — not Open Chat again.
        if ((local.hit.id === "connect" && !signedInCheck) || local.hit.id === "access_token") {
          row.appendChild(connectPathwayButton({ document: doc, primary: false }));
        }
        body.appendChild(row);
      }
    }
    history.push({ role: "assistant", content: local.hit.answer });
  } else {
    renderIntentAction(body, local.intent, { document: doc, publish });
    try {
      if (local.intent.wayfinding) {
        activateWayfindingBid(local.intent.wayfinding, { publish: publish || _publishFallback });
      } else if (local.intent.id === "bid_upload" && /sharepoint/i.test(local.intent.matched || "")) {
        openSharePointAddFilesRoute(doc);
      } else {
        (publish || _publishFallback)("request:open_panel", {
          ...local.intent.payload,
          source: "chat_command",
        });
      }
    } catch {
      /* button in the turn still works */
    }
    history.push({ role: "assistant", content: `Opened ${local.intent.id}.` });
  }

  if (history.length > historyLimit) {
    history.splice(0, history.length - historyLimit);
  }
  return true;
}

export default { resolveLocalChatTurn, tryHandleLocalChatTurn };
