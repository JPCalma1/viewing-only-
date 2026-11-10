/**
 * Fatal / boot error notice — the last line of defence against a blank
 * screen.
 *
 * Objective (operator-frustration reduction): after S11-6 retired the
 * visible #status line, several *terminal* boot paths in main.js still
 * routed their only user signal through `setStatus(...)`, which is now
 * console-only. That meant:
 *   - an account outside the allowed Entra domain,
 *   - a sign-in failure,
 *   - ANY uncaught exception in main(),
 * all produced a completely blank viewport with no explanation and no
 * way forward. This module paints a centered, high-contrast notice with
 * recovery actions (Reload / Sign in again / etc.) so startup can never
 * dead-end silently.
 *
 * DOM-only, framework-free, idempotent. The pure text resolver is
 * exported for unit testing.
 */

import { overlayButton } from "./overlay_ui.js";
import { pathwayButton } from "./pathway_button.js";

const NOTICE_ID = "luxon-boot-error";

export const BOOT_STARTUP_TITLE = "The app did not finish loading";
export const BOOT_UNKNOWN_TITLE = "The app did not start";

/**
 * Map a boot failure kind to friendly copy. Pure.
 *
 * @param {object} ctx
 * @param {"domain_not_allowed"|"signin_failed"|"startup_failed"|"unknown"} [ctx.kind]
 * @param {string} [ctx.detail]
 * @returns {{title: string, body: string}}
 */
export function resolveBootErrorText({ kind, detail, date, owner } = {}) {
  const d = detail && !/^\s*$/.test(detail) ? detail : "";
  if (kind === "domain_not_allowed") {
    return {
      title: "Access denied",
      body: "This account is not an MDCC sign-in. Use your MDCC work account, or ask your MDCC contact to invite you.",
    };
  }
  if (kind === "signin_failed") {
    return {
      title: "Sign-in didn't complete",
      body: `${d ? `Sign-in stopped (${d}).` : "Sign-in stopped."} Try again; if it repeats, send this code to your IT contact.`,
    };
  }
  if (kind === "person_erased") {
    return {
      title: "Access removed",
      body: `Your access was removed at your request on ${date || d || "file"}. To use AEP AI again, ask the DPO to restore it.`,
    };
  }
  if (kind === "no_role") {
    return {
      title: "No bid shared yet",
      body: `No bid is shared with you yet. ${owner || d || "the org intake owner"} assigns roles.`,
    };
  }
  if (kind === "privacy_notice") {
    return {
      title: "Privacy notice",
      body: "Read how AEP AI uses your work data.",
    };
  }
  if (kind === "startup_failed") {
    return {
      title: BOOT_STARTUP_TITLE,
      body: "Startup stopped before the viewer was ready (auth or the 3D engine). Reload the page; if it repeats, send the browser console to your IT contact.",
    };
  }
  return {
    title: BOOT_UNKNOWN_TITLE,
    body: `${d ? `${d}. ` : ""}Reload the page; if it repeats, send the browser console to your IT contact.`,
  };
}

function defaultActionsForKind(kind) {
  const reload = () => { try { if (typeof window !== "undefined") window.location.reload(); } catch {} };
  if (kind === "domain_not_allowed") {
    return [
      { label: "Sign in with another account", primary: true, onClick: reload },
      { label: "Copy this address for your contact" },
    ];
  }
  if (kind === "signin_failed") {
    return [
      { label: "Try again", primary: true, onClick: reload },
      { label: "Copy error code" },
    ];
  }
  if (kind === "person_erased") return [{ label: "Ask the DPO", primary: true }];
  if (kind === "no_role") return [{ label: "Ask for a role", primary: true }, { label: "Open Help" }];
  if (kind === "privacy_notice") return [{ label: "Read" }, { label: "I have read it", primary: true }];
  return [{ label: "Reload page", primary: true, onClick: reload }];
}

export function showBootError(opts = {}) {
  const doc = opts.doc || (typeof document !== "undefined" ? document : null);
  if (!doc) return null;
  clearBootError(doc);

  const { title, body } = resolveBootErrorText(opts);
  const host = doc.body;
  if (!host) return null;

  const overlay = doc.createElement("div");
  overlay.id = NOTICE_ID;
  overlay.setAttribute("role", "alertdialog");
  overlay.setAttribute("aria-label", title);
  overlay.setAttribute(
    "style",
    "position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(10,11,14,0.82);backdrop-filter:blur(3px);font-family:system-ui,sans-serif",
  );

  const card = doc.createElement("div");
  card.setAttribute(
    "style",
    "max-width:440px;width:calc(100vw - 48px);padding:22px 24px;background:#181b22;border:1px solid #b3543f;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,0.6);color:#f0e9e7;font-size:14px;line-height:1.5;text-align:left",
  );

  const h = doc.createElement("div");
  h.textContent = title;
  h.setAttribute("style", "font-size:17px;font-weight:600;color:#fff;margin-bottom:8px");

  const p = doc.createElement("div");
  p.textContent = body;
  p.setAttribute("style", "color:#d8cfcc;margin-bottom:18px");

  const row = doc.createElement("div");
  row.setAttribute("style", "display:flex;gap:8px;flex-wrap:wrap");

  const actions =
    Array.isArray(opts.actions) && opts.actions.length
      ? opts.actions
      : defaultActionsForKind(opts.kind);

  // R6 calm: one filled action per card — the first `primary` flag wins; the
  // rest render as outline links.
  let loudTaken = false;
  for (const a of actions) {
    const primary = Boolean(a.primary) && !loudTaken;
    if (primary) loudTaken = true;
    const b = overlayButton(doc, a.label, {
      primary,
      onClick: () => {
        try { a.onClick?.(); } catch { /* action must not throw */ }
      },
    });
    row.appendChild(b);
  }
  row.appendChild(pathwayButton("Open Help →", { id: "help" }, { document: doc }));
  row.appendChild(pathwayButton("Open Chat →", { id: "chat" }, { document: doc }));

  card.appendChild(h);
  card.appendChild(p);
  card.appendChild(row);
  overlay.appendChild(card);
  host.appendChild(overlay);
  return overlay;
}

/** Remove the boot-error notice if present. */
export function clearBootError(doc) {
  const d = doc || (typeof document !== "undefined" ? document : null);
  if (!d) return;
  const existing = d.getElementById(NOTICE_ID);
  if (existing && existing.parentElement) {
    existing.parentElement.removeChild(existing);
  }
}

export default { showBootError, clearBootError, resolveBootErrorText };
