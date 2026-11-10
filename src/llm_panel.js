/**
 * Luxon xeokit LLM control panel.
 *
 * A framework-free chat panel mounted inside the xeokit viewer. Acts as a thin
 * client for an OpenAI-compatible Chat Completions endpoint exposed by the
 * OpenClaw gateway (see app/docs/XEOKIT_LLM_PANEL.md and app/mcp/openclaw-tool-sketch.md).
 *
 * Design constraints (read before changing):
 *
 *   1. The panel never stores secrets in localStorage. The bearer token and
 *      gateway URL live in sessionStorage so they are wiped on tab close. This
 *      is non-negotiable: the viewer is a static asset and any persisted token
 *      becomes long-lived in shared browsers.
 *   2. The panel never embeds a token at build time. Operators paste the
 *      gateway URL + bearer at runtime via the settings popover.
 *   3. When no gateway is configured the panel runs in MOCK mode and returns
 *      canned responses. This means the viewer remains useful for local dev
 *      and demos before any droplet exists.
 *   4. The panel does not (yet) execute tool calls or write back to Luxon
 *      state. It is a read/QA gateway: it reads readiness JSON, BOQ proposals,
 *      and the picked entity, and it surfaces operator notes for later
 *      reconciliation. Write-back is deferred until OpenClaw exposes a write
 *      API (see openclaw-tool-sketch.md "PDF -> BOQ proposal extraction").
 */

import {
  DEFAULT_MODEL,
  STORAGE_KEY_MODEL,
  STORAGE_KEY_TOKEN,
  getGatewayConfig,
  guessGatewayUrl,
  notifySettingsChanged,
  onSettingsChange,
  readSetting,
  resolveGatewayAuth,
} from "./gateway_settings.js";
import { connectStatusLine } from "./connect_copy.js";
import { buildSettingsForm } from "./chat_settings_form.js";
import { friendlyErrorLine } from "./error_messages.js";
import { tr } from "./i18n.js";
import { offlineReply } from "./product_help.js";
import { assistantDisconnectState } from "./gateway_connect_reason.js";
import { callGateway } from "./chat_gateway_client.js";
import {
  fetchChatTools,
  fetchDocumentControlSummary,
  postViewerFeedback,
  postViewerNote,
} from "./llm_panel_gateway.js";
import { makeChatRetryHandler, paintChatFailureTurn } from "./chat_fail_ux.js";
import { paintChatReplyTurn } from "./chat_offline_paint.js";
import { tryHandleLocalChatTurn } from "./chat_local_turn.js";
import { optInOn } from "./lib/opt_in.js";
import { matchDryRunAsk } from "./chat_dry_run.js";
import { shouldUseCompassToolLoop } from "./chat/bid_question.js";
import { mountSosComfortChips } from "./sos_signal_chat.js";
import {
  fetchReadinessSummary,
  fetchProposalSummary,
  fetchScopeReviewSummary,
} from "./llm_context_summaries.js";
import { fetchRuntimeObjective } from "./runtime_objective_client.js";
import { runtimeObjective as runtimeObjectiveStore } from "./state/stores.js";
import { readLiveCadenceState, axoCadenceLlmLine } from "./coach/axonometric_cadence_guidance.js";
import { CHAT_EMPTY_PLACEHOLDER } from "./oe_utterance_coach.js";
import { CHAT_NEXT_LABEL, glossChatHouseNouns, wireChatLiteracy } from "./chat_literacy_face.js";

const HISTORY_TURN_LIMIT = 24;

const SYSTEM_PROMPT_PREFIX = `You are the AEP AI assistant. \
You help with SharePoint ingest (Add Files → From SharePoint: the operator's Microsoft / MDCC email libraries, pin, bind, Pull) \
and with an AEP AI publish run: BOQ rows, scope matrix, PDF -> BOQ proposals, readiness gates, and the selected IFC element. \
You answer concisely. When uncertain, say so and suggest the next check. \
Never claim to have written or modified files - the viewer is read-only.`;

/** @typedef {{ role: "user" | "assistant" | "system", content: string }} ChatMessage */

