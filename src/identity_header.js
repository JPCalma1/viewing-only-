/**
 * Identity / context header (sprint Box E + release-gate pill from Box G).
 * Pure consumer of existing gateway endpoints; docks into viewer_shell "header".
 */

import { hostCurrentBid } from "./bid_prefix.js";
import { buildCostMeter } from "./cost_meter.js";
import { clearSoftIdentity, readSoftIdentity } from "./email_signin.js";
import { getActiveAccount, isAuthEnabled } from "./auth.js";
import { bindHeaderLogout, ensureHeaderSignOut, forgetHeldPrincipal } from "./identity_header_signout.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import {
  getOrchestratorRunIdForPrefix,
  onSettingsChange,
  resolveGatewayAuth,
} from "./gateway_settings.js";
import { bidContext, runtimeObjective, setRuntimeObjective } from "./state/stores.js";
import { onLocaleChange } from "./i18n.js";
import { onScaleChange } from "./text_scale.js";
import { mountObjectiveWidget } from "./runtime_objective_widget.js";
import { mountPresenceStack } from "./presence_stack.js";
import { fetchRuntimeObjective } from "./runtime_objective_client.js";
import { createRuntimePulse, pulseState } from "./runtime_pulse.js";
import { principalClassIds, roleClassLabel } from "./role_classes.js";
import { parseSpacesPrefix } from "./lib/spaces_prefix.js";
import { paintBidContextChips } from "./bid_context_strip.js";
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { followBidPulse } from "./panel_bid_events.js";

export const PANEL_ID = "identity-header";

const ROLE_ORDER = ["viewer", "operator", "approver", "admin"];

/**
 * Initials for the identity avatar, from the email's local part:
 * "jane.dela-cruz@mdcc.com.ph" → "JD"; single token → first two letters.
 *
 * @param {string} email
 * @returns {string}
 */
