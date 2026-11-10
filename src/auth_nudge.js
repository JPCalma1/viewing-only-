/**
 * Auth clarity nudge — "a manual key is overriding Microsoft."
 *
 * The gateway auth intentionally prefers a pasted access key over Entra SSO
 * (test-asserted "operator override"). When both are present, operators think
 * "I signed in with Microsoft" but the reality is a manual token is running.
 * This module builds a one-line nudge to surface that state so the override is
 * transparent. Zero behavior change.
 *
 * Pure + injectable so it's unit-testable without DOM or real auth state.
 */

import {
  readSetting,
  writeSetting,
  STORAGE_KEY_TOKEN,
  notifySettingsChanged,
} from "./gateway_settings.js";
import { isAuthEnabled, getActiveAccount } from "./auth.js";
import { tr } from "./i18n.js";

/**
 * Build the nudge element, or null if the condition isn't met.
 * @param {Document} doc
 * @param {{ onCleared?: () => void }} [opts]
 * @returns {HTMLElement|null}
 */
export function buildAuthNudge(doc = document, opts = {}) {
  const savedToken = readSetting(STORAGE_KEY_TOKEN).trim();
  const entraActive = isAuthEnabled();
  const account = getActiveAccount?.();
  if (!(savedToken && entraActive && account)) return null;

  const nudge = doc.createElement("div");
  nudge.className = "llm-settings-hint llm-settings-nudge";
  const text = doc.createElement("div");
  text.textContent = tr(
    "A manual access key is overriding your Microsoft sign‑in. Clear it to use Microsoft for the AI helper and SOS panels.",
  );
  nudge.appendChild(text);
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "llm-settings-clear";
  btn.style.marginTop = "6px";
  btn.textContent = tr("Use Microsoft instead");
  btn.addEventListener("click", () => {
    writeSetting(STORAGE_KEY_TOKEN, "");
    try {
      notifySettingsChanged();
    } catch {
      /* ignore */
    }
    try {
      opts.onCleared?.();
    } catch {
      /* ignore */
    }
    nudge.remove();
  });
  nudge.appendChild(btn);
  return nudge;
}