function createElement(tag, props = {}, children = []) {
  const el = document.createElement(tag);
  Object.assign(el, props);
  for (const c of children) {
    if (c == null) continue;
    el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return el;
}

/**
 * Strip values that look like a token from a string. Defensive only - we still
 * try not to embed tokens in messages, but this catches accidental paste.
 * @param {string} s
 */
function redactTokens(s) {
  return s
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/g, "Bearer <redacted>")
    .replace(/sk-[A-Za-z0-9]{8,}/g, "sk-<redacted>")
    .replace(/[A-Za-z0-9]{32,}/g, (m) => (m.length >= 40 ? "<long-token-redacted>" : m));
}

/**
 * Format a manifest-derived context block injected into the system prompt.
 * Keep this short - LLMs choke on huge prompts and operators pay for the tokens.
 * @param {object} ctx
 */
function formatContextBlock(ctx) {
  const lines = ["", "Run context (auto-attached, read-only):"];
  if (ctx.computeRunId) lines.push(`- compute_run_id: ${ctx.computeRunId}`);
  if (ctx.spacesKeyPrefix) lines.push(`- spaces_key_prefix: ${ctx.spacesKeyPrefix}`);
  if (ctx.xktUrl) lines.push(`- xkt_url: ${ctx.xktUrl}`);
  if (ctx.pickedEntityId) {
    lines.push(
      `- picked_entity: id=${ctx.pickedEntityId}` +
        (ctx.pickedEntityGlobalId ? ` ifc_global_id=${ctx.pickedEntityGlobalId}` : "") +
        (ctx.pickedEntityName ? ` name=${ctx.pickedEntityName}` : "") +
        (ctx.pickedControllingDrawing ? ` drawing=${ctx.pickedControllingDrawing}` : ""),
    );
  }
  if (ctx.readinessSummary) {
    lines.push(`- readiness_status: ${ctx.readinessSummary}`);
  }
  if (ctx.proposalSummary) {
    lines.push(`- pdf_boq_proposals: ${ctx.proposalSummary}`);
  }
  if (ctx.scopeReviewSummary) {
    lines.push(`- scope_review_queue: ${ctx.scopeReviewSummary}`);
  }
  if (ctx.sceneContractSummary && typeof ctx.sceneContractSummary === "object") {
    const sc = ctx.sceneContractSummary;
    lines.push(
      `- scene_contract: status=${sc.status || "warning"}, coverage=${sc.sceneCoveragePercent || 0}%, support=${sc.supportGroupCoveragePercent || 0}%`,
    );
  }
  if (ctx.workspaceSessionSummary && typeof ctx.workspaceSessionSummary === "object") {
    const ws = ctx.workspaceSessionSummary;
    lines.push(
      `- workspace_session: mode=${ws.mode || "single_project"}, inherited_scenes=${ws.inheritedScenesCount || 0}, threads=${ws.activeAgentThreads || 0}`,
    );
  }
  if (ctx.orchestratorSummary && typeof ctx.orchestratorSummary === "object") {
    const orc = ctx.orchestratorSummary;
    lines.push(
      `- orchestrator: status=${orc.status || "warning"}, release_gate=${orc.releaseGateStatus || "warning"}, override_required=${Boolean(orc.humanOverrideRequired)}`,
    );
  }
  if (ctx.axoCadenceLine) lines.push(`- ${ctx.axoCadenceLine}`);
  return lines.join("\n");
}

/**
 * Render a single chat turn into the transcript element.
 * @param {HTMLElement} transcriptEl
 * @param {ChatMessage} msg
 */
function renderTurn(transcriptEl, msg) {
  const wrap = createElement("div", { className: `llm-turn llm-turn-${msg.role}` });
  const label = createElement("div", {
    className: "llm-turn-label",
    textContent: msg.role === "user" ? "you" : msg.role === "assistant" ? "assistant" : "system",
  });
  const body = createElement("div", { className: "llm-turn-body" });
  body.textContent = msg.content;
  wrap.appendChild(label);
  wrap.appendChild(body);
  transcriptEl.appendChild(wrap);
  transcriptEl.scrollTop = transcriptEl.scrollHeight;
  return wrap;
}

/**
 * Compose the ``luxon_context`` envelope from the viewer's getContext() output
 * + a (best-effort) document_control summary fetched from the gateway.
 * Shape matches PRD §9.3 exactly so the gateway's system-prompt builder can
 * consume it without per-field gymnastics.
 */
