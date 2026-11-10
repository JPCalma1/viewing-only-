/**
 * OpenAI-compatible chat completions client for the gateway.
 * Extracted from llm_panel.js (frozen ceiling).
 */

import { DEFAULT_MODEL } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { readThreePaneScopeForChat } from "./chat/bid_question.js";
import { buildPanesGlmContextPayload } from "./panes_glm_context.js";
import { subscribeAuthSession } from "./credential_session.js";
import { readCachedMaiStepsForChat } from "./mai_step_read.js";

let _lastGatewayCitations = [];

const GATEWAY_CODE = /^[a-z0-9_]+$/;

/**
 * Chat failure with a code field taken only from JSON `detail` when that
 * value is a token. Numbers are copied only when the body carries them as
 * numbers. The message stays the status line the rest of chat already reads.
 * @param {number} status
 * @param {string} bodyText
 * @returns {Error}
 */
export function gatewayChatError(status, bodyText) {
  const text = typeof bodyText === "string" ? bodyText : "";
  const err = new Error(
    `gateway HTTP ${status}${text ? `: ${text.slice(0, 240)}` : ""}`,
  );
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  const detail = parsed && typeof parsed.detail === "string" ? parsed.detail : "";
  if (GATEWAY_CODE.test(detail)) err.gatewayCode = detail;
  const numbers = {};
  if (parsed && typeof parsed === "object") {
    for (const key of ["used_usd", "limit_usd"]) {
      const value = parsed[key];
      if (typeof value === "number" && Number.isFinite(value)) numbers[key] = value;
    }
  }
  err.gatewayNumbers = numbers;
  return err;
}

/** Copy of the citations on the last successful chat completion. */
export function lastGatewayCitations() {
  return [..._lastGatewayCitations];
}

/** Drop MCP portal URLs and invocation receipts from the signed-out session. */
export function clearGatewayCitations() {
  _lastGatewayCitations = [];
}

subscribeAuthSession((ev) => {
  if (ev?.type === "logout" || ev?.type === "manual-clear") clearGatewayCitations();
});

function appendMissingPortals(choice, citations) {
  const extras = [];
  for (const cite of citations) {
    const portal = String(cite?.portal || "").trim();
    if (!portal.startsWith("https://www.mdcc.online/?")) continue;
    if (choice.includes(portal) || extras.includes(portal)) continue;
    extras.push(portal);
  }
  if (!extras.length) return choice;
  return choice ? `${choice}\n${extras.join("\n")}` : extras.join("\n");
}

/**
 * POST a chat completion. Returns assistant text. Throws on transport / auth errors.
 *
 * @param {string} gatewayUrl
 * @param {string} authorization
 * @param {string} model
 * @param {Array<{ role: string, content: string }>} messages
 * @param {object | null} [luxonContext]
 * @returns {Promise<string>}
 */
export async function callGateway(
  gatewayUrl,
  authorization,
  model,
  messages,
  luxonContext,
) {
  const url = gatewayUrl.replace(/\/+$/, "") + "/v1/chat/completions";
  const body = {
    model: model || DEFAULT_MODEL,
    messages,
    stream: false,
    temperature: 0.2,
  };
  if (luxonContext && typeof luxonContext === "object") {
    const scope = luxonContext.threePaneScope ?? readThreePaneScopeForChat();
    const pin = buildPanesGlmContextPayload();
    const prefix = luxonContext.spacesKeyPrefixForApi || luxonContext.spacesKeyPrefix || "";
    const next = { ...luxonContext };
    if (scope) next.threePaneScope = scope;
    const pinPrefix = String(pin.prefix || "").trim();
    const requestPrefix = String(prefix || "").trim();
    const foreignPin = pinPrefix && requestPrefix && pinPrefix !== requestPrefix;
    if ((pin.card || pin.pickedEntity) && !foreignPin) {
      next.threePanePin = { ...pin, prefix: pinPrefix || requestPrefix };
    }
    const maiSteps = luxonContext.maiSteps ?? readCachedMaiStepsForChat(prefix);
    if (Array.isArray(maiSteps) && maiSteps.length) next.maiSteps = maiSteps;
    body.luxon_context = next;
  }
  const r = await fetchWithDeadline(url, {
    method: "POST",
    mode: "cors",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: authorization,
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    let detail = "";
    try {
      detail = await r.text();
    } catch {
      /* ignore */
    }
    throw gatewayChatError(r.status, detail);
  }
  const data = await r.json();
  _lastGatewayCitations = Array.isArray(data?.luxon_citations) ? data.luxon_citations : [];
  const choice = data?.choices?.[0]?.message?.content;
  if (typeof choice !== "string") {
    throw new Error("gateway returned no assistant content");
  }
  if (!_lastGatewayCitations.length) return choice;
  return appendMissingPortals(choice, _lastGatewayCitations);
}
