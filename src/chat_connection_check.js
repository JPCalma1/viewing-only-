/**
 * Chat "check connection" for someone already signed in.
 *
 * The connect how-to lists "Sign in with Microsoft" first. A signed-in
 * employee whose list failed was reading sign-in steps for a session they
 * already had (field 2026-10-05). When an account is active, Chat says so
 * and runs the live self-check (GET /v1/me) instead.
 */

import { getActiveAccount } from "./auth.js";
import { runEnvSelfCheck } from "./env_selfcheck.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { tr } from "./i18n.js";

/** @returns {string} the signed-in account name, or "" */
export function signedInAccountName(getAccount = getActiveAccount) {
  try {
    const account = getAccount();
    if (!account) return "";
    return String(account.username || account.name || "your Microsoft account");
  } catch {
    return "";
  }
}

/**
 * Replace the sign-in steps with the live verdict for a signed-in user.
 * @param {HTMLElement|null} body
 * @param {{ document?: Document, getAccount?: Function, runCheck?: Function }} [deps]
 * @returns {Promise<{ level: string, summary: string }>|null} null when nobody is signed in
 */
export function paintSignedInConnectionCheck(body, deps = {}) {
  const who = signedInAccountName(deps.getAccount);
  if (!who || !body) return null;
  const doc = deps.document || body.ownerDocument;
  body.textContent = `${tr("You are already signed in as")} ${who}. ${tr("Checking the live connection…")}`;
  const verdict = doc.createElement("div");
  verdict.setAttribute("data-chat-connection-check", "pending");
  verdict.style.marginTop = "6px";
  body.appendChild(verdict);
  const run =
    deps.runCheck ||
    (() => runEnvSelfCheck({ resolveAuth: resolveGatewayAuth, account: getActiveAccount() }));
  return Promise.resolve()
    .then(run)
    .catch(() => ({ level: "warning", summary: tr("Couldn't run the check just now — try again.") }))
    .then((res) => {
      const level = String(res?.level || "warning");
      const summary = String(res?.summary || "");
      verdict.setAttribute("data-chat-connection-check", level);
      verdict.textContent =
        level === "info"
          ? `${summary} ${tr("Sign-in is fine. If a list still fails, open Versions again and send a screenshot of the red line.")}`
          : summary;
      return { level, summary };
    });
}
