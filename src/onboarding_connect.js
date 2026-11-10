/**
 * Onboarding "connect" surfaces (ONB-1 / ONB-2 / ONB-3).
 *
 * These helpers exist as their own module on purpose: the welcome card lives in
 * the frozen main.js and the Settings popover in the frozen llm_panel.js, so the
 * actual DOM/logic for the first-run "how do I begin?" fixes is parked here
 * (check_file_budget keeps those god-files from growing).
 *
 * The three fixes a brand-new operator hits, in order:
 *   ONB-1  Connect is a first-class call-to-action on the welcome card — primary
 *          when the gateway isn't live yet, secondary once it is.
 *   ONB-2  An opt-in "Remember on this device" field so the access key survives
 *          new tabs (storage policy + persistence live in gateway_settings.js).
 *   ONB-3  A one-line "sign in vs connect" explainer, shown only while stuck.
 */

import { getGatewayConfig, getRememberDevice, resolveGatewayAuth } from "./gateway_settings.js";
import { getActiveAccount, isAuthEnabled } from "./auth.js";
export { getActiveAccount };
import { runEnvSelfCheck } from "./env_selfcheck.js";
import { disconnectedNextStep, entraAvailable } from "./connect_copy.js";
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";

/**
 * Tiny element factory (kept local so this module has no dependency on a panel).
 * `style` is applied as an attribute; everything else is assigned as a property.
 * @param {string} tag
 * @param {Record<string, unknown>} [attrs]
 * @param {Array<Node|string|null>} [children]
 * @returns {HTMLElement}
 */
function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "style") node.setAttribute("style", String(v));
    else node[k] = v;
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

/**
 * Read the live connection state for the welcome card. `viaEntra` is true when
 * the operator is connected through Microsoft SSO (auth enabled + no pasted
 * key), which is the production path — so the card can say HOW you're connected,
 * not just whether. Fails open to disconnected so the Connect path is shown
 * rather than hidden if config can't be read.
 * @returns {{ connected: boolean, viaEntra: boolean }}
 */
export function connectionState() {
  try {
    const cfg = getGatewayConfig();
    const connected = Boolean(cfg.configured);
    return { connected, viaEntra: connected && !cfg.token && isAuthEnabled() };
  } catch {
    return { connected: false, viaEntra: false };
  }
}

/** @returns {boolean} True when the gateway is usable right now. */
export function isGatewayConnected() {
  return connectionState().connected;
}

/**
 * A non-interactive "you're connected" badge (green §5.1 GO palette), naming the
 * Microsoft path when that's how you got in. This is the piece a signed-in
 * operator actually sees — it makes the welcome card auth-aware instead of
 * identical in every state.
 * @param {boolean} viaEntra
 * @returns {HTMLElement}
 */
function buildConnectedBadge(viaEntra) {
  const badge = el("span", {
    style:
      "display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;" +
      "font-weight:600;font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-go-fg,#b7f0d2);" +
      "background:var(--lux-go-bg,#1f4f3a);" +
      "border:1px solid color-mix(in srgb, var(--lux-go-fg,#b7f0d2) 35%, transparent)",
  });
  badge.dataset.role = "welcome-connected";
  badge.textContent = viaEntra ? "\u2713 Connected \u00B7 Microsoft" : "\u2713 Connected";
  return badge;
}

/** Open Chat and reveal the gateway Settings form (the one place to paste a key). */
export function openConnectSettings() {
  document.getElementById("toggle_chat")?.click();
  const form = document.querySelector("#chat_panel .llm-settings-form");
  if (form) form.classList.add("visible");
}

/**
 * ONB-1: populate the welcome card's action row, auth-aware:
 *   - connected  → a "✓ Connected" badge (names Microsoft on the SSO path) +
 *                  "Open a bid" as the primary next step (unless overridden).
 *   - disconnected → a primary "Connect" button + "Open a bid" (secondary).
 * Upload / Open a bid / Connect are optional as full buttons — the welcome
 * card keeps exactly one primary CTA and demotes the rest to quiet links
 * (UAT #5). Pass `includeUpload` / `includeOpenBid` / `includeConnect` only
 * when a full button is required.
 * `actionButton`/`showPanel` are injected so the buttons keep the card's shared
 * focus-ring ladder. Returns the connected state for the caller (ONB-3 helper).
 * @param {HTMLElement} actions
 * @param {{
 *   actionButton: Function,
 *   showPanel: Function,
 *   includeUpload?: boolean,
 *   includeOpenBid?: boolean,
 *   includeConnect?: boolean,
 *   openBidPrimary?: boolean|null,
 * }} deps
 * @returns {boolean} connected
 */
export function appendWelcomeConnectActions(actions, {
  actionButton,
  showPanel,
  includeUpload = true,
  includeOpenBid = true,
  includeConnect = true,
  openBidPrimary = null,
} = {}) {
  const { connected, viaEntra } = connectionState();
  if (connected) {
    // Already connected (the production Entra path): show the state, don't ask
    // the operator to "connect" something that's already on.
    actions.appendChild(buildConnectedBadge(viaEntra));
  } else if (includeConnect) {
    const connect = actionButton("Connect", openConnectSettings, { primary: true });
    if (connect) {
      connect.dataset.role = "welcome-connect";
      actions.appendChild(connect);
    }
  }
  if (includeOpenBid) {
    const bidIsPrimary =
      openBidPrimary == null ? connected : Boolean(openBidPrimary);
    const bid = actionButton(
      "Open a bid",
      () => showPanel("toggle_versions", "versions_panel"),
      { primary: bidIsPrimary },
    );
    if (bid) actions.appendChild(bid);
  }
  // Optional second front door. Welcome card demotes this to a quiet link;
  // keep the button path for callers/tests that still want it.
  if (includeUpload) {
    const upload = actionButton(
      "Upload a new bid",
      () => showPanel("toggle_bid_upload", "bid_panel"),
      { primary: false },
    );
    if (upload) {
      upload.dataset.role = "welcome-upload";
      actions.appendChild(upload);
    }
  }
  return connected;
}