async function buildLuxonContextEnvelope(ctx, gatewayUrl, authorization) {
  if (!ctx || typeof ctx !== "object") return null;
  const docSummary = gatewayUrl && authorization
    ? await fetchDocumentControlSummary(
        gatewayUrl,
        authorization,
        ctx.spacesKeyPrefixForApi || ctx.spacesKeyPrefix || "",
      )
    : null;
  // CER-P2/P4: fuse the published readiness into a *live* runtime objective so
  // the in-app workflow director (gateway system prompt) grounds its "how are
  // we doing / what next" answers in the current score + ranked human-gated
  // directions. Best-effort + cached by URL; null → the director block renders
  // "no objective in this snapshot" (fail-open, never blocks chat).
  // Prefer the live store (kept fresh by the header's per-bid fetch and the
  // gateway's runtime_objective_changed SSE push) so chat + the objective
  // widget always agree; fall back to a direct (cached) fetch on a cold turn.
  const runtimeObjective =
    (runtimeObjectiveStore && typeof runtimeObjectiveStore.get === "function"
      ? runtimeObjectiveStore.get()
      : null) ||
    (ctx.readinessJsonUrl ? await fetchRuntimeObjective(ctx.readinessJsonUrl) : null);
  return {
    computeRunId: ctx.computeRunId || "",
    spacesKeyPrefix: ctx.spacesKeyPrefix || "",
    publishedAtUtc: ctx.publishedAtUtc || "",
    scenes: Array.isArray(ctx.scenes) ? ctx.scenes : [],
    commercialPackages: Array.isArray(ctx.commercialPackages)
      ? ctx.commercialPackages
      : [],
    pickedEntity: {
      id: ctx.pickedEntityId || "",
      name: ctx.pickedEntityName || "",
      globalId: ctx.pickedEntityGlobalId || "",
      controllingDrawing: ctx.pickedControllingDrawing || "",
    },
    documentControlSummary: docSummary || {
      totalDocuments: 0,
      current: 0,
      superseded: 0,
      singleton: 0,
      needsReview: 0,
      topSupersededGroups: [],
    },
    boqSummary:
      ctx.boqSummary && typeof ctx.boqSummary === "object"
        ? ctx.boqSummary
        : { totalLines: 0, linesWithIfcMatch: 0, linesWithoutIfcMatch: 0 },
    sceneContractSummary:
      ctx.sceneContractSummary && typeof ctx.sceneContractSummary === "object"
        ? ctx.sceneContractSummary
        : {
            status: "warning",
            expectedIfcCoordinationScenes: 0,
            sceneCoveragePercent: 0,
            supportGroupCoveragePercent: 0,
            notes: "",
          },
    workspaceSessionSummary:
      ctx.workspaceSessionSummary && typeof ctx.workspaceSessionSummary === "object"
        ? ctx.workspaceSessionSummary
        : {
            mode: "single_project",
            projectSessionId: "",
            collaborationLanes: [],
            sourceProjects: [],
            inheritedScenesCount: 0,
            inheritedAssembliesCount: 0,
            inheritedProcurementHintsCount: 0,
            activeAgentThreads: 0,
            status: "warning",
          },
    orchestratorSummary:
      ctx.orchestratorSummary && typeof ctx.orchestratorSummary === "object"
        ? ctx.orchestratorSummary
        : {
            status: "warning",
            waveGateStatus: "warning",
            releaseGateStatus: "warning",
            humanOverrideRequired: false,
            manufacturingRunId: "",
            identityAccessModelStatus: "warning",
            workspaceSessionModelStatus: "warning",
            semanticIngestModelStatus: "warning",
            fabricationSceneModelStatus: "warning",
            procurementIntelligenceModelStatus: "warning",
            agentOrchestrationModelStatus: "warning",
            lanes: [],
            notes: "",
          },
    projectRunTrayQuality: Array.isArray(ctx.projectRunTrayQuality)
      ? ctx.projectRunTrayQuality.slice(0, 8)
      : [],
    // PRD §21.5 C-7: costing-reference slot. Optional; when costing is
    // not configured for the publish the slot still ships as an empty
    // skeleton so the system prompt builder has stable keys.
    costingSummary:
      ctx.costingSummary && typeof ctx.costingSummary === "object"
        ? ctx.costingSummary
        : {
            totalBoqLines: 0,
            matchedLines: 0,
            coverage: 0,
            byMethod: {},
            topMaterialsWithHints: [],
            topMaterialsWithoutHints: [],
          },
    runtimeObjective,
  };
}