export function emailInitials(email) {
  const local = String(email || "").split("@")[0].trim();
  if (!local) return "?";
  const parts = local.split(/[._\-+]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return local.slice(0, 2).toUpperCase();
}

/**
 * Normalize release_gate_status to pass | warn | fail.
 *
 * @param {string} raw
 * @returns {"pass" | "warn" | "fail"}
 */
export function normalizeReleaseGateStatus(raw) {
  const s = String(raw || "warning").toLowerCase();
  if (s === "pass" || s === "ok" || s === "go") return "pass";
  if (s === "fail" || s === "no-go" || s === "no_go") return "fail";
  return "warn";
}

/**
 * Same signal as main.js getOrchestratorSnapshot() — manifest fallback + live run.
 *
 * @param {{ liveRun?: object | null, viewer?: object | null }} input
 * @returns {{ release_gate_status: string, active_run_id: string, run_id: string }}
 */
export function resolveGroundRuleSnapshot(input) {
  const viewer = input?.viewer && typeof input.viewer === "object" ? input.viewer : {};
  const mm =
    viewer.multiModelStatus && typeof viewer.multiModelStatus === "object"
      ? viewer.multiModelStatus
      : {};
  const prefix = String(viewer.spacesKeyPrefix || "").replace(/\/+$/, "");
  const liveRun = input?.liveRun && typeof input.liveRun === "object" ? input.liveRun : null;
  const activeRunId = getOrchestratorRunIdForPrefix(prefix);
  return {
    active_run_id: activeRunId,
    run_id: String(liveRun?.run_id || ""),
    release_gate_status: String(
      liveRun?.release_gate_status || mm.agentOrchestrationModelStatus || "warning",
    ),
  };
}

/**
 * @param {string} status pass | warn | fail
 * @returns {HTMLElement}
 */
export function createReleaseGatePill(status) {
  const norm = normalizeReleaseGateStatus(status);
  const pill = document.createElement("span");
  pill.setAttribute("class", `luxon-pill id-header-gate id-header-gate-${norm}`);
  pill.setAttribute("data-id-header", "");
  pill.setAttribute("role", "status");
  const labels = { pass: "Gate: Go", warn: "Gate: Hold", fail: "Gate: No-go" };
  pill.textContent = labels[norm];
  pill.title = `Release gate ${norm}`;
  return pill;
}

/**
 * @param {{
 *   gatewayConfig?: { gatewayUrl?: string, configured?: boolean },
 *   currentBid?: {
 *     project?: string,
 *     projectSlug?: string,
 *     bid?: string,
 *     bidSlug?: string,
 *     version?: string,
 *     versionLabel?: string,
 *     spacesKeyPrefix?: string,
 *     manifest?: object,
 *     viewer?: object,
 *   },
 *   getOrchestratorSnapshot?: () => object | Promise<object>,
 * }} opts
 * @returns {{ id: string, title: string, mount: (host: HTMLElement) => () => void }}
 */
/**
 * Boxes A–G sprint mount contract (charter §"Opus O"):
 *
 *   import { mountIdentityHeader } from "./identity_header.js";
 *   mountIdentityHeader(rootEl, { eventBus, host });
 *
 * Thin wrapper around `buildIdentityHeader(...)` — no behavioural
 * change. `buildIdentityHeader.mount` consumes `host` as the DOM
 * element directly (`host.appendChild`), so the wrapper forwards
 * `rootEl`. Auxiliary inputs (`gatewayConfig`, the open bid,
 * `getOrchestratorSnapshot`) are read off `opts.host` when supplied.
 *
 * @param {HTMLElement} rootEl
 * @param {{ eventBus?: object, host?: { gatewayConfig?: object, currentBid?: object, getOrchestratorSnapshot?: Function } }} [opts]
 * @returns {{ id: string, title: string }}
 */
export function mountIdentityHeader(rootEl, opts = {}) {
  const host = opts.host || {};
  const spec = buildIdentityHeader({
    gatewayConfig: host.gatewayConfig,
    currentBid: hostCurrentBid(host),
    getOrchestratorSnapshot: host.getOrchestratorSnapshot,
  });
  spec.mount(rootEl);
  return { id: spec.id, title: spec.title };
}

export function buildIdentityHeader({ gatewayConfig, currentBid, getOrchestratorSnapshot }) {
  // The mounted bid keeps manifest/viewer depth; the live bid context freshens
  // project/bid/prefix/version so a repaint (FIL/EN, A-/A+) never drops the
  // active bid label behind a stale mount-time snapshot.
  const bidState = () => {
    let live = null;
    try {
      live = bidContext.get();
    } catch {
      /* store absent */
    }
    const cb = currentBid && typeof currentBid === "object" ? currentBid : {};
    const merged =
      live && (live.project || live.bid || live.prefix || live.keyPrefix || live.spacesKeyPrefix)
        ? { ...cb, ...live, viewer: cb.viewer || live.viewer, manifest: cb.manifest || live.manifest }
        : cb;
    return normalizeCurrentBid(merged);
  };

  return {
    id: PANEL_ID,
    title: "Identity",
    mount(host) {
      const costMeter = buildCostMeter();
      const root = document.createElement("div");
      root.className = "id-header-root";
      root.setAttribute("role", "banner");
      root.setAttribute("aria-label", "Identity and run context");

      // Who-is-here: self avatar + multi-user stack (hidden when alone).
      const avatarEl = el("span", "id-header-avatar", "?");
      avatarEl.style.display = "none";
      avatarEl.setAttribute("aria-hidden", "true");
      const presenceSlot = el("span", "id-header-presence-slot");
      const disposePresence = mountPresenceStack(presenceSlot);
      const subjectEl = el("span", "id-header-subject", "—");
      const roleEl = el("span", "luxon-pill id-header-role", "role —");
      // Role class chip(s) next to rank (Design Director / Procurement / …).
      const classEl = el("span", "id-header-classes");
      const chipsEl = el("span", "id-header-chips");
      // Run + exec-mode share one pill (header density cap).
      const runEl = el("span", "luxon-pill id-header-run", "run — · dry_run");
      const gateSlot = el("span", "id-header-gate-slot");
      const gatePill = createReleaseGatePill("warn");
      // Gate pill mirrors DFMA badges — click jumps to the decision strip.
      gatePill.setAttribute("role", "button");
      gatePill.setAttribute("tabindex", "0");
      gatePill.style.cursor = "pointer";
      const jumpToBadges = () => {
        const target =
          document.querySelector('.dfma-badges [data-dfma-badge="gate"]') ||
          document.querySelector(".dfma-badges");
        if (!(target instanceof HTMLElement)) return;
        try {
          scrollIntoViewRespectingMotion(target, { block: "nearest" });
        } catch {
          /* scroll is best-effort */
        }
        try {
          target.focus({ preventScroll: true });
        } catch {
          /* focus is best-effort */
        }
      };
      gatePill.addEventListener("click", jumpToBadges);
      gatePill.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          jumpToBadges();
        }
      });
      gateSlot.appendChild(gatePill);
      gateSlot.hidden = true; // UAT #13: posture + DFMA badges own the gate

      // Live runtime-objective pill (shared atom).
      const objectiveSlot = el("span", "id-header-objective-slot");
      const disposeObjective = mountObjectiveWidget(objectiveSlot, runtimeObjective, {
        pulseStore: pulseState,
      });

      root.append(avatarEl, presenceSlot, subjectEl, roleEl, classEl,
        chipsEl, runEl, objectiveSlot, gateSlot, costMeter.el);

      host.appendChild(root);
      // Project switcher (multi-project support) — lazy, it lives inside
      // Workspace details, so first paint does not carry it.
      let disposeProjectSwitcher = null;
      void import("./project_switcher.js").then(({ mountProjectSwitcher }) => {
        if (!disposed && root.isConnected) disposeProjectSwitcher = mountProjectSwitcher(root);
      }).catch(() => { root.dataset.projectSwitcherUnavailable = "1"; });
      let disposeWorkspaceHeader = null;
      void import("./workspace_header.js").then(({ mountWorkspaceHeader }) => {
        if (!disposed && root.isConnected) disposeWorkspaceHeader = mountWorkspaceHeader(root);
      }).catch(() => { root.dataset.workspaceHeaderUnavailable = "1"; });

      let disposed = false;
      let liveRun = /** @type {object | null} */ (null);
      // Last principal /v1/me resolved this session. Held so a transient miss on
      // a re-read doesn't blank the header (see the null-me branch in refresh).
      let lastMe = /** @type {object | null} */ (null);
      let execMode = "dry_run";
      const unsubLogout = bindHeaderLogout(root, {
        onLogout: () => {
          lastMe = null;
        },
      });

      // Refresh live objective from published readiness (best-effort).
      async function refreshObjective(force = false) {
        if (disposed) return;
        try {
          const bid = bidState();
          const robjUrl =
            bid && bid.viewer && bid.viewer.outputArtifacts
              ? bid.viewer.outputArtifacts.transformerReadinessReportJson
              : "";
          if (!robjUrl) return;
          const obj = await fetchRuntimeObjective(robjUrl, force ? { force: true } : undefined);
          if (!disposed) setRuntimeObjective(obj);
        } catch {
          /* objective is best-effort chrome */
        }
      }

      // Debounced pulse work: re-fuse client objective + ask gateway to rebroadcast.
      async function recompute() {
        if (disposed) return;
        await refreshObjective(true);
        try {
          const auth = await resolveGatewayAuth();
          const base = (gatewayConfig?.gatewayUrl || auth.gatewayUrl || "").replace(/\/+$/, "");
          if ((auth.configured || gatewayConfig?.configured) && auth.authorization) {
            await postRuntimeObjectiveRecompute(base, auth.authorization, bidState().prefix);
          }
        } catch {
          /* fail-open */
        }
      }

      async function refresh() {
        if (disposed || window.__ph) return;
        const bid = bidState();
        void refreshObjective(false);
        const auth = await resolveGatewayAuth();
        const base = (gatewayConfig?.gatewayUrl || auth.gatewayUrl || "").replace(/\/+$/, "");

        if (!auth.configured && !gatewayConfig?.configured) {
          // No gateway -> no server-side principal. Reflect the soft
          // (passwordless MDCC-email) identity if the user set one, so the
          // header says "hello, you" and offers sign in / sign out. This is
          // display-only: capability still requires a real gateway token.
          renderSoftIdentity(subjectEl, roleEl, avatarEl);
          ensureHeaderSignOut(root, { visible: Boolean(isAuthEnabled() && getActiveAccount()) });
          classEl.replaceChildren();
          chipsEl.replaceChildren();
          renderRunPill({ prefix: "" }, null, runEl, "dry_run");
          costMeter.setVisible(false);
          return;
        }

        const [me, profile, run] = await Promise.all([
          fetchMe(base, auth.authorization),
          fetchProfileMap(base, auth.authorization),
          fetchOrchestratorRun(base, auth.authorization, bid.prefix),
        ]);
        liveRun = run;
        execMode = String(profile?.executor?.mode || "dry_run").toLowerCase() === "llm" ? "llm" : "dry_run";

        // A configured gateway whose /v1/me momentarily returns nothing (expired
        // token mid-session, transient 401/5xx, CORS, a network blip) must NOT
        // blank the header to a dead "—" with no way back — that re-read flicker
        // is the "sign-in sometimes disappears" report. Hold the last-known
        // principal; with none yet, degrade to the soft identity / sign-in
        // affordance (the same graceful path the no-gateway branch uses).
        const held = (await import("./identity_header_hold.js")).nextHeldPrincipal(me, lastMe);
        lastMe = held.lastMe;
        if (held.shownMe) {
          renderPrincipal(held.shownMe, bid, roleEl, subjectEl, avatarEl);
        } else if (!forgetHeldPrincipal(root)) {
          renderSoftIdentity(subjectEl, roleEl, avatarEl);
        }
        ensureHeaderSignOut(root, { visible: Boolean(isAuthEnabled() && getActiveAccount()) });
        renderRoleClasses(held.shownMe, bid.project, classEl);
        renderBidChips(bid, chipsEl);
        renderRunPill(bid, run, runEl, execMode);
        costMeter.setVisible(execMode === "llm");

        let gateStatus = "warning";
        if (typeof getOrchestratorSnapshot === "function") {
          try {
            const snap = await Promise.resolve(getOrchestratorSnapshot());
            gateStatus = String(snap?.release_gate_status || gateStatus);
          } catch {
            /* keep fallback */
          }
        } else {
          gateStatus = resolveGroundRuleSnapshot({
            liveRun,
            viewer: bid.viewer,
          }).release_gate_status;
        }
        const next = normalizeReleaseGateStatus(gateStatus);
        gatePill.setAttribute("class", `luxon-pill id-header-gate id-header-gate-${next}`);
        const labels = { pass: "Gate: Go", warn: "Gate: Hold", fail: "Gate: No-go" };
        gatePill.textContent = labels[next];
        gatePill.title = `Release gate ${next}`;
      }

      void refresh();
      // N9: no clock of its own — the bid's server events and the stream's fallback tick re-read.
      const pulse = followBidPulse({ getPrefix: () => bidState().prefix, refresh });
      const unsubSettings = onSettingsChange(() => void refresh());
      // S12 c4 — the header's chips/gate/run pills are bid-scoped chrome:
      // re-pull immediately on a bid switch instead of on the next bid event.
      const unsubBid = subscribeBidContext({ refresh: () => void refresh() });
      // Locale/text-scale repaint: repaint from the held principal + live bid
      // context — never blank the signed-in user to "role —" or drop the bid.
      const repaint = () => {
        if (disposed) return;
        const bid = bidState();
        if (lastMe) {
          renderPrincipal(lastMe, bid, roleEl, subjectEl, avatarEl);
          renderRoleClasses(lastMe, bid.project, classEl);
        }
        renderBidChips(bid, chipsEl);
        renderRunPill(bid, liveRun, runEl, execMode);
      };
      const unsubLocale = onLocaleChange(repaint);
      const unsubScale = onScaleChange(repaint);
      // CER-2 tail — the in-session "live resettle" pulse. An unpublished edit
      // (params/ingest/decision) flips the objective pill to "re-scoring…",
      // then a debounced recompute re-broadcasts the authoritative objective and
      // the pill resettles to a counting-up "Live · Ns". Advisory + fail-open.
      const runtimePulse = createRuntimePulse({ recompute });

      return () => {
        disposed = true;
        disposeWorkspaceHeader?.();
        pulse.dispose();
        unsubSettings();
        unsubBid();
        unsubLocale();
        unsubScale();
        unsubLogout();
        if (disposeProjectSwitcher) disposeProjectSwitcher();
        try {
          runtimePulse.dispose();
        } catch {
          /* pulse dispose is best-effort */
        }
        try {
          disposeObjective();
        } catch {
          /* widget dispose is best-effort */
        }
        try {
          disposePresence();
        } catch {
          /* presence dispose is best-effort */
        }
        costMeter.dispose();
        root.remove();
      };
    },
  };
}