/**
 * P3b: the self-check row — a "Check connection" button plus an inline verdict.
 * One press turns a silent failure legible (gateway reachable? actually signed
 * in?) so a stuck operator reads the state instead of guessing. Uses the shared
 * `actionButton` factory so it inherits the card's focus-ring + type=button.
 * @param {Function} actionButton (label, onClick, opts) => HTMLButtonElement
 * @returns {HTMLElement}
 */
function buildSelfCheckRow(actionButton) {
  const wrap = el("div", {
    style: "margin-top:10px;display:flex;flex-direction:column;gap:6px;align-items:flex-start",
  });
  const result = el("div", { style: "font-size:var(--lux-fs-xs, 0.8rem);line-height:1.4" });
  result.dataset.role = "welcome-selfcheck-result";

  let btn = /** @type {HTMLButtonElement|null} */ (null);
  const onClick = async () => {
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Checking\u2026";
    }
    result.textContent = "";
    let res;
    try {
      res = await runEnvSelfCheck({
        resolveAuth: resolveGatewayAuth,
        account: getActiveAccount?.(),
      });
    } catch {
      res = { level: "warning", summary: "Couldn't run the check just now — try again." };
    }
    result.textContent = res.summary;
    result.style.color =
      res.level === "error"
        ? "var(--lux-nogo-fg,#f3b0b0)"
        : res.level === "warning"
          ? "var(--lux-hold-fg,#f0d9a8)"
          : "var(--lux-go-fg,#b7f0d2)";
    if (res.level === "error" || res.level === "warning") {
      result.appendChild(pathwayButton("Open Chat settings →", { id: "chat" }));
    }
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Check connection";
    }
  };

  btn = actionButton("Check connection", onClick, { primary: false });
  if (btn) btn.dataset.role = "welcome-selfcheck";
  wrap.appendChild(btn || el("span"));
  wrap.appendChild(result);
  return wrap;
}

/**
 * ONB-3 + P3b: append the post-connect guidance to the welcome card.
 *   - A state-aware **next-step coach** (every state) so the next move is never
 *     a guess — the "where do I begin?" report. When `hasResume` is true the
 *     copy names Continue last project (WFH session continuity).
 *   - A **self-check** affordance (when `actionButton` is supplied) so a silent
 *     gateway/sign-in failure becomes a one-line verdict.
 *   - The original "sign in vs connect" explainer, shown only while stuck.
 * @param {HTMLElement} card
 * @param {boolean} connected
 * @param {{ actionButton?: Function, hasResume?: boolean }} [deps]
 */
export function appendAuthPathsHelp(card, connected, { actionButton, hasResume = false } = {}) {
  const coach = el("div", {
    style: "margin-top:10px;font-size:var(--lux-fs-xs, 0.8rem);line-height:1.45;color:#c6ccd6",
  });
  coach.dataset.role = "welcome-next-step";
  if (hasResume && connected) {
    coach.textContent = tr(
      "Next: Continue last project to pick up where you left off, then Decide \u2192 Decision Space for the tool loop.",
    );
  } else if (hasResume && !connected) {
    coach.textContent = entraAvailable()
      ? tr(
          "Next: sign in with Microsoft (or Connect), then Continue last project to pick up where you left off.",
        )
      : tr(
          "Next: Connect, then Continue last project to pick up where you left off.",
        );
  } else if (connected) {
    coach.textContent = tr(
      "Next: open or upload a bid, then Decide to review proposals.",
    );
  } else {
    coach.textContent = disconnectedNextStep({ entra: entraAvailable() });
  }
  card.appendChild(coach);

  if (typeof actionButton === "function") {
    card.appendChild(buildSelfCheckRow(actionButton));
  }

  if (connected) return;
  const help = el("div", {
    style: "margin-top:8px;font-size:var(--lux-fs-xs, 0.8rem);line-height:1.45;color:#9aa1ad",
  });
  help.dataset.role = "welcome-auth-help";
  help.textContent = entraAvailable()
    ? "Sign in with Microsoft to connect. That’s all most people need."
    : "Sign in with Microsoft on the live portal. That’s all most people need. (IT without SSO: Chat → Settings → Advanced.)";
  card.appendChild(help);
  if (!entraAvailable()) {
    card.appendChild(pathwayButton("Open Chat settings →", { id: "chat" }));
  }
}

/**
 * ONB-2: build the "Remember on this device" checkbox + its caution hint for the
 * Settings form. The caller wires save/disconnect via setRememberDevice(input.checked).
 * @returns {{ element: HTMLElement, input: HTMLInputElement }}
 */
export function buildRememberDeviceField() {
  const input = /** @type {HTMLInputElement} */ (el("input", { type: "checkbox" }));
  input.checked = getRememberDevice();
  const row = el(
    "label",
    {
      className: "llm-settings-remember",
      style: "display:flex;align-items:center;gap:8px;margin:8px 0 2px;font-size:var(--lux-fs-xs, 0.8rem);cursor:pointer",
    },
    [input, el("span", { textContent: tr("Remember on this device") })],
  );
  const hint = el("div", { className: "llm-settings-hint" }, [
    tr(
      "Keeps your connection on this browser for new tabs. Use only on a private machine — untick and Save to wipe it.",
    ),
  ]);
  return { element: el("div", {}, [row, hint]), input };
}
