/**
 * Integration workspace session (pure).
 *
 * The "journey integration workspace" needs a stable, identity-bound handle
 * that the coached journey, file provenance, and the signals scorecard can all
 * key off: WHO is in the workspace (their subject UPN) and WHICH workspace it
 * is (a deterministic id derived from that subject). A returning operator maps
 * to the same workspace id, so provenance and history stay coherent.
 *
 * This module is PURE — no DOM, no storage, no event bus, no implicit `Date`
 * (the clock is injected). The host (main.js) is what reads the soft identity,
 * persists the session, and publishes `workspace:session_open`; this file only
 * shapes + validates the data so it stays trivially unit-testable.
 *
 * Auth seam (the deeper-integration point):
 *   This sprint the only identity is the soft MDCC email sign-in
 *   (email_signin.js) — attribution only, no server-trusted capability.
 *   `fromSoftIdentity()` and `fromEntraAccount()` deliberately produce the
 *   SAME session shape, so when real Microsoft Entra delegated auth (auth.js,
 *   `getAccessToken([Sites.Read.All, Files.ReadWrite])`) is switched on later,
 *   the workspace session — and everything keyed off it — flows through
 *   unchanged. Only the `kind` field tells them apart.
 */

/** Bumped if the persisted session shape ever changes. */
export const WORKSPACE_SESSION_VERSION = 1;

/** Identity origins. `soft` = MDCC email (today); `entra` = real delegated (later). */
export const SESSION_KIND = Object.freeze({ SOFT: "soft", ENTRA: "entra" });

/** Normalize a UPN/email to a lowercase, trimmed string. */
export function normalizeUpn(upn) {
  return String(upn == null ? "" : upn)
    .trim()
    .toLowerCase();
}

/**
 * A filesystem/URL-safe slug of a UPN's local part
 * (`jane.doe@mdcc.com.ph` -> `jane-doe`). Falls back to `user` so the slug is
 * never empty.
 */
export function slugifyUpn(upn) {
  const u = normalizeUpn(upn);
  const local = u.includes("@") ? u.slice(0, u.indexOf("@")) : u;
  const slug = local.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug || "user";
}

/** Stable workspace id for a subject (same operator -> same workspace). */
export function deriveWorkspaceId(subjectUpn) {
  return `ws-${slugifyUpn(subjectUpn)}`;
}

/** Friendly display name derived from a UPN when none is supplied. */
export function displayNameFromUpn(upn) {
  const name = slugifyUpn(upn)
    .split("-")
    .filter(Boolean)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(" ");
  return name || "Operator";
}

/**
 * Build a normalized workspace session. Returns `null` when there is no usable
 * subject, so the host can never open an anonymous workspace.
 *
 * @param {{ subjectUpn?: string, displayName?: string, kind?: string,
 *   now?: () => number }} [opts]
 * @returns {{ version: number, subjectUpn: string, displayName: string,
 *   workspaceId: string, kind: string, openedAt: number } | null}
 */
export function createWorkspaceSession({ subjectUpn, displayName, kind, now } = {}) {
  const upn = normalizeUpn(subjectUpn);
  if (!upn) return null;
  const clock = typeof now === "function" ? now : () => Date.now();
  const k = String(kind || SESSION_KIND.SOFT).trim() || SESSION_KIND.SOFT;
  return {
    version: WORKSPACE_SESSION_VERSION,
    subjectUpn: upn,
    displayName: String(displayName || "").trim() || displayNameFromUpn(upn),
    workspaceId: deriveWorkspaceId(upn),
    kind: k,
    openedAt: clock(),
  };
}

/**
 * Soft MDCC email identity (the `email_signin.js` record `{ email, kind }`, or
 * a bare email string) -> workspace session.
 */
export function fromSoftIdentity(record, now) {
  const email =
    record && typeof record === "object" ? record.email : record;
  return createWorkspaceSession({ subjectUpn: email, kind: SESSION_KIND.SOFT, now });
}

/**
 * MSAL/Entra account -> workspace session. SEAM: not exercised until auth.js
 * (real delegated) is enabled, but shaped now so the later flip is a no-op for
 * every downstream consumer.
 */
export function fromEntraAccount(account, now) {
  const a = account && typeof account === "object" ? account : {};
  return createWorkspaceSession({
    subjectUpn: a.username || a.preferred_username || a.upn,
    displayName: a.name,
    kind: SESSION_KIND.ENTRA,
    now,
  });
}

/** Two-letter initials for an avatar chip. */
export function initialsFor(session) {
  const name = session && session.displayName ? String(session.displayName) : "";
  const parts = name.split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Display-friendly projection for chips/headers (never throws). */
export function describeWorkspaceSession(session) {
  if (!session || !session.subjectUpn) return null;
  return {
    label: session.displayName,
    upn: session.subjectUpn,
    workspaceId: session.workspaceId,
    initials: initialsFor(session),
    kindLabel:
      session.kind === SESSION_KIND.ENTRA ? "Microsoft Entra" : "MDCC email",
  };
}