// The "not connected" reply — including the always-available product guide —
// lives in ./product_help.js (offlineReply). Extracted there so the assistant
// can answer "how do I use the platform?" precisely even offline, and unit
// tested without the DOM.

// CSV/JSON context summaries (readiness, PDF→BOQ proposals, scope review queue)
// live in ./llm_context_summaries.js — extracted so this frozen god-file can
// host the conversational operating layer without breaching its line budget.

/**
 * AE-D6 — chat tool registry (read-only).
 *
 * The gateway exposes a small set of read-only tool *definitions* at
 * ``GET /v1/chat/tools``. The panel registers them locally so a future
 * chat-orchestrator can ask for them without re-fetching, and so we can
 * render them in the Settings popover ("which tools the assistant can call").
 *
 * Strict invariant: every tool must have ``metadata.write === false``. Any
 * tool that fails the check is dropped from the registry and surfaced as a
 * console warning -- the viewer never silently accepts a write tool.
 */
const _chatToolRegistry = {
  /** @type {Array<object>} */ tools: [],
  loadedAt: 0,
  source: "",
};

export function getRegisteredChatTools() {
  return [..._chatToolRegistry.tools];
}

export function _resetChatToolRegistryForTests() {
  _chatToolRegistry.tools = [];
  _chatToolRegistry.loadedAt = 0;
  _chatToolRegistry.source = "";
}

/**
 * Register chat tools fetched from the gateway. Returns the count of tools
 * accepted (write tools are rejected and counted in `rejected`).
 *
 * @param {object} payload  Response body from `GET /v1/chat/tools`.
 * @returns {{accepted: number, rejected: number}}
 */
export function registerChatTools(payload) {
  if (!payload || !Array.isArray(payload.tools)) {
    return { accepted: 0, rejected: 0 };
  }
  let accepted = 0;
  let rejected = 0;
  const safe = [];
  for (const t of payload.tools) {
    const meta = (t && t.metadata) || {};
    if (meta.write === true) {
      rejected += 1;
      try {
        // eslint-disable-next-line no-console
        console.warn(
          "[luxon-llm] dropping write-enabled chat tool",
          t && t.function && t.function.name,
        );
      } catch {
        /* ignore */
      }
      continue;
    }
    safe.push(t);
    accepted += 1;
  }
  _chatToolRegistry.tools = safe;
  _chatToolRegistry.loadedAt = Date.now();
  _chatToolRegistry.source = "gateway";
  return { accepted, rejected };
}

/**
 * Mount the LLM control panel.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl   Container element (already styled in index.html)
 * @param {HTMLButtonElement} opts.toggleBtn
 * @param {() => Promise<object>} opts.getContext  Returns the latest context (manifest, picked entity, etc.)
 */
// NS-196 round 1 (11-09 audit B2): the Ctrl/⌘+K go-to shortcut binds once per page,
// only when the viewer opt-in (chatGotoEnabled, default off) is on.
let _gotoShortcutBound = false;
export function _resetChatGotoShortcutForTests() {
  _gotoShortcutBound = false;
}

// NS-196: the go-to module only loads when the feature is on. The opt-in
// check is the shared parser (opt_in.js) so there is one definition of "on";
// the full resolver lives in chat_goto.js.
function _chatGotoOptIn() {
  return optInOn("chat_goto");
}