/**
 * @param {HTMLElement} tag
 * @param {string} cls
 * @param {string} [text]
 * @returns {HTMLElement}
 */
function el(tag, cls, text) {
  const node = document.createElement(tag);
  node.className = cls;
  if (String(cls || "").includes("luxon-pill")) node.setAttribute("data-id-header", "");
  if (text != null) node.textContent = text;
  return node;
}

/**
 * @param {object | undefined} currentBid
 */
function normalizeCurrentBid(currentBid) {
  const cb = currentBid && typeof currentBid === "object" ? currentBid : {};
  const viewer =
    cb.viewer && typeof cb.viewer === "object"
      ? cb.viewer
      : cb.manifest?.viewer && typeof cb.manifest.viewer === "object"
        ? cb.manifest.viewer
        : {};
  const prefix = String(
    cb.spacesKeyPrefix || viewer.spacesKeyPrefix || cb.prefix || cb.keyPrefix || "",
  ).replace(/\/+$/, "");
  let project = String(cb.projectSlug || cb.project || "");
  let bid = String(cb.bidSlug || cb.bid || "");
  if (!project && prefix) {
    // Shared parser: luxon/<project>/<bid> and luxon-bids/<project>/<bid>.
    const parsed = parseSpacesPrefix(prefix);
    project = parsed.project || project;
    bid = parsed.bid || bid;
  }
  const version = String(cb.versionLabel || cb.version || viewer.computeRunId || "").trim();
  return { prefix, project, bid, version, viewer };
}

