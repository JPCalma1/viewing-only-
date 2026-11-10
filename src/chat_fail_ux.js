/**
 * Honest AI chat failure UX — classify gateway errors and offer Retry.
 * Keeps local KB tip; no auto-retry storm / no second provider.
 */

import { humanizeHttpError, friendlyErrorLine } from "./error_messages.js";
import { tr } from "./i18n.js";
import {
  answerProductQuestion,
  degradedKbTip,
  greetingReply,
  isGreeting,
} from "./product_help.js";
import { HOWTO_PATHWAYS } from "./chat_local_turn.js";
import { pathwayButton } from "./pathway_button.js";
import { pathwayLabelForPanelId } from "./runtime_plain_labels.js";
import {
  FAILURE_WORDS,
  OLDER_THAN_FAILURE_RECORD_ACTION,
  OLDER_THAN_FAILURE_RECORD_LINE,
  OLDER_THAN_FAILURE_RECORD_SENTENCE,
  describeProcessFailure,
  detectProcessFailureMention,
  processFailureLine,
} from "./process_failure_words.js";

export {
  FAILURE_WORDS,
  OLDER_THAN_FAILURE_RECORD_ACTION,
  OLDER_THAN_FAILURE_RECORD_LINE,
  OLDER_THAN_FAILURE_RECORD_SENTENCE,
  describeProcessFailure,
  processFailureLine,
};

/** Free doors on a paid-lane wall — already in Chat; do not offer Open Chat. */
const CREDIT_WALL_PATHWAYS = Object.freeze(["help", "versions"]);

/**
 * Clicks that belong on a failed live turn: matched how-to first, then the
 * 402 free-ask doors. Greeting stays text-only (soft).
 * @param {string} lastUserText
 * @param {number} status
 * @returns {readonly string[]}
 */
export function failureLocalPathways(lastUserText, status) {
  const ids = [];
  try {
    const hit = answerProductQuestion(lastUserText);
    if (hit?.matched && HOWTO_PATHWAYS[hit.id]) {
      ids.push(...HOWTO_PATHWAYS[hit.id]);
    }
  } catch {
    /* KB match is best-effort */
  }
  if (Number(status) === 402) {
    for (const id of CREDIT_WALL_PATHWAYS) {
      if (!ids.includes(id)) ids.push(id);
    }
  }
  if (detectProcessFailureMention(lastUserText) && !ids.includes("versions")) {
    ids.push("versions");
  }
  return ids;
}

/**
 * @param {unknown} error
 * @returns {number}
 */
export function chatFailureHttpStatus(error) {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  const m =
    raw.match(/gateway HTTP\s+(\d{3})/i) || raw.match(/\bHTTP\s+(\d{3})\b/i);
  if (m) return Number(m[1]);
  return 0;
}

/**
 * @param {unknown} error
 * @returns {{
 *   status: number,
 *   action: ""|"retry"|"signin"|"reload",
 *   title: string,
 *   detail: string,
 *   line: string,
 * }}
 */
const MONTHLY_CAP_CODE = "project_monthly_budget_exceeded";
const CIRCUIT_CODE = "upstream_circuit_open";

/** JSON `detail` token attached by the chat client. Never parsed from the message. */
function gatewayCode(error) {
  const code = error && typeof error === "object" ? error.gatewayCode : "";
  return typeof code === "string" && /^[a-z0-9_]+$/.test(code) ? code : "";
}

function monthlyCapDetail(error) {
  const raw = error && typeof error === "object" ? error.gatewayNumbers : null;
  const used = raw && typeof raw.used_usd === "number" && Number.isFinite(raw.used_usd)
    ? raw.used_usd
    : null;
  const limit = raw && typeof raw.limit_usd === "number" && Number.isFinite(raw.limit_usd)
    ? raw.limit_usd
    : null;
  if (used != null && limit != null) {
    return tr(
      "Used {used} of {limit} USD this month. An admin raises the monthly cap in gateway settings.",
    )
      .replace("{used}", String(used))
      .replace("{limit}", String(limit));
  }
  return tr(
    "An admin raises the monthly cap in gateway settings. Local guidance stays available.",
  );
}

