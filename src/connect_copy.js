/**
 * Entra-aware connect / offline copy (UAT #21).
 *
 * SSO is the production path on MDCC; paste-key is an override. Keep these
 * strings out of frozen llm_panel.js / welcome surfaces so wording stays
 * consistent without growing god-files.
 */

import { isAuthEnabled } from "./auth.js";
import { tr } from "./i18n.js";

/** @returns {boolean} */
export function entraAvailable() {
  try {
    return Boolean(isAuthEnabled());
  } catch {
    return false;
  }
}

/**
 * Primary Settings hint for Chat → Settings.
 * A connected session must not be told to sign in from scratch.
 * @param {{ entra?: boolean, connected?: boolean }} [opts]
 * @returns {string}
 */
export function settingsConnectHint({ entra = entraAvailable(), connected = false } = {}) {
  if (connected) {
    return tr(
      "Connected. Chat and the panels use this sign-in. An access key is only an IT override.",
    );
  }
  if (entra) {
    return tr(
      "Sign in with Microsoft — that connects Chat and the panels. (IT: Advanced only.)",
    );
  }
  return tr(
    "MDCC team: sign in with Microsoft on the live portal. (IT without SSO: Advanced below.)",
  );
}

/**
 * One-line status under the chat transcript.
 * @param {{ gatewayUrl?: string, token?: string, configured?: boolean, entra?: boolean }} cfg
 * @returns {{ text: string, kind: "live"|"mock" }}
 */
export function connectStatusLine(cfg = {}) {
  const gw = cfg.gatewayUrl || "";
  const tk = cfg.token || "";
  const entra = cfg.entra ?? entraAvailable();
  if (!gw && !tk) {
    return {
      text: entra
        ? tr("Not connected — sign in with Microsoft, or open Chat → Settings.")
        : tr("Not connected — sign in with Microsoft on the portal (Chat → Settings)."),
      kind: "mock",
    };
  }
  if (gw && !tk && cfg.configured) {
    return {
      text: tr("Service URL set. Using Entra SSO when available."),
      kind: "live",
    };
  }
  if (gw && !tk) {
    return {
      text: tr("Service URL set. Sign in with Microsoft."),
      kind: "mock",
    };
  }
  if (!gw && tk) {
    return {
      text: tr("Access token found, but Service URL is missing."),
      kind: "mock",
    };
  }
  try {
    const u = new URL(gw);
    return { text: tr(`Connected to ${u.host}.`), kind: "live" };
  } catch {
    return {
      text: tr("Connection address looks wrong. Open Settings to fix."),
      kind: "mock",
    };
  }
}

/**
 * Welcome-card next-step line when disconnected.
 * @param {{ entra?: boolean }} [opts]
 * @returns {string}
 */
export function disconnectedNextStep({ entra = entraAvailable() } = {}) {
  return entra
    ? tr("Next: sign in with Microsoft, then open or upload a bid.")
    : tr(
        "Next: sign in with Microsoft on the portal, then open or upload a bid. (IT without SSO: Chat → Settings → Advanced.)",
      );
}