/**
 * Reflect the signed-in/out state on the avatar + subject pair. Signed in
 * shows the initials avatar (with presence ring) and the enlarged email;
 * signed out hides the avatar and drops the emphasis.
 *
 * @param {HTMLElement | null | undefined} avatarEl
 * @param {HTMLElement} subjectEl
 * @param {string} email empty string = signed out
 */
function setIdentityPresence(avatarEl, subjectEl, email) {
  const on = Boolean(email);
  subjectEl.classList.toggle("id-header-subject--on", on);
  if (!avatarEl) return;
  avatarEl.textContent = on ? emailInitials(email) : "?";
  avatarEl.style.display = on ? "inline-flex" : "none";
}

/**
 * Render the no-gateway state: a soft MDCC-email identity if present
 * (subject = email, role pill = "sign out"), else an inviting "Not
 * signed in" + "sign in" affordance. Both states use assignment-style
 * handlers (`onclick`) so a re-read never stacks listeners.
 *
 * @param {HTMLElement} subjectEl
 * @param {HTMLElement} roleEl
 * @param {HTMLElement} [avatarEl]
 */
function renderSoftIdentity(subjectEl, roleEl, avatarEl) {
  // Entra SSO is the real identity in production. When it's enabled the user is
  // (or is becoming) signed in via Microsoft — never fall back to the
  // passwordless "Not signed in / sign in" pills here. Those read as logged-out
  // and expose a second, confusing sign-in path (the "sign-in muddled in the
  // tabs" report). Reflect the Microsoft account, or a neutral "Signing in…"
  // while the gateway's /v1/me is momentarily unavailable.
  if (isAuthEnabled()) {
    const email = String(getActiveAccount()?.username || "");
    subjectEl.onclick = null;
    subjectEl.onkeydown = null;
    subjectEl.classList.remove("id-header-action");
    roleEl.onclick = null;
    roleEl.onkeydown = null;
    roleEl.removeAttribute("role");
    roleEl.setAttribute("class", "luxon-pill id-header-role");
    roleEl.textContent = "";
    if (email) {
      subjectEl.textContent = email;
      subjectEl.title = `Signed in with Microsoft as ${email}`;
      setIdentityPresence(avatarEl, subjectEl, email);
    } else {
      subjectEl.textContent = "Signing in…";
      subjectEl.title = "Signing in…";
      setIdentityPresence(avatarEl, subjectEl, "");
    }
    return;
  }
  const soft = readSoftIdentity();
  if (soft && soft.email) {
    subjectEl.textContent = soft.email;
    subjectEl.title = `Signed in as ${soft.email}`;
    subjectEl.onclick = null;
    subjectEl.onkeydown = null;
    subjectEl.classList.remove("id-header-action");
    setIdentityPresence(avatarEl, subjectEl, soft.email);
    roleEl.setAttribute("class", "luxon-pill id-header-role id-header-role-viewer id-header-action");
    roleEl.textContent = "sign out";
    makeClickable(roleEl, softSignOut, "Sign out of the local MDCC identity");
    return;
  }
  subjectEl.textContent = "Not signed in";
  subjectEl.title = "Sign in with your MDCC email";
  setIdentityPresence(avatarEl, subjectEl, "");
  makeClickable(subjectEl, requestSignIn, "Sign in with your MDCC email");
  roleEl.setAttribute("class", "luxon-pill id-header-role id-header-action");
  roleEl.textContent = "sign in";
  makeClickable(roleEl, requestSignIn, "Sign in with your MDCC email");
}

