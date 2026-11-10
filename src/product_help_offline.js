/**
 * Offline/degraded assistant response policy.
 *
 * Kept separate from the curated topic catalogue so product_help.js does not
 * become a god-file whenever connection guidance changes.
 */

import { entraAvailable } from "./connect_copy.js";
import { trHtml } from "./i18n.js";
import { greetingCoachBody } from "./oe_utterance_coach.js";

export function disconnectedGuidance({
  lastUserText,
  gatewayUrl,
  token,
  suggestedGateway = "",
  entra = entraAvailable(),
  signedIn = false,
  credentialsFresh = true,
}) {
  if (signedIn && !credentialsFresh) {
    return trHtml("(Offline) This tab was signed out. Sign in again, then ask again.");
  }
  if (signedIn && !token) {
    return trHtml(
      "(Offline) Signed in, but this tab has no gateway session. Sign in again, then ask again.",
    );
  }
  const suggestedLine = suggestedGateway ? ` Suggested Service URL: ${suggestedGateway}` : "";
  if (!gatewayUrl && !token) {
    return entra
      ? trHtml(
          "(Offline) The AI helper is not connected yet. Sign in with Microsoft to connect, then ask again. " +
            "Pasting an access key in Chat → Settings is only needed as an override." +
            suggestedLine,
        )
      : trHtml(
          "(Offline) The AI helper is not connected yet. Open Chat → Settings, set Service URL, " +
            "paste your access token (tab-only), click Save & connect, then ask again." +
            suggestedLine,
        );
  }
  if (gatewayUrl && !token) {
    return entra
      ? trHtml(
          "(Offline) Service URL is set. Sign in with Microsoft (or paste an access key as override), " +
            "click Save & connect, then retry.",
        )
      : trHtml(
          "(Offline) Service URL is set but the access token is missing. Open Chat → Settings, paste it, " +
            "click Save & connect, then retry. If your MDCC SSO is set up, sign in and try again.",
        );
  }
  if (!gatewayUrl && token) {
    return trHtml(
      "(Offline) Access token is set for this tab, but the Service URL is missing. Open Chat → Settings, set it, " +
        "click Save & connect, then retry." +
        suggestedLine,
    );
  }
  const last = String(lastUserText || "");
  const reconnect = entra
    ? "Sign in with Microsoft (or open Chat → Settings), then ask again."
    : "Open Chat → Settings, check Service URL and access token, click Save & connect, then ask again.";
  if (/readiness|gate|status/i.test(last)) {
    return trHtml(
      `(Offline) I can't answer that yet. ${reconnect} I'll have this snapshot's readiness summary once connected.`,
    );
  }
  if (/proposal|boq/i.test(last)) {
    return trHtml(
      `(Offline) BOQ and PDF proposal review needs a connection. ${reconnect}`,
    );
  }
  if (/select|entity|pick/i.test(last)) {
    return trHtml(
      `(Offline) I can see what you've selected in 3D, but grounded answers need a connection. ${reconnect}`,
    );
  }
  return trHtml(`(Offline) The AI helper is disconnected. ${reconnect}`);
}

const GREETING_RE = [
  /^(hi|hey|hello|hiya|hullo|howdy|yo|sup|wassup)\b/,
  // Taglish greetings (field 2026-08-27: testers write Taglish).
  /^(kumusta|kamusta|musta|magandang\s+(umaga|hapon|gabi)|salamat)\b/,
  /^good\s+(morning|afternoon|evening|day)\b/,
  /^(how are you|how's it going|hows it going|what's up|whats up)\b/,
  /^(thanks|thank you|thx|ty|cheers)\b/,
  /^(ok|okay|test|testing|ping)\b/,
];

export function isGreeting(question, normalize) {
  const q = normalize(question);
  if (!q || q.length > 40) return false;
  return GREETING_RE.some((re) => re.test(q));
}

export function greetingReply() {
  return trHtml(greetingCoachBody());
}

function helpHint() {
  return trHtml('Tip: I can explain the platform and SharePoint offline — type "help" to see what I cover.');
}

export function offlineReply(args, { answerProductQuestion, normalize }) {
  const text = args && args.lastUserText;
  const hit = answerProductQuestion(text);
  if (hit.matched) return hit.answer;
  if (isGreeting(text, normalize)) return greetingReply();
  return `${disconnectedGuidance(args || {})}\n\n${helpHint()}`;
}

/**
 * Local KB tip only (no generic lead-in). Null when greeting — caller may greet.
 * @returns {string|null}
 */
export function degradedKbTip(args, { answerProductQuestion, normalize }) {
  const text = args && args.lastUserText;
  const hit = answerProductQuestion(text);
  if (hit.matched) return hit.answer;
  if (isGreeting(text, normalize)) return null;
  return helpHint();
}

export function degradedReply(args, deps) {
  const text = args && args.lastUserText;
  const tip = degradedKbTip(args, deps);
  if (tip == null && deps?.normalize && isGreeting(text, deps.normalize)) {
    return greetingReply();
  }
  const note = trHtml(
    "The live AI service didn't answer just now — please try again shortly. In the meantime, here's what I can tell you:",
  );
  return `${note}\n\n${tip || helpHint()}`;
}
