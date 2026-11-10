/** Action-first welcome (UAT #5): one primary CTA; Help owns the explainer. */

import { makeButton } from "./ui/buttons.js";
import {
  appendAuthPathsHelp,
  appendWelcomeConnectActions,
  connectionState,
  getActiveAccount,
  openConnectSettings,
} from "./onboarding_connect.js";
import {
  getAlwaysReopenLastBid,
  markContinueForAutoResume,
  setAlwaysReopenLastBid,
} from "./wfh_session_bridge.js";
import { markResumeNotice } from "./resume_notice.js";
import { applyEmployeeProductChrome } from "./product_chrome.js";
import {
  appendWelcomeOnboardingStart,
  foldGuidedRunIntoRoleCoach,
} from "./welcome_onboarding_start.js";
import { JOURNEY_BOOK_HREF } from "./journey_book_href.js";

/** Card id — shared with main.js + e2e. */
export const WELCOME_CARD_ID = "luxon-first-visit-card";

/** Session flag — ops-after-open owns the canvas; do not remount. */
const WELCOME_SUPPRESS_KEY = "luxon.welcome.suppress.v1";
const WELCOME_SHOWN_KEY = "luxon.welcome.shown.v1";

/** Remove Welcome so it cannot stack over Bring-in. */
export function dismissWelcomeCard() {
  try {
    document.getElementById(WELCOME_CARD_ID)?.remove();
  } catch {
    /* ignore */
  }
}

/** Dismiss + block remount for this tab. */
export function suppressWelcomeCard(storage = _defaultSessionStorage()) {
  dismissWelcomeCard();
  try {
    storage?.setItem?.(WELCOME_SUPPRESS_KEY, "1");
  } catch {
    /* ignore */
  }
}

export function isWelcomeSuppressed(storage = _defaultSessionStorage()) {
  try {
    return storage?.getItem?.(WELCOME_SUPPRESS_KEY) === "1";
  } catch {
    return false;
  }
}

function _defaultSessionStorage() {
  try {
    return typeof sessionStorage !== "undefined" ? sessionStorage : null;
  } catch {
    return null;
  }
}

export const LAST_PROJECT_KEY = "luxon.lastProject.v1";

function _defaultStorage() {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadLastProject(storage = _defaultStorage()) {
  try {
    const p = JSON.parse(storage.getItem(LAST_PROJECT_KEY) || "null");
    const u = String(p?.manifestUrl || "").trim();
    const a = (p?.actor || "").toLowerCase();
    if (!u || !a || a !== (getActiveAccount()?.username || "").toLowerCase()) return null;
    return { manifestUrl: u, project: String(p.project || ""), bid: String(p.bid || "") };
  } catch {
    return null;
  }
}

export function rememberLastProject(entry, storage = _defaultStorage()) {
  const manifestUrl = String(entry?.manifestUrl || "").trim();
  const actor = (getActiveAccount()?.username || "").toLowerCase();
  if (!manifestUrl || !actor) return false;
  try {
    storage.setItem(
      LAST_PROJECT_KEY,
      JSON.stringify({
        manifestUrl,
        project: String(entry?.project || ""),
        bid: String(entry?.bid || ""),
        actor,
      }),
    );
    return true;
  } catch {
    return false;
  }
}

/** Show a panel and pulse it. */
export function showPanel(toggleId, panelId) {
  const panel = document.getElementById(panelId);
  if (panel && !panel.classList.contains("visible")) {
    const btn = document.getElementById(toggleId);
    if (btn instanceof HTMLElement) btn.click();
  }
  if (!panel) return;
  panel.classList.add("visible");
  try {
    panel.scrollTop = 0;
    panel.scrollIntoView({ block: "nearest", inline: "nearest" });
  } catch {
    /* scrollIntoView is a no-op / throws in some jsdom contexts */
  }
}

/** Navigate to the stored manifest deep link (same contract as Versions). */
function _openLastProject(lastProject) {
  markContinueForAutoResume();
  try {
    markResumeNotice({ project: lastProject.project, bid: lastProject.bid });
  } catch {
    /* notice is best-effort */
  }
  const url = new URL(window.location.href);
  url.searchParams.set("manifest", lastProject.manifestUrl);
  url.searchParams.delete("xkt");
  window.location.assign(url.toString());
}

/** Role-onboarding line on the mounted card — never a second primary. */
export function setWelcomeOnboardingPrompt(message) {
  const text = String(message || "").trim();
  const card = document.getElementById(WELCOME_CARD_ID);
  if (!card || !text) return false;
  let el = card.querySelector('[data-role="welcome-onboarding-prompt"]');
  if (!el) {
    el = document.createElement("div");
    el.dataset.role = "welcome-onboarding-prompt";
    el.setAttribute(
      "style",
      "margin-top:8px;font-size:var(--lux-fs-xs, 0.8rem);color:#c6ccd6",
    );
    const anchor = card.querySelector('[data-role="welcome-more"], [data-role="welcome-quiet"]');
    if (anchor && anchor.parentElement === card) card.insertBefore(el, anchor);
    else card.appendChild(el);
  }
  el.textContent = text;
  appendWelcomeOnboardingStart(el);
  // One coach door: the role journey is the coach; the generic guided run folds away.
  foldGuidedRunIntoRoleCoach(card);
  return true;
}

/** Quiet text-link — must not compete with the primary. */
function quietLink(label, onClick, attrs = {}) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  if (attrs.role) b.dataset.role = attrs.role;
  if (attrs.ariaLabel) b.setAttribute("aria-label", attrs.ariaLabel);
  if (attrs.hi) b.dataset.luxonHighlight = "1";
  b.setAttribute(
    "style",
    "background:none;border:none;color:#8ab4f8;cursor:pointer;font:inherit;font-size:var(--lux-fs-xs, 0.8rem);padding:2px 4px;text-decoration:underline",
  );
  if (typeof onClick === "function") b.addEventListener("click", onClick);
  return b;
}