/** Attach idempotent click/keyboard activation to a pill. */
function makeClickable(node, handler, label) {
  node.setAttribute("role", "button");
  if (!node.hasAttribute("tabindex")) node.tabIndex = 0;
  if (label) node.setAttribute("aria-label", label);
  node.onclick = handler;
  node.onkeydown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handler();
    }
  };
}

/** Ask main.js (or any listener) to open the sign-in flow. */
function requestSignIn() {
  try {
    window.dispatchEvent(
      new CustomEvent("luxon:request-sign-in", { detail: { source: "identity_header" } }),
    );
  } catch {
    /* CustomEvent unsupported on very old browsers */
  }
}

/** Forget the soft identity and reload so every panel re-reads it. */
function softSignOut() {
  clearSoftIdentity();
  try {
    window.location.reload();
  } catch {
    /* ignore */
  }
}

/**
 * @param {object | null} me
 * @param {{ project: string }} bid
 * @param {HTMLElement} roleEl
 * @param {HTMLElement} subjectEl
 * @param {HTMLElement} [avatarEl]
 */
function renderPrincipal(me, bid, roleEl, subjectEl, avatarEl) {
  if (!me) {
    subjectEl.textContent = "—";
    roleEl.textContent = "role —";
    setIdentityPresence(avatarEl, subjectEl, "");
    return;
  }
  const shown = String(me.email || me.subject || "signed in");
  subjectEl.textContent = shown;
  subjectEl.title = `Signed in as ${shown}`;
  setIdentityPresence(avatarEl, subjectEl, String(me.email || me.subject || ""));
  // Drop any click-to-sign-in affordance a prior soft-identity render left on
  // these pills — a real principal is signed in, the email must not be a button.
  subjectEl.onclick = null;
  subjectEl.onkeydown = null;
  subjectEl.classList.remove("id-header-action");
  subjectEl.removeAttribute("role");
  subjectEl.removeAttribute("tabindex");
  roleEl.onclick = null;
  roleEl.onkeydown = null;
  const role = pickDisplayRole(me, bid.project);
  roleEl.textContent = role;
  roleEl.setAttribute("class", `luxon-pill id-header-role id-header-role-${role}`);
  roleEl.title = (me.roles_global || []).join(", ") || role;
}