export function classifyChatGatewayFailure(error) {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  const code = gatewayCode(error);
  let status = chatFailureHttpStatus(error);
  if (!status && /failed to fetch|network ?error|networkerror|load failed/i.test(raw)) {
    status = 0;
  }
  if (!status && /no assistant content/i.test(raw)) status = 502;

  const h = humanizeHttpError({
    status,
    url: "/v1/chat/completions",
    error: raw,
  });
  let title = h.title;
  let detail = h.detail;
  let action = h.action;

  if (status === 429 && code === MONTHLY_CAP_CODE) {
    title = tr("This project's monthly AI cap is used up");
    detail = monthlyCapDetail(error);
    action = "";
  } else if (status === 503 || code === CIRCUIT_CODE || /circuit/i.test(raw)) {
    title = tr("AI service cooling down");
    detail = tr(
      "The AI upstream is temporarily unavailable (circuit open or restarting). Wait a moment, then Retry.",
    );
    action = "retry";
  } else if (status === 504 || /timeout/i.test(raw)) {
    title = tr("AI timed out");
    detail = tr(
      "The live AI service took too long. Retry the same question, or ask a shorter one.",
    );
    action = "retry";
  } else if (status === 402 || /payment required/i.test(raw)) {
    title = tr("AI credits need topping up");
    // Provider-neutral on purpose — the upstream is an env choice (GLM today,
    // DO Inference yesterday); naming a vendor here strands stale advice the
    // day the gateway swaps again.
    detail = tr(
      "The AI provider's account has run out of credit (402). An admin can top it up on the provider's billing page. Gateway settings name the provider. Local guidance stays available: What's next? · project pathway · production sequence · troubleshooting.",
    );
    action = "";
  } else if (status === 429) {
    title = tr("AI is busy");
    detail = tr("Too many chat requests just now. Wait a few seconds, then Retry.");
    action = "retry";
  } else if (status === 401 || status === 403) {
    title =
      status === 401
        ? tr("Sign in again to use AI")
        : tr("AI access denied");
    detail = tr(
      "Open Chat → Settings and confirm your access token / sign-in, then try again.",
    );
    action = "signin";
  } else if (!title) {
    title = tr("Live AI didn't answer");
    detail = friendlyErrorLine(error, { action: "asking the AI" });
    action = "retry";
  }

  const line = detail ? `${title} — ${detail}` : title;
  return { status, action, title, detail, line, code };
}

// Same-failure dampener: the identical wall painted turn after turn is
// noise, not honesty (field: three 402 walls in a row). The first hit says
// everything; consecutive repeats say one calm line.
const _REPEAT_WINDOW_MS = 10 * 60 * 1000;
let _lastFailure = { status: -1, at: 0 };

export function _resetChatFailureMemoryForTests() {
  _lastFailure = { status: -1, at: 0 };
}

/**
 * @param {{ lastUserText?: string, error?: unknown, now?: number }} args
 */
export function chatFailureReply(args = {}) {
  const lastUserText = String(args.lastUserText || "");
  const classified = classifyChatGatewayFailure(args.error);
  const rawErr = args.error instanceof Error ? args.error.message : String(args.error ?? "");
  const processCode =
    String(args.processFailure || "").trim() ||
    detectProcessFailureMention(lastUserText) ||
    detectProcessFailureMention(rawErr);
  const processLine = processCode ? processFailureLine(processCode) : "";

  // Soft greeting — don't scare small talk with a failure banner.
  try {
    if (typeof isGreeting === "function" && isGreeting(lastUserText)) {
      return {
        ...classified,
        text: greetingReply(),
        showRetry: false,
        showSettings: false,
        localPathways: [],
      };
    }
  } catch {
    /* isGreeting may need normalize — fall through */
  }

  // Friction evidence: a paid-lane wall is an integration wall (aggregate).
  try {
    if (classified.status === 402) {
      void import("./friction_evidence.js").then((m) =>
        m.noteFriction("integration_fail:llm_payment", "chat"),
      );
    }
  } catch {
    /* best-effort side hook */
  }

  const now = Number(args.now ?? Date.now());
  const repeat =
    classified.status === _lastFailure.status &&
    now - _lastFailure.at < _REPEAT_WINDOW_MS;
  _lastFailure = { status: classified.status, at: now };
  const localPathways = [...failureLocalPathways(lastUserText, classified.status)];
  if (processLine && !localPathways.includes("versions")) {
    localPathways.push("versions");
  }
  if (repeat && classified.status === 402) {
    return {
      ...classified,
      text: tr(
        "AI credits are still unavailable. Local guidance keeps working: What's next? · project pathway · production sequence · troubleshooting.",
      ),
      showRetry: false,
      showSettings: false,
      localPathways,
    };
  }

  const tip = degradedKbTip({ lastUserText });
  const baseText = tip
    ? `${classified.line}\n\n${tr("In the meantime, here's what I can tell you:")}\n\n${tip}`
    : classified.line;
  const text = processLine ? `${baseText}\n\n${processLine}` : baseText;

  return {
    ...classified,
    text,
    showRetry: classified.action === "retry",
    showSettings: classified.action === "signin",
    localPathways,
  };
}

