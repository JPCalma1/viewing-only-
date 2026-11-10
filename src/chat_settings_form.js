/**
 * Chat → Settings form (extracted from frozen llm_panel.js).
 *
 * SSO-first: employees never paste an access key for day-to-day work.
 * Paste key lives under Advanced (IT override) only — even when Entra is
 * not configured on this origin (local preview / misconfig).
 */

import {
  DEFAULT_MODEL,
  STORAGE_KEY_GATEWAY,
  STORAGE_KEY_MODEL,
  STORAGE_KEY_TOKEN,
  guessGatewayUrl,
  readSetting,
  setRememberDevice,
  writeSetting,
} from "./gateway_settings.js";
import { clearManualSecretsAcrossTabs } from "./credential_session.js";
import { buildRememberDeviceField } from "./onboarding_connect.js";
import { settingsConnectHint, entraAvailable } from "./connect_copy.js";
import { buildAuthNudge } from "./auth_nudge.js";
import { getActiveAccount } from "./auth.js";
import { tr } from "./i18n.js";

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "className") node.className = v;
    else if (k === "textContent") node.textContent = v;
    else if (k === "type" || k === "placeholder" || k === "autocomplete" || k === "spellcheck") {
      node.setAttribute(k === "spellcheck" ? "spellcheck" : k, String(v));
    } else if (k.startsWith("on") && typeof v === "function") {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v != null) node.setAttribute(k, String(v));
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

function field(label, input) {
  const lbl = el("label", { className: "llm-field" });
  lbl.appendChild(el("span", { textContent: label }));
  lbl.appendChild(input);
  return lbl;
}

function requestMicrosoftSignIn() {
  try {
    window.dispatchEvent(
      new CustomEvent("luxon:request-sign-in", { detail: { source: "chat_settings" } }),
    );
  } catch {
    /* ignore */
  }
}

/**
 * @param {() => void} onChange
 * @returns {{ element: HTMLElement }}
 */
export function buildSettingsForm(onChange) {
  const wrap = el("form", { className: "llm-settings-form" });
  wrap.addEventListener("submit", (ev) => ev.preventDefault());

  const entra = entraAvailable();
  let account = null;
  try {
    account = getActiveAccount?.() || null;
  } catch {
    account = null;
  }
  const ssoReady = Boolean(entra && account);
  const tokenReady = Boolean(String(readSetting(STORAGE_KEY_TOKEN) || "").trim());
  const connected = ssoReady || tokenReady;

  const gwInput = el("input", {
    type: "url",
    placeholder: "https://www.your-domain.example",
    autocomplete: "off",
    spellcheck: "false",
  });
  gwInput.value = readSetting(STORAGE_KEY_GATEWAY) || guessGatewayUrl();

  const tkInput = el("input", {
    type: "password",
    placeholder: tr("IT only — paste access key if Microsoft sign-in is unavailable"),
    autocomplete: "off",
    spellcheck: "false",
  });
  tkInput.value = readSetting(STORAGE_KEY_TOKEN);

  const modelInput = el("input", {
    type: "text",
    placeholder: `Model name (leave blank for default: ${DEFAULT_MODEL})`,
    autocomplete: "off",
    spellcheck: "false",
  });
  modelInput.value = readSetting(STORAGE_KEY_MODEL);

  const remember = buildRememberDeviceField();

  wrap.appendChild(
    el("div", { className: "llm-settings-hint" }, [
      settingsConnectHint({ entra, connected }),
    ]),
  );

  // Day-to-day face: Microsoft only. Never a primary "Access key" field.
  const ssoBox = el("div", { className: "llm-settings-sso" });
  if (ssoReady) {
    const name = account?.name || account?.username || tr("Microsoft account");
    ssoBox.appendChild(
      el("div", {
        className: "llm-settings-hint",
        textContent: tr(
          "Signed in with Microsoft — the AI helper and SOS panels use your sign-in. No access key needed.",
        ),
      }),
    );
    ssoBox.appendChild(
      el("div", {
        className: "llm-settings-hint",
        textContent: `${tr("Account")}: ${name}`,
      }),
    );
  } else if (entra) {
    ssoBox.appendChild(
      el("div", {
        className: "llm-settings-hint",
        textContent: tr(
          "Sign in with Microsoft to connect the AI helper and SOS panels. No access key for day-to-day work.",
        ),
      }),
    );
    const signIn = el("button", {
      type: "button",
      className: "llm-settings-save",
      textContent: tr("Sign in with Microsoft"),
    });
    signIn.addEventListener("click", () => requestMicrosoftSignIn());
    ssoBox.appendChild(signIn);
  } else if (tokenReady) {
    ssoBox.appendChild(
      el("div", {
        className: "llm-settings-hint",
        textContent: tr("Access key is set for this tab. Chat and the panels use it."),
      }),
    );
  } else {
    ssoBox.appendChild(
      el("div", {
        className: "llm-settings-hint",
        textContent: tr(
          "MDCC team: use Sign in with Microsoft on the portal. No access key for day-to-day work. Local/IT testing without SSO can open Advanced below.",
        ),
      }),
    );
  }
  wrap.appendChild(ssoBox);

  const nudge = buildAuthNudge(document, { onCleared: onChange });
  if (nudge) wrap.appendChild(nudge);

  const advanced = el("details", { className: "llm-settings-advanced" });
  advanced.appendChild(
    el("summary", {
      textContent: tr("Advanced (IT only — access key override)"),
    }),
  );
  advanced.appendChild(
    el("div", { className: "llm-settings-hint" }, [
      tr(
        "Most people never open this. Service URL is this site. Access key is only for IT when Microsoft sign-in is unavailable — not for operators.",
      ),
    ]),
  );
  advanced.appendChild(field(tr("Access key (IT override)"), tkInput));
  advanced.appendChild(remember.element);
  advanced.appendChild(field(tr("Service URL"), gwInput));
  advanced.appendChild(field(tr("Model name (optional)"), modelInput));
  wrap.appendChild(advanced);

  const saveBtn = el("button", {
    type: "button",
    className: "llm-settings-save",
    textContent: ssoReady ? tr("Save settings") : tr("Save & connect"),
  });
  const clearBtn = el("button", {
    type: "button",
    className: "llm-settings-clear",
    textContent: tr("Disconnect"),
  });

  saveBtn.addEventListener("click", () => {
    writeSetting(STORAGE_KEY_GATEWAY, gwInput.value.trim());
    writeSetting(STORAGE_KEY_TOKEN, tkInput.value.trim());
    writeSetting(STORAGE_KEY_MODEL, modelInput.value.trim());
    setRememberDevice(remember.input.checked);
    onChange();
    wrap.classList.remove("visible");
  });
  clearBtn.addEventListener("click", () => {
    clearManualSecretsAcrossTabs();
    writeSetting(STORAGE_KEY_GATEWAY, "");
    writeSetting(STORAGE_KEY_TOKEN, "");
    writeSetting(STORAGE_KEY_MODEL, "");
    setRememberDevice(false);
    remember.input.checked = false;
    gwInput.value = "";
    tkInput.value = "";
    modelInput.value = "";
    onChange();
  });

  wrap.appendChild(el("div", { className: "llm-settings-actions" }, [saveBtn, clearBtn]));
  return { element: wrap };
}