/**
 * Render the user's functional role class(es) as labelled chips. Empty when the
 * principal holds no cluster (e.g. a plain admin or the back-compat path), so
 * the header stays clean for deployments that don't use clusters yet.
 *
 * @param {object | null} me
 * @param {string} projectSlug
 * @param {HTMLElement} host
 */
function renderRoleClasses(me, projectSlug, host) {
  host.replaceChildren();
  if (!me) return;
  const ids = principalClassIds(me, projectSlug);
  for (const id of ids) {
    const chip = el("span", `luxon-pill id-header-class id-header-class-${id}`, roleClassLabel(id));
    chip.title = `Role class: ${roleClassLabel(id)}`;
    host.appendChild(chip);
  }
}

/**
 * @param {object} me
 * @param {string} projectSlug
 * @returns {string}
 */
export function pickDisplayRole(me, projectSlug) {
  let best = -1;
  let label = "viewer";
  const bump = (r) => {
    const idx = ROLE_ORDER.indexOf(String(r || "").toLowerCase());
    if (idx > best) {
      best = idx;
      label = ROLE_ORDER[idx];
    }
  };
  for (const g of me.roles_global || []) bump(g);
  const slug = String(projectSlug || "");
  if (slug) {
    for (const pa of me.project_access || []) {
      const paSlug = String(pa.project_slug || pa.slug || "");
      if (paSlug !== slug) continue;
      for (const r of pa.roles || []) bump(r);
    }
  }
  return label;
}

/**
 * @param {{ project: string, bid: string, version: string }} bid
 * @param {HTMLElement} chipsEl
 */
function renderBidChips(bid, chipsEl) {
  // Active bid + Switch / Do-this (always-visible ease-of-use chrome).
  paintBidContextChips(chipsEl, bid);
}

