/**
 * Soft MDCC email sign-in (passwordless, identity-only).
 *
 * Why this exists
 * ===============
 * The viewer has exactly two auth postures today: full Microsoft Entra ID
 * (`auth.js`, needs an Azure app registration + the `VITE_ENTRA_*` env vars)
 * or nothing at all -- the identity header just reads "Not signed in" and
 * there is no way to say "I am jane@mdcc.com.ph". For internal MDCC use and
 * demos that's a hard sell: people want to sign in with their work email
 * without standing up Azure or remembering a password.
 *
 * This module adds a lightweight "soft" sign-in: enter an `@mdcc.com.ph`
 * email, no password, and the viewer remembers who you are (localStorage)
 * for attribution + a friendly identity header.
 *
 * Security posture (important)
 * ============================
 * Soft sign-in is **identity/attribution only** -- it is deliberately NOT a
 * security boundary and grants NO act capabilities:
 *   - It only activates when Entra is NOT configured (`auth.js isAuthEnabled()`
 *     false); a real deployment still gates the viewer behind Entra.
 *   - The gateway is the source of truth for capability: roles come from
 *     `GET /v1/me` against a real bearer token. Soft sign-in mints no token,
 *     so `/v1/me` still returns nothing and approve / upload / admin stay
 *     gated. A typed-in email cannot escalate anything server-side.
 * In short: it makes the app say "hello, you" without pretending to be auth.
 */

/** localStorage key holding the soft identity record. */
export const SOFT_IDENTITY_KEY = "luxon_soft_identity";

import { entraUpnDomainAllowed } from "./entra_domain.js";

/** Default accepted email domain when no env override is present. */
export const DEFAULT_SOFT_DOMAIN = "mdcc.com.ph";

const MODAL_ID = "luxon-email-signin";
// Pragmatic email shape: one @, a dotted domain, no whitespace. Domain
// allow-listing (below) is the real gate; this just rejects obvious typos.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Resolve the accepted sign-in domain. Precedence:
 *   1. VITE_SOFT_SIGNIN_DOMAIN (explicit soft-signin override)
 *   2. VITE_ENTRA_REQUIRED_DOMAIN (reuse the Entra domain gate; first host if CSV)
 *   3. DEFAULT_SOFT_DOMAIN ("mdcc.com.ph")
 * @param {Record<string, unknown>} [env]
 * @returns {string}
 */
export function softSignInDomain(env) {
  const e = env || (typeof import.meta !== "undefined" ? import.meta.env : null) || {};
  const raw = String(e.VITE_SOFT_SIGNIN_DOMAIN || e.VITE_ENTRA_REQUIRED_DOMAIN || DEFAULT_SOFT_DOMAIN)
    .trim()
    .toLowerCase();
  return raw.split(",")[0].trim() || DEFAULT_SOFT_DOMAIN;
}

/** @param {string} raw @returns {string} */
export function normalizeEmail(raw) {
  return String(raw || "").trim().toLowerCase();
}

/** @param {string} email @returns {boolean} */
export function isValidEmailShape(email) {
  return EMAIL_RE.test(normalizeEmail(email));
}

/**
 * Case-insensitive allowlist (CSV + B2B #EXT#). Same matcher as Entra.
 * Kept free of the MSAL import — uses ``entra_domain.js`` only.
 * @param {string} email
 * @param {string} requiredDomain
 * @returns {boolean}
 */
function emailDomainAllowed(email, requiredDomain) {
  return entraUpnDomainAllowed(email, requiredDomain);
}

/**
 * True when `email` is a well-formed address inside `requiredDomain`.
 * @param {string} email
 * @param {string} requiredDomain
 * @returns {boolean}
 */
export function isAllowedEmail(email, requiredDomain) {
  const e = normalizeEmail(email);
  if (!isValidEmailShape(e)) return false;
  return emailDomainAllowed(e, requiredDomain);
}