/**
 * One-click resend: drop the failed ask from history so the model sees one turn.
 * @param {{ history: object[], text: string, inputEl: HTMLInputElement|HTMLTextAreaElement, send: () => void|Promise<void>, redact?: (s: string) => string }} opts
 */
export function makeChatRetryHandler(opts) {
  return () => {
    const redact = typeof opts.redact === "function" ? opts.redact : (s) => s;
    const last = opts.history?.[opts.history.length - 1];
    if (last?.role === "user" && last.content === redact(opts.text)) {
      opts.history.pop();
    }
    if (opts.inputEl) opts.inputEl.value = opts.text;
    void opts.send?.();
  };
}

/**
 * @param {{
 *   pendingTurn: HTMLElement,
 *   lastUserText: string,
 *   error: unknown,
 *   onRetry?: () => void,
 *   onOpenSettings?: () => void,
 *   document?: Document,
 * }} opts
 */
export function paintChatFailureTurn(opts) {
  const doc = opts.document || document;
  const turn = opts.pendingTurn;
  const result = chatFailureReply({
    lastUserText: opts.lastUserText,
    error: opts.error,
  });
  if (!turn) return result;

  const body = turn.querySelector(".llm-turn-body");
  if (body) body.textContent = result.text;
  turn.classList.add("llm-turn-error");
  // §28 R1 — the failed turn reports itself to the failure feed.
  try {
    void import("./viewer_failures.js").then((m) =>
      m.reportViewerFailure({
        surface: "chat",
        reason: result.title,
        http: result.status,
      }),
    );
  } catch {
    /* the report never disturbs the card it reports */
  }
  turn.querySelector(".llm-turn-fail-actions")?.remove();

  const actions = doc.createElement("div");
  actions.className = "llm-turn-fail-actions";
  actions.style.cssText =
    "display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;align-items:center;";

  if (result.showRetry && typeof opts.onRetry === "function") {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "llm-retry-btn";
    btn.textContent = tr("Retry");
    btn.title = tr("Resend the same question");
    btn.addEventListener("click", () => {
      btn.disabled = true;
      opts.onRetry();
    });
    actions.appendChild(btn);
  }
  if (result.code === "project_monthly_budget_exceeded") {
    actions.appendChild(
      pathwayButton(
        "Ask an admin to raise the cap",
        { id: "help" },
        { document: doc, primary: true },
      ),
    );
  }
  if (result.showSettings && typeof opts.onOpenSettings === "function") {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "llm-settings-btn";
    btn.textContent = tr("Open Chat settings →");
    btn.addEventListener("click", () => opts.onOpenSettings());
    actions.appendChild(btn);
  }
  const painted = new Set();
  for (const id of result.localPathways || []) {
    if (!id || painted.has(id)) continue;
    if (result.code === "project_monthly_budget_exceeded" && id === "help") continue;
    painted.add(id);
    actions.appendChild(
      pathwayButton(pathwayLabelForPanelId(id), { id }, { document: doc }),
    );
  }
  if (actions.childNodes.length) turn.appendChild(actions);
  return result;
}