export function mountLLMPanel({ panelEl, toggleBtn, getContext }) {
  /** @type {ChatMessage[]} */
  const history = [];

  const transcriptEl = createElement("div", {
    className: "llm-transcript",
    role: "log",
    ariaLive: "polite",
  });

  const inputEl = createElement("textarea", {
    className: "llm-input",
    placeholder: tr(CHAT_EMPTY_PLACEHOLDER),
    rows: 3,
  });

  const sendBtn = createElement("button", {
    type: "button",
    className: "llm-send",
    textContent: tr(CHAT_NEXT_LABEL),
  });

  const settingsBtn = createElement("button", {
    type: "button",
    className: "llm-settings-btn",
    textContent: "Settings",
    title: "Connect to the AI service (access token is kept only for this browser tab)",
  });

  const clearBtn = createElement("button", {
    type: "button",
    className: "llm-clear-btn",
    textContent: "Clear chat",
    title: "Clear the chat history below (does not disconnect)",
  });

  const saveNoteBtn = createElement("button", {
    type: "button",
    className: "llm-save-note-btn",
    textContent: "Save note",
    title: "Append a viewer note to viewer_notes.jsonl for this run (L4 egress)",
  });

  // AE-D7 / G4 -- "Send feedback" surfaces the egress feedback endpoint so
  // any authenticated viewer can post their current pick + manifest URL +
  // a free-text message to viewer_feedback.jsonl. Distinct from "Save note"
  // because feedback is the AE-D7 closed-loop input (rate + size capped on
  // the gateway); notes remain a lighter operator log.
  const sendFeedbackBtn = createElement("button", {
    type: "button",
    className: "llm-send-feedback-btn",
    textContent: "Send feedback",
    title: "Post current pick + manifest URL to viewer_feedback.jsonl (AE-D7)",
  });

  const statusEl = createElement("div", { className: "llm-status" });

  const quickActionsEl = createElement("div", { className: "llm-quick-actions" });
  // PRD §11.2 canonical query set (Q1..Q7). Each prompt should be answerable
  // from the grounded snapshot alone (document_control summary + scenes +
  // packages + picked entity). The system message in the gateway enforces
  // citation tokens, so the rendered answers come back with [doc:...] etc.
  // Quick-action buttons. Each one prefills the input with a question
  // the AI helper can answer from the loaded bid alone (no live web
  // lookup, no external knowledge). The wording is plain English on
  // purpose: a project manager should be able to read the button and
  // know what they're going to get.
  // Snapshot Qs stay below SOS comfort chips (mountSosComfortChips). Keep this
  // list short — stuck operators should hit What's next? first, not BOQ trivia.
  const QUICK_ACTIONS = [
    {
      label: "Which drawings have been replaced?",
      prompt:
        "Which drawings in this bid have been replaced by a newer revision? List the top ones and say which doc replaced which.",
    },
    {
      label: "What scenes are in this snapshot?",
      prompt:
        "What 3D model scenes are included in this snapshot? Give the name of each.",
    },
    {
      label: "Three-sentence snapshot summary",
      prompt:
        "Summarise the scope of this bid in three sentences. Mention the main scenes, the biggest commercial packages, and any drawings that were replaced.",
    },
  ];
  for (const qa of QUICK_ACTIONS) {
    const b = createElement("button", {
      type: "button",
      className: "llm-quick-btn",
      textContent: qa.label,
      title: qa.prompt,
    });
    b.addEventListener("click", () => {
      inputEl.value = qa.prompt;
      inputEl.focus();
    });
    quickActionsEl.appendChild(b);
  }

  const settingsForm = buildSettingsForm(() => {
    notifySettingsChanged();
    updateStatus();
  });

  // React to settings changes from elsewhere (e.g. bid upload panel) so the
  // status pill stays accurate without the user having to reopen Settings.
  onSettingsChange(() => updateStatus());

  const inputRow = createElement("div", { className: "llm-input-row" }, [inputEl, sendBtn]);
  const headerRow = createElement(
    "div",
    { className: "llm-header-row" },
    [
      createElement("h4", { textContent: tr("Arrive — this screen lets you ask about the named bid, not a bid") }),
      createElement("div", { className: "llm-header-buttons" }, [
        settingsBtn,
        saveNoteBtn,
        sendFeedbackBtn,
        clearBtn,
      ]),
    ],
  );

  panelEl.appendChild(headerRow);
  panelEl.appendChild(statusEl);
  panelEl.appendChild(settingsForm.element);
  panelEl.appendChild(quickActionsEl);
  panelEl.appendChild(transcriptEl);
  panelEl.appendChild(inputRow);
  wireChatLiteracy({ panelEl, sendBtn, document });

  function updateStatus() {
    const cfg = getGatewayConfig();
    const line = connectStatusLine(cfg);
    statusEl.textContent = line.text;
    statusEl.className =
      line.kind === "live" ? "llm-status llm-status-live" : "llm-status llm-status-mock";
  }
  updateStatus();

  settingsBtn.addEventListener("click", () => {
    settingsForm.element.classList.toggle("visible");
  });

  clearBtn.addEventListener("click", () => {
    history.length = 0;
    transcriptEl.innerHTML = "";
  });

  sendFeedbackBtn.addEventListener("click", () => {
    void (async () => {
      const auth = await resolveGatewayAuth();
      if (!auth.configured) {
        settingsForm.element.classList.add("visible");
        statusEl.textContent = "Connect gateway in Settings before sending feedback.";
        statusEl.className = "llm-status llm-status-mock";
        return;
      }
      let ctx = {};
      try {
        ctx = (await getContext()) || {};
      } catch {
        ctx = {};
      }
      const draft = inputEl.value.trim();
      const msg =
        draft ||
        `Feedback on entity ${ctx.pickedEntityGlobalId || ctx.pickedEntityId || "(none picked)"}` +
          ` in scene ${ctx.activeSceneId || "?"}`;
      try {
        await postViewerFeedback(auth, ctx, msg);
        statusEl.textContent = "Feedback sent.";
        statusEl.className = "llm-status llm-status-live";
        if (!draft) inputEl.value = msg;
      } catch (e) {
        statusEl.textContent = `Send feedback failed — ${friendlyErrorLine(e, { short: true })}`;
        statusEl.className = "llm-status llm-status-mock";
      }
    })();
  });

  // Best-effort fetch of the read-only chat tool registry. We do NOT block
  // the panel on this -- a 401 / 404 / network error keeps the viewer fully
  // usable; the registry simply stays empty until the operator connects.
  void (async () => {
    try {
      const auth = await resolveGatewayAuth();
      if (!auth.configured) return;
      const payload = await fetchChatTools(auth);
      registerChatTools(payload);
    } catch {
      /* registry stays empty; non-fatal */
    }
  })();

  saveNoteBtn.addEventListener("click", () => {
    void (async () => {
      const auth = await resolveGatewayAuth();
      if (!auth.configured) {
        settingsForm.element.classList.add("visible");
        statusEl.textContent = "Connect gateway in Settings before saving notes.";
        statusEl.className = "llm-status llm-status-mock";
        return;
      }
      let ctx = {};
      try {
        ctx = (await getContext()) || {};
      } catch {
        ctx = {};
      }
      const draft = inputEl.value.trim();
      const msg =
        draft ||
        `Picked entity in scene ${ctx.activeSceneId || "?"}: ` +
          `IFC=${ctx.pickedEntityGlobalId || "—"} entity=${ctx.pickedEntityId || "—"}`;
      try {
        await postViewerNote(auth, ctx, msg);
        statusEl.textContent = "Note saved.";
        statusEl.className = "llm-status llm-status-live";
        if (!draft) inputEl.value = msg;
      } catch (e) {
        statusEl.textContent = `Save note failed — ${friendlyErrorLine(e, { short: true })}`;
        statusEl.className = "llm-status llm-status-mock";
      }
    })();
  });

  // Per-answer feedback. The chat had no way for a user to say "this answer
  // was wrong / right" — only a panel-level "Send feedback" button that did
  // not reference the answer. We attach a small thumbs row to each assistant
  // turn and route it through the same AE-D7 egress (postViewerFeedback),
  // tagged with the rating + the question + an answer snippet so an admin gets
  // an actionable signal tied to the exact reply.
  function buildAnswerFeedback(question, answer) {
    const row = createElement("div", { className: "llm-turn-feedback" });
    const prompt = createElement("span", {
      className: "llm-turn-feedback-label",
      textContent: tr("Was this answer helpful?"),
    });
    const up = createElement("button", {
      type: "button",
      className: "llm-fb-btn",
      title: tr("Yes — this answer was helpful"),
      textContent: "\u{1F44D}",
    });
    const down = createElement("button", {
      type: "button",
      className: "llm-fb-btn",
      title: tr("No — report a problem with this answer"),
      textContent: "\u{1F44E}",
    });
    const sendRating = (rating) => {
      void (async () => {
        const auth = await resolveGatewayAuth();
        if (!auth.configured) {
          settingsForm.element.classList.add("visible");
          row.textContent = tr("Connect the AI helper in Settings to send feedback.");
          return;
        }
        let ctx = {};
        try {
          ctx = (await getContext()) || {};
        } catch {
          ctx = {};
        }
        const msg =
          `[answer ${rating}] Q: ${String(question || "").slice(0, 280)}\n` +
          `A: ${String(answer || "").slice(0, 280)}`;
        try {
          await postViewerFeedback(auth, ctx, msg);
          row.textContent = tr("Thanks — your feedback was sent.");
        } catch (e) {
          row.textContent = `${tr("Could not send feedback —")} ${friendlyErrorLine(e, { short: true })}`;
        }
      })();
    };
    up.addEventListener("click", () => sendRating("helpful"));
    down.addEventListener("click", () => sendRating("problem"));
    row.append(prompt, up, down);
    return row;
  }

  toggleBtn.addEventListener("click", () => {
    panelEl.classList.toggle("visible");
    if (panelEl.classList.contains("visible")) {
      inputEl.focus();
    }
  });

  inputEl.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) {
      ev.preventDefault();
      void send();
    }
  });
  sendBtn.addEventListener("click", () => void send());
  mountSosComfortChips(quickActionsEl, { inputEl, send: () => void send() });
  glossChatHouseNouns(panelEl);

  let inFlight = false;

  async function buildSystemMessage(ctx) {
    // ``ctx`` is whatever getContext() returned. We add readiness +
    // proposals summaries via best-effort fetches and synthesise a short
    // run-context block. The MAIN grounding for v1.2 publishes is the
    // luxon_context envelope sent in the request body (handled in
    // callGateway); this prefix is the fallback for mock mode and for
    // any extras the envelope doesn't carry.
    const readinessUrl = ctx.readinessJsonUrl;
    const proposalsUrl = ctx.pdfBoqProposalsUrl;
    const scopeReviewUrl = ctx.scopeReviewQueueUrl;
    if (readinessUrl) {
      const s = await fetchReadinessSummary(readinessUrl);
      if (s) ctx.readinessSummary = s;
    }
    if (proposalsUrl) {
      const s = await fetchProposalSummary(proposalsUrl);
      if (s) ctx.proposalSummary = s;
    }
    if (scopeReviewUrl) {
      const s = await fetchScopeReviewSummary(scopeReviewUrl);
      if (s) ctx.scopeReviewSummary = s;
    }
    // Axonometric cadence so the assistant can coach "verify in ortho before
    // you accept" (fail-open — a missing probe just omits the line).
    try { ctx.axoCadenceLine = axoCadenceLlmLine(readLiveCadenceState()); } catch { /* advisory */ }
    const extras = formatContextBlock(ctx);
    return { role: "system", content: SYSTEM_PROMPT_PREFIX + extras };
  }

  async function send() {
    if (inFlight) return;
    const text = inputEl.value.trim();
    if (!text) return;

    // How-to stays on the local keyword path. A bid question uses the tool loop.
    // Imperative "dry run" is the one-click card; "Is the dry run running?" stays compass.
    if (
      (matchDryRunAsk(text) || !shouldUseCompassToolLoop(text)) &&
      tryHandleLocalChatTurn({
        text,
        inputEl,
        history,
        transcriptEl,
        renderTurn,
        document,
        historyLimit: HISTORY_TURN_LIMIT,
        redact: redactTokens,
      })
    ) {
      inputEl.focus();
      return;
    }

    inFlight = true;
    sendBtn.disabled = true;
    sendBtn.textContent = "...";
    inputEl.value = "";

    const userMsg = { role: "user", content: redactTokens(text) };
    history.push(userMsg);
    if (history.length > HISTORY_TURN_LIMIT) {
      history.splice(0, history.length - HISTORY_TURN_LIMIT);
    }
    renderTurn(transcriptEl, userMsg);

    const pendingTurn = renderTurn(transcriptEl, {
      role: "assistant",
      content: "Thinking…",
    });

    try {
      // Pull context once, derive both the legacy system-message extras
      // AND the new luxon_context envelope from the same snapshot so the
      // model can't see a mismatch.
      let ctx = {};
      try {
        ctx = (await getContext()) || {};
      } catch {
        ctx = {};
      }
      const sysMsg = await buildSystemMessage(ctx);
      const messages = [sysMsg, ...history];
      const auth = await resolveGatewayAuth();
      const tk = readSetting(STORAGE_KEY_TOKEN);
      const model = readSetting(STORAGE_KEY_MODEL) || auth.model || DEFAULT_MODEL;

      let reply;
      let envelope = null;
      if (!auth.configured) {
        settingsForm.element.classList.add("visible");
        const session = assistantDisconnectState();
        reply = offlineReply({
          lastUserText: messages[messages.length - 1]?.content || "",
          gatewayUrl: auth.gatewayUrl,
          token: tk,
          suggestedGateway: auth.gatewayUrl || guessGatewayUrl(),
          signedIn: session.signedIn,
          credentialsFresh: session.credentialsFresh,
        });
      } else {
        envelope = await buildLuxonContextEnvelope(ctx, auth.gatewayUrl, auth.authorization);
        // Track C (app/docs/UI_SDK_ADOPTION_PLAN.md): opt-in token
        // streaming via ?chatstream=1. The Shoelace-free streaming client
        // is dynamically imported only when the flag is on, so the
        // default (non-streaming) path — and its e2e coverage — is
        // byte-for-byte unchanged. The client resolves "" when the
        // gateway doesn't actually stream (the v1 default), so we always
        // fall back to the proven non-streaming request.
        const _streamOn = (() => {
          try {
            const params = new URL(window.location.href).searchParams;
            if (
              ["1", "true", "on", "yes"].includes(
                (params.get("chatstream") || "").toLowerCase().trim(),
              )
            ) {
              return true;
            }
            // The spine co-pilot streams by default (graceful fallback intact).
            return ["spine", "panes"].includes((params.get("shell") || "").toLowerCase().trim());
          } catch {
            return false;
          }
        })();
        reply = "";
        if (_streamOn) {
          try {
            const { streamChatCompletion } = await import("./chat/chat_stream.js");
            const streamBody = pendingTurn.querySelector(".llm-turn-body");
            reply = await streamChatCompletion({
              url: auth.gatewayUrl.replace(/\/+$/, "") + "/v1/chat/completions",
              authorization: auth.authorization,
              model,
              messages,
              luxonContext: envelope,
              onToken: (_delta, fullText) => {
                if (streamBody) streamBody.textContent = fullText;
              },
            });
          } catch {
            reply = "";
          }
        }
        if (!reply) {
          reply = await callGateway(auth.gatewayUrl, auth.authorization, model, messages, envelope);
        }
      }
      const assistantMsg = { role: "assistant", content: reply };
      history.push(assistantMsg);
      const body = pendingTurn.querySelector(".llm-turn-body");
      // Citation tokens become deep-links; offline turns also get Connect.
      paintChatReplyTurn(body, reply, {
        configured: auth.configured,
        document,
        publish: (t, p) => window.eventBus?.publish?.(t, p),
      });
      // Citation footer (PRD §10.5 L-3). Pulled from the envelope so we
      // quote the SAME timestamp the gateway baked into the system
      // message. When mock mode is on, we cite the manifest's value
      // directly so the footer still grounds the user in time.
      const publishedAt = envelope?.publishedAtUtc || ctx.publishedAtUtc || "";
      const footer = document.createElement("div");
      footer.className = "llm-turn-footer";
      footer.textContent = publishedAt
        ? `Based on publish snapshot at ${publishedAt}.`
        : "No snapshot loaded. Open Versions and click Open on a snapshot.";
      pendingTurn.appendChild(footer);
      if (auth.configured) {
        pendingTurn.appendChild(
          buildAnswerFeedback(messages[messages.length - 1]?.content || "", reply),
        );
      }
    } catch (e) {
      paintChatFailureTurn({
        pendingTurn, lastUserText: text, error: e,
        onRetry: makeChatRetryHandler({ history, text, inputEl, send, redact: redactTokens }),
        onOpenSettings: () => settingsForm.element.classList.add("visible"),
      });
    } finally {
      inFlight = false;
      sendBtn.disabled = false;
      sendBtn.textContent = tr(CHAT_NEXT_LABEL);
      inputEl.focus();
    }
  }

  // NS-196: go-to mode is opt-in only. The opt-in check stays tiny and inline
  // here; the resolver/shortcut module (chat_goto.js) loads on demand so the
  // entry chunk does not carry it while the feature is off (R12).
  if (_chatGotoOptIn() && !_gotoShortcutBound) {
    _gotoShortcutBound = true;
    import("./chat/chat_goto.js")
      .then((m) => m.bindChatGotoShortcut(typeof document !== "undefined" ? document : null))
      .catch(() => {
        /* a missing go-to module never breaks chat */
      });
  }

  return {
    open() {
      panelEl.classList.add("visible");
    },
    close() {
      panelEl.classList.remove("visible");
    },
  };
}