/**
 * One pill for run + exec mode (S12 c9 — header density cap §1):
 * "run 1a2b3c4d… · llm". The exec-mode colour variant rides as the existing
 * `id-header-exec-<mode>` class on the same pill.
 *
 * @param {{ prefix: string }} bid
 * @param {object | null} run
 * @param {HTMLElement} runEl
 * @param {string} [execMode]
 */
function renderRunPill(bid, run, runEl, execMode) {
  const stored = getOrchestratorRunIdForPrefix(bid.prefix);
  const runId = String(run?.run_id || stored || "");
  const mode = execMode === "llm" ? "llm" : "dry_run";
  runEl.textContent = `${runId ? `run ${runId.slice(0, 8)}…` : "run —"} · ${mode}`;
  runEl.setAttribute("class", `luxon-pill id-header-run id-header-exec-${mode}`);
  runEl.title = runId ? `Active run ${runId}` : "No active orchestrator run";
  wireRunPillNavigation(runEl);
}

function wireRunPillNavigation(runEl) {
  runEl.classList.add("id-header-run--clickable");
  runEl.setAttribute("role", "button");
  if (!runEl.hasAttribute("tabindex")) runEl.tabIndex = 0;
  if (runEl.dataset.navWired === "1") return;
  runEl.dataset.navWired = "1";
  const open = () => {
    import("./event_bus.js")
      .then((mod) => mod.publish?.("request:open_panel", { id: "orchestrator" }))
      .catch(() => {});
  };
  runEl.addEventListener("click", open);
  runEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      open();
    }
  });
}

/**
 * @param {string} base
 * @param {string} authorization
 * @returns {Promise<object | null>}
 */
async function fetchMe(base, authorization) {
  if (!base || !authorization) return null;
  try {
    const r = await fetchWithDeadline(`${base}/v1/me`, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: authorization },
    });
    if (r.status === 401) {
      window.__ph = 1;
      return null;
    }
    if (!r.ok) return null;
    const body = await r.json();
    return body && typeof body === "object" ? body : null;
  } catch {
    return null;
  }
}

/**
 * @param {string} base
 * @param {string} authorization
 * @returns {Promise<object | null>}
 */
async function fetchProfileMap(base, authorization) {
  if (!base || !authorization) return null;
  try {
    const r = await fetchWithDeadline(`${base}/v1/orchestrator/profile-map`, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: authorization },
    });
    if (!r.ok) return null;
    const body = await r.json();
    return body && typeof body === "object" ? body : null;
  } catch {
    return null;
  }
}

/**
 * @param {string} base
 * @param {string} authorization
 * @param {string} prefix
 * @returns {Promise<object | null>}
 */
async function fetchOrchestratorRun(base, authorization, prefix) {
  const runId = getOrchestratorRunIdForPrefix(prefix);
  if (!base || !authorization || !runId) return null;
  const q = prefix ? `?prefix=${encodeURIComponent(prefix)}` : "";
  try {
    const r = await fetchWithDeadline(`${base}/v1/orchestrator/runs/${encodeURIComponent(runId)}${q}`, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: authorization },
    });
    if (!r.ok) return null;
    const body = await r.json();
    return body && typeof body === "object" ? body : null;
  } catch {
    return null;
  }
}

/**
 * CER-2 tail — ask the gateway to re-broadcast the bid's authoritative runtime
 * objective (read-only over the published artifact; it never mutates a run or a
 * release). The SSE frame it pushes resyncs every open viewer's objective
 * widget. Fail-open and best-effort: no gateway / no prefix / a 4xx is a no-op.
 *
 * @param {string} base
 * @param {string} authorization
 * @param {string} prefix
 * @returns {Promise<boolean>} true when the recompute was accepted
 */
async function postRuntimeObjectiveRecompute(base, authorization, prefix) {
  if (!base || !authorization || !prefix) return false;
  try {
    const r = await fetchWithDeadline(
      `${base}/v1/runtime-objective/recompute?prefix=${encodeURIComponent(prefix)}`,
      {
        method: "POST",
        mode: "cors",
        cache: "no-store",
        headers: { Authorization: authorization, Accept: "application/json" },
      },
    );
    return !!(r && r.ok);
  } catch {
    return false; // fail-open — the live tooltip still resettles to "Live"
  }
}