function safeStorage(storage) {
  if (storage) return storage;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Read the persisted soft identity, or null.
 * @param {Storage} [storage]
 * @returns {{ email: string, signedInAt: string, kind: string } | null}
 */
export function readSoftIdentity(storage) {
  const s = safeStorage(storage);
  try {
    const raw = s && s.getItem(SOFT_IDENTITY_KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (obj && typeof obj === "object" && typeof obj.email === "string" && obj.email) {
      return obj;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Persist a soft identity for `email`. Returns the stored record.
 * @param {string} email
 * @param {Storage} [storage]
 * @returns {{ email: string, signedInAt: string, kind: string }}
 */
export function writeSoftIdentity(email, storage) {
  const rec = {
    email: normalizeEmail(email),
    signedInAt: new Date().toISOString(),
    kind: "soft",
  };
  const s = safeStorage(storage);
  try {
    s && s.setItem(SOFT_IDENTITY_KEY, JSON.stringify(rec));
  } catch {
    /* storage full / unavailable -> identity is session-less, still fine */
  }
  return rec;
}

/** Forget the soft identity. @param {Storage} [storage] */
export function clearSoftIdentity(storage) {
  const s = safeStorage(storage);
  try {
    s && s.removeItem(SOFT_IDENTITY_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Mount the passwordless sign-in modal into `host`.
 *
 * On a valid `@<requiredDomain>` email it persists the soft identity and
 * calls `onSignIn(record)`; Cancel / Esc / backdrop-click calls `onCancel`.
 * Returns a `{ dispose }` handle. DOM-light + inline-styled to match the
 * guest banner / DPA consent patterns; no framework.
 *
 * @param {{
 *   host?: HTMLElement,
 *   requiredDomain?: string,
 *   storage?: Storage,
 *   onSignIn?: (record: { email: string, signedInAt: string, kind: string }) => void,
 *   onCancel?: () => void,
 * }} [opts]
 * @returns {{ dispose: () => void }}
 */
export function mountEmailSignInModal(opts = {}) {
  const host = opts.host || (typeof document !== "undefined" ? document.body : null);
  if (!host || typeof host.appendChild !== "function") {
    return { dispose: () => {} };
  }
  if (host.querySelector(`#${MODAL_ID}`)) {
    return { dispose: () => {} };
  }
  const requiredDomain = String(opts.requiredDomain || DEFAULT_SOFT_DOMAIN).trim().toLowerCase();
  const onSignIn = typeof opts.onSignIn === "function" ? opts.onSignIn : () => {};
  const onCancel = typeof opts.onCancel === "function" ? opts.onCancel : () => {};

  const overlay = document.createElement("div");
  overlay.id = MODAL_ID;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Sign in with your work email");
  overlay.setAttribute(
    "style",
    [
      "position:fixed",
      "inset:0",
      "z-index:1000",
      "display:flex",
      "align-items:center",
      "justify-content:center",
      "background:rgba(8,10,14,0.6)",
      "backdrop-filter:blur(2px)",
      "font:14px system-ui,-apple-system,sans-serif",
    ].join(";"),
  );

  const card = document.createElement("div");
  card.setAttribute(
    "style",
    [
      "background:#1b1e25",
      "color:#e8eaed",
      "border:1px solid #3a3f4b",
      "border-radius:10px",
      "padding:20px",
      "width:min(380px,92vw)",
      "box-shadow:0 12px 40px rgba(0,0,0,0.45)",
    ].join(";"),
  );

  const h = document.createElement("div");
  h.textContent = "Sign in with your work email";
  h.setAttribute("style", "font-size:17px;font-weight:700;margin-bottom:4px;color:#fff");

  const sub = document.createElement("div");
  sub.textContent = `Use your MDCC work email — no password on this door.`;
  sub.setAttribute("style", "font-size:12.5px;color:#aab2bd;margin-bottom:6px");

  const access = document.createElement("div");
  access.dataset.role = "email-signin-next";
  access.textContent =
    "Next after this email: paste the project's SharePoint folder (Bind), then Pull. Email does not open a bid.";
  access.setAttribute(
    "style",
    "font-size:11.5px;color:#8b93a0;margin:0 2px 13px;line-height:1.45",
  );

  const input = document.createElement("input");
  input.type = "email";
  input.id = `${MODAL_ID}-email`;
  input.placeholder = `you@${requiredDomain}`;
  input.autocomplete = "email";
  input.setAttribute(
    "style",
    [
      "width:100%",
      "box-sizing:border-box",
      "padding:9px 11px",
      "border:1px solid #3a3f4b",
      "border-radius:6px",
      "background:#12151b",
      "color:#fff",
      "font:inherit",
      "outline:none",
    ].join(";"),
  );

  const err = document.createElement("div");
  err.setAttribute("role", "alert");
  err.setAttribute(
    "style",
    "min-height:16px;font-size:12px;color:#ff9a9a;margin:7px 2px 12px",
  );

  const row = document.createElement("div");
  row.setAttribute("style", "display:flex;gap:8px;justify-content:flex-end");

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.textContent = "Cancel";
  cancelBtn.setAttribute(
    "style",
    "background:transparent;color:#aab2bd;border:1px solid #3a3f4b;border-radius:6px;padding:7px 13px;cursor:pointer;font:inherit",
  );

  const goBtn = document.createElement("button");
  goBtn.type = "button";
  goBtn.textContent = "Continue — Bind is next";
  goBtn.setAttribute(
    "style",
    "background:#2c5fb8;color:#fff;border:1px solid #3771d6;border-radius:6px;padding:7px 15px;cursor:pointer;font:inherit;font-weight:600",
  );

  row.append(cancelBtn, goBtn);
  card.append(h, sub, access, input, err, row);
  overlay.appendChild(card);
  host.appendChild(overlay);
  try {
    input.focus();
  } catch {
    /* focus best-effort */
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    try {
      document.removeEventListener("keydown", onKey);
    } catch {
      /* ignore */
    }
    overlay.remove();
  }

  function fail(msg) {
    err.textContent = msg;
    try {
      input.focus();
    } catch {
      /* ignore */
    }
  }

  function submit() {
    const email = normalizeEmail(input.value);
    if (!isValidEmailShape(email)) {
      fail("Enter a valid email address.");
      return;
    }
    if (!isAllowedEmail(email, requiredDomain)) {
      fail(`Sign-in is restricted to @${requiredDomain} emails.`);
      return;
    }
    const record = writeSoftIdentity(email, opts.storage);
    dispose();
    onSignIn(record);
  }

  function cancel() {
    dispose();
    onCancel();
  }

  function onKey(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      cancel();
    } else if (e.key === "Enter" && document.activeElement === input) {
      e.preventDefault();
      submit();
    }
  }

  goBtn.addEventListener("click", submit);
  cancelBtn.addEventListener("click", cancel);
  input.addEventListener("input", () => {
    if (err.textContent) err.textContent = "";
  });
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) cancel();
  });
  document.addEventListener("keydown", onKey);

  return { dispose };
}