function quietSep() {
  const s = document.createElement("span");
  s.textContent = "·";
  s.setAttribute("aria-hidden", "true");
  s.setAttribute("style", "color:#5c6370;padding:0 2px");
  return s;
}

/** Mount over the canvas. Idempotent. Scene loader removes it by id. */
export function mountWelcomeCard({
  guestMode = false,
  onGuidedRun,
  onDismiss,
  onOpenVersions,
  storage = _defaultSessionStorage(),
} = {}) {
  applyEmployeeProductChrome();
  if (document.getElementById(WELCOME_CARD_ID)) return null;
  if (isWelcomeSuppressed(storage)) return null;
  // Do not stack over an ops banner that already names the next click.
  try {
    const ops = document.getElementById("ops_after_open_banner");
    if (ops && ops.style.display !== "none" && ops.childNodes.length) return null;
  } catch {
    /* ignore */
  }
  const host = document.getElementById("xeokit_canvas")?.parentElement;
  if (!host) return null;

  // Keep calm-landing if boot already set it.
  try {
    document.body?.classList?.add("luxon-landing");
  } catch {
    /* ignore */
  }

  const lastProject = loadLastProject();
  const { connected } = connectionState();

  if (lastProject && getAlwaysReopenLastBid()) {
    _openLastProject(lastProject);
    return null;
  }
  try {
    if (storage?.getItem?.(WELCOME_SHOWN_KEY) === "1") return null;
  } catch {
    /* privacy mode: ignore */
  }

  // Open a bid stays the click — never a silent Versions yank.
  const openVersions = () => {
    if (typeof onOpenVersions === "function") {
      try {
        onOpenVersions();
      } catch {
        /* ignore */
      }
      return;
    }
    showPanel("toggle_versions", "versions_panel");
  };

  const card = document.createElement("div");
  card.id = WELCOME_CARD_ID;
  card.setAttribute("role", "region");
  card.setAttribute("aria-label", "Welcome");
  card.setAttribute(
    "style",
    [
      "position:absolute",
      "left:50%",
      "bottom:calc(var(--luxon-shell-bottom-h, 84px) + 12px)",
      "transform:translateX(-50%)",
      "max-width:340px",
      "padding:12px",
      "background:rgba(22,25,31,0.92)",
      "border:1px solid #2c5fb8",
    ].join(";"),
  );

  const header = document.createElement("div");
  header.setAttribute(
    "style",
    "display:flex;gap:8px",
  );
  const title = document.createElement("h2");
  title.textContent = lastProject
    ? "Welcome back — no new bid. Continue last project is the next click."
    : "Welcome — no bid yet. Open a bid is the next click.";
  title.setAttribute("style", "font-weight:600;color:#fff;margin:0");
  header.appendChild(title);

  const dismiss = document.createElement("button");
  dismiss.type = "button";
  dismiss.textContent = "×";
  dismiss.title = "Dismiss";
  dismiss.setAttribute("aria-label", "Dismiss");
  dismiss.setAttribute(
    "style",
    "background:0;border:0;margin-left:auto;font-size:var(--lux-fs-lg, 1.125rem);cursor:pointer;color:#9aa1ad",
  );
  dismiss.addEventListener("click", () => {
    card.remove();
    if (typeof onDismiss === "function") onDismiss();
  });
  header.appendChild(dismiss);
  card.appendChild(header);

  function actionButton(label, onClick, opts = {}) {
    return makeButton({
      label,
      variant: opts.primary ? "primary" : "secondary",
      onClick,
    });
  }

  const actions = document.createElement("div");
  actions.setAttribute(
    "style",
    "display:flex;flex-direction:column;gap:8px",
  );

  // Resume shortcut owns the primary slot when we have a last project.
  if (lastProject) {
    const label =
      [lastProject.project, lastProject.bid].filter(Boolean).join(" / ") || "";
    const cont = actionButton(
      "Continue last project",
      () => _openLastProject(lastProject),
      { primary: true },
    );
    if (cont) {
      cont.dataset.role = "welcome-continue";
      if (label) cont.title = `Reopen ${label}`;
      actions.appendChild(cont);
      if (label) {
        const caption = document.createElement("div");
        caption.textContent = label;
        caption.setAttribute("style", "font-size:var(--lux-fs-xs, 0.8rem)");
        actions.appendChild(caption);
      }
      // Opt-in only — never a second primary.
      const alwaysRow = document.createElement("label");
      alwaysRow.dataset.role = "welcome-always-reopen";
      alwaysRow.setAttribute("style", "display:flex;gap:6px;font-size:var(--lux-fs-xs, 0.8rem)");
      const alwaysCb = document.createElement("input");
      alwaysCb.type = "checkbox";
      alwaysCb.checked = getAlwaysReopenLastBid();
      alwaysCb.addEventListener("change", () => {
        setAlwaysReopenLastBid(Boolean(alwaysCb.checked));
      });
      alwaysRow.appendChild(alwaysCb);
      const alwaysLbl = document.createElement("span");
      alwaysLbl.textContent = "Always reopen last bid on this device";
      alwaysRow.appendChild(alwaysLbl);
      actions.appendChild(alwaysRow);
    }
  }

  // Resume → Continue. Disconnected → Connect. Connected Open a bid is What's next.
  appendWelcomeConnectActions(actions, {
    actionButton,
    showPanel: (toggleId, panelId) => {
      if (panelId === "versions_panel") openVersions();
      else showPanel(toggleId, panelId);
    },
    includeUpload: false,
    includeOpenBid: false,
    includeConnect: !lastProject && !connected,
  });

  card.appendChild(actions);
  // One sentence and one primary stay on the card. Coach, self-check, and
  // the arrive line stay reachable inside More ways in.
  const more = document.createElement("details");
  more.dataset.role = "welcome-more";
  const summary = document.createElement("summary");
  summary.textContent = "More ways in";
  more.appendChild(summary);
  const primary = actions.querySelector("button.lux-btn--primary");
  if (primary) primary.dataset.luxonHighlight = "1";
  if (primary || !lastProject) {
    const result = document.createElement("p");
    result.dataset.role = "welcome-arrive-result";
    result.setAttribute("aria-live", "polite");
    result.setAttribute("style", "font-size:var(--lux-fs-xs, 0.8rem);color:#c5ced8");
    const sent = lastProject
      ? "You are being sent to the last bid."
      : "You are being sent to the named bid — paste the project folder.";
    result.textContent = sent;
    more.appendChild(result);
  }

  // Empty tenant: say Upload under Open a bid. Invite is other-org only.
  if (connected && !lastProject) {
    const hint = document.createElement("p");
    hint.dataset.role = "welcome-empty-tenant";
    hint.textContent =
      "No last bid on this device. If Versions is empty, Upload a Live Bid Package — invite is for other orgs only.";
    hint.setAttribute("style", "font-size:var(--lux-fs-xs, 0.8rem);color:#9aa1ad");
    more.appendChild(hint);
  }

  // Self-check stays in the disclosure (UAT #5), not as a second first click.
  appendAuthPathsHelp(more, connected, {
    actionButton,
    hasResume: Boolean(lastProject),
  });

  // Quiet row — never a second full button.
  const quiet = document.createElement("div");
  quiet.setAttribute(
    "style",
    "display:flex;justify-content:center;gap:2px",
  );
  quiet.dataset.role = "welcome-quiet";

  const links = [];
  if (lastProject && !connected) {
    links.push(
      quietLink("Connect", openConnectSettings, { role: "welcome-connect" }),
    );
  }
  if (lastProject) {
    links.push(
      quietLink("Open another bid", () => openVersions()),
    );
  } else {
    links.push(quietLink("Open a bid", () => openVersions(), primary ? {} : { hi: 1 }));
  }
  links.push(
    quietLink(
      "Upload a new bid",
      () => showPanel("toggle_bid_upload", "bid_panel"),
      { role: "welcome-upload" },
    ),
  );
  if (!guestMode && typeof onGuidedRun === "function") {
    links.push(
      quietLink("Start guided run", () => onGuidedRun(), {
        ariaLabel: "Guided run",
        role: "welcome-guided-run",
      }),
    );
  }
  // Guided run is the coach door until a role journey folds it.
  card.dataset.coachDoor = "guided";
  links.push(
    (() => {
      const a = document.createElement("a");
      a.href = "/manuals/the-one-book.pdf";
      a.setAttribute("download", "the-one-book.pdf");
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener");
      a.textContent = "Organization Manual (PDF)";
      a.setAttribute("style", "color:#8ab4f8;font-size:var(--lux-fs-xs, 0.8rem);padding:2px 4px");
      return a;
    })(),
    (() => {
      const a = document.createElement("a");
      a.href = JOURNEY_BOOK_HREF;
      a.dataset.role = "welcome-journey-book";
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener");
      a.textContent = "Journey Book (GitBook)";
      a.setAttribute("style", "color:#8ab4f8;font-size:var(--lux-fs-xs, 0.8rem);padding:2px 4px");
      return a;
    })(),
  );

  links.forEach((node, i) => {
    if (i > 0) quiet.appendChild(quietSep());
    quiet.appendChild(node);
  });
  more.appendChild(quiet);
  card.appendChild(more);

  const phonePane = () => {
    try {
      if (window.innerWidth >= 720) return null;
      return document.querySelector('.luxon-shell-root[data-spine="1"] .spine-pane:not([hidden])');
    } catch {
      return null;
    }
  };
  const placed = phonePane();
  if (placed) placed.prepend(card);
  else {
    host.appendChild(card);
    if (phonePane() === null && window.innerWidth < 720 && document.body) {
      const mo = new MutationObserver(() => {
        const next = phonePane();
        if (!card.isConnected) mo.disconnect();
        else if (next) {
          next.prepend(card);
          mo.disconnect();
        }
      });
      mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    }
  }
  try {
    storage?.setItem?.(WELCOME_SHOWN_KEY, "1");
  } catch {
    /* privacy mode: ignore */
  }

  const dismissIfDrawerOpen = () => {
    try {
      const nodes = document.querySelectorAll(
        "[id$='_panel'].visible, #help_panel.visible, #bid_panel.visible",
      );
      for (const el of nodes) {
        if (el.classList.contains("spine-rehosted")) continue;
        if (el.closest(".spine-pane")) continue;
        dismissWelcomeCard();
        return;
      }
    } catch {
      /* ignore */
    }
  };
  try {
    window.eventBus?.subscribe?.("request:open_panel", dismissIfDrawerOpen);
  } catch {
    /* ignore */
  }
  if (document.body && typeof MutationObserver === "function") {
    const mo = new MutationObserver(dismissIfDrawerOpen);
    mo.observe(document.body, { attributes: true, subtree: true, attributeFilter: ["class"] });
  }
  dismissIfDrawerOpen();

  // Auth bootstrap may have resolved first — re-apply the role prompt.
  queueMicrotask(() => {
    import("./onboarding_bootstrap.js")
      .then((m) => {
        const msg =
          typeof m.getOnboardingPromptMessage === "function"
            ? m.getOnboardingPromptMessage()
            : "";
        if (msg) setWelcomeOnboardingPrompt(msg);
      })
      .catch(() => {
        /* optional surface */
      });
  });

  return card;
}
