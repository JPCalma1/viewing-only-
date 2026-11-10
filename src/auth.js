/**
 * Microsoft Entra ID (Azure AD) authentication for the xeokit viewer.
 *
 * Why this module exists
 * ======================
 *
 * The viewer is the single ingest portal for Luxos (PRD §2). Right now
 * anyone who reaches the URL can upload bid files and read every
 * published artifact through the gateway. For the MDCC deployment we
 * gate the viewer behind Microsoft Entra ID, restricted to
 * ``@mdcc.com.ph`` accounts.
 *
 * Design rules
 * ============
 *
 * 1. **Opt-in via build-time env vars.** If ``VITE_ENTRA_CLIENT_ID`` or
 *    ``VITE_ENTRA_TENANT_ID`` is unset at build time, this module
 *    short-circuits: ``bootstrapAuth()`` resolves immediately with
 *    ``{ enabled: false }`` and the viewer mounts as before. We never
 *    silently break the existing dev flow.
 *
 * 2. **Domain enforcement.** ``VITE_ENTRA_REQUIRED_DOMAIN`` (default
 *    empty) is a comma-separated host allowlist. MDCC default
 *    ``mdcc.com.ph``. Invited firms append their host. B2B ``#EXT#``
 *    guest UPNs match. A non-matching account signs out immediately.
 *
 * 3. **No tokens in console output.** We never log the access token or
 *    id_token payload; only the account ``username`` (the user's UPN).
 *
 * 4. **Redirect flow, not popup — on user gesture.** Popup auth is blocked
 *    by modern browsers unless opened from a click. Cold load does **not**
 *    auto-redirect: anonymous visitors see the public MDCC landing; the
 *    ``loginWithMicrosoft()`` CTA (or ``luxon:request-sign-in``) starts
 *    ``loginRedirect``. Returning sessions still resume silently.
 *
 * What the operator must do
 * =========================
 *
 * Register an "Entra ID app" in the MDCC tenant (see
 * ``LUXOS_OPERATOR_RUNBOOK.md`` §11), copy the client ID + tenant ID,
 * and set the three ``VITE_ENTRA_*`` env vars on the App Platform
 * static_site component before the next build.
 */

import { entraUpnDomainAllowed } from "./entra_domain.js";
import {
  acceptTokenIfSessionFresh,
  beginLocalLogout,
  credentialsAreFresh,
  currentAuthEpoch,
  markAuthCredentialsFresh,
  subscribeAuthSession,
} from "./credential_session.js";
import {
  clearAuthLoginAttempt,
  redirectMayMintSession,
  stampAuthLoginAttempt,
} from "./auth_login_stamp.js";

/** Read-only environment view; isolated so unit tests can inject. */
function readBuildEnv() {
  const env = import.meta.env || {};
  return {
    clientId: String(env.VITE_ENTRA_CLIENT_ID || "").trim(),
    tenantId: String(env.VITE_ENTRA_TENANT_ID || "common").trim(),
    redirectUri: String(env.VITE_ENTRA_REDIRECT_URI || "").trim(),
    requiredDomain: String(env.VITE_ENTRA_REQUIRED_DOMAIN || "").trim().toLowerCase(),
    dpaUrl: String(env.VITE_DPA_URL || "").trim(),
  };
}

/** True when the build was configured with at least clientId + tenantId. */
export function isAuthEnabled() {
  const e = readBuildEnv();
  return Boolean(e.clientId && e.tenantId);
}

/**
 * Check whether ``upn`` matches the required domain.
 *
 * * Empty ``requiredDomain`` accepts everyone (single-tenant orgs that
 *   already restrict via Azure AD configuration).
 * * Comma-separated hosts + B2B ``#EXT#`` guests — see ``entra_domain.js``.
 *
 * @param {string} upn  e.g. ``"jane.doe@mdcc.com.ph"``
 * @param {string} requiredDomain  e.g. ``"mdcc.com.ph,studio.example"``
 * @returns {boolean}
 */
export function accountDomainAllowed(upn, requiredDomain) {
  return entraUpnDomainAllowed(upn, requiredDomain);
}

let _pca = null;
let _initPromise = null;

/** Labelled Graph token for a build with no Entra client. Not an employee session. */
export const LAB_GRAPH_ASSERTION_KEY = "luxon.lab.graphAssertion";

export function readLabelledGraphAssertion() {
  if (isAuthEnabled()) return "";
  try {
    return String(sessionStorage.getItem(LAB_GRAPH_ASSERTION_KEY) || "").trim();
  } catch {
    return "";
  }
}

function refuseStaleBootstrap(out) {
  if (out?.account && !credentialsAreFresh() && !redirectMayMintSession()) {
    return { enabled: true, account: null };
  }
  return out;
}

function dropActiveAccount() {
  if (!_pca) return;
  try {
    _pca.setActiveAccount(null);
  } catch {
    /* ignore */
  }
}

subscribeAuthSession((detail) => {
  if (detail?.type !== "logout") return;
  _initPromise = null;
  dropActiveAccount();
});

async function loadPublicClientApplication() {
  const mod = await import("@azure/msal-browser");
  return mod.PublicClientApplication;
}

function entraRedirectUri(cfg) {
  return cfg.redirectUri || (typeof window !== "undefined" ? window.location.origin : "");
}

async function buildPca(cfg) {
  const PublicClientApplication = await loadPublicClientApplication();
  return new PublicClientApplication({
    auth: {
      clientId: cfg.clientId,
      authority: `https://login.microsoftonline.com/${cfg.tenantId}`,
      redirectUri: entraRedirectUri(cfg),
    },
    cache: {
      // localStorage so multiple windows/tabs share the Entra session
      // (sessionStorage forced a re-login per window and blocked multi-bid work).
      cacheLocation: "localStorage",
      storeAuthStateInCookie: false,
    },
  });
}

/**
 * Initialise auth. Resolves with:
 *
 *   { enabled: false }                          if env vars are unset
 *   { enabled: true, account: AccountInfo }     after successful login
 *   throws Error('domain_not_allowed')          if the signed-in UPN
 *                                               does not match the
 *                                               required domain
 *
 * Call once at app startup before mounting the rest of the viewer.
 */
export async function bootstrapAuth() {
  if (_initPromise) return _initPromise.then(refuseStaleBootstrap);
  _initPromise = (async () => {
    const cfg = readBuildEnv();
    if (!cfg.clientId || !cfg.tenantId) {
      return { enabled: false };
    }
    _pca = await buildPca(cfg);
    await _pca.initialize();

    // Handle the post-redirect callback if we're returning from Microsoft.
    let result = null;
    try {
      result = await _pca.handleRedirectPromise();
    } catch (e) {
      console.error("[entra-auth] handleRedirectPromise failed:", e?.message || e);
      throw new Error("auth_redirect_failed");
    }

    let account = result?.account || _pca.getActiveAccount();
    if (!account) {
      const all = _pca.getAllAccounts();
      account = all && all.length ? all[0] : null;
    }
    if (account) _pca.setActiveAccount(account);

    if (account && !redirectMayMintSession()) {
      dropActiveAccount();
      return { enabled: true, account: null };
    }

    if (!account) {
      // No prior session — stay on the public landing. Sign-in starts from
      // loginWithMicrosoft() (CTA / luxon:request-sign-in), not auto-redirect.
      return { enabled: true, account: null };
    }

    const upn = account.username || "";
    if (!accountDomainAllowed(upn, cfg.requiredDomain)) {
      console.error(
        `[entra-auth] account ${upn} not in required domain ${cfg.requiredDomain}; signing out`,
      );
      beginLocalLogout({ reason: "domain_not_allowed" });
      try {
        await _pca.logoutRedirect({
          account,
          postLogoutRedirectUri: entraRedirectUri(cfg),
        });
      } catch {
        /* if logoutRedirect itself fails we still want to throw below */
      }
      throw new Error("domain_not_allowed");
    }
    if (!redirectMayMintSession()) {
      dropActiveAccount();
      return { enabled: true, account: null };
    }
    markAuthCredentialsFresh();
    const { ensureDpaConsent } = await import("./auth_dpa.js");
    await ensureDpaConsent(cfg.dpaUrl);
    return { enabled: true, account };
  })();
  return _initPromise.then(refuseStaleBootstrap);
}

export function ensureDpaConsent(dpaUrl) {
  return import("./auth_dpa.js").then(({ ensureDpaConsent: run }) => run(dpaUrl));
}

/** Return the active account, or null if not yet authenticated. */
export function getActiveAccount() {
  if (!_pca) return null;
  if (!credentialsAreFresh() && !redirectMayMintSession()) return null;
  return _pca.getActiveAccount();
}

/**
 * Interactive Microsoft sign-in (redirect). Call from a user gesture —
 * public landing CTA or ``luxon:request-sign-in``. No-op path throws when
 * Entra env vars are unset.
 * @returns {Promise<void>}
 */
export async function loginWithMicrosoft() {
  const cfg = readBuildEnv();
  if (!cfg.clientId || !cfg.tenantId) {
    throw new Error("auth_not_configured");
  }
  if (!_pca) {
    _pca = await buildPca(cfg);
    await _pca.initialize();
  }
  stampAuthLoginAttempt();
  try {
    await _pca.loginRedirect({
      scopes: GATEWAY_ID_SCOPES,
      prompt: "select_account",
    });
  } catch (e) {
    clearAuthLoginAttempt();
    throw e;
  }
}

/**
 * End this browser's Luxon credential use, then Microsoft redirect.
 * Local clear always runs first — even if MSAL is absent or logout fails.
 * Does not revoke tokens on other devices.
 */
export async function signOut() {
  const acc = _pca ? _pca.getActiveAccount() : null;
  beginLocalLogout({ reason: "sign_out" });
  if (_pca) {
    try {
      _pca.setActiveAccount(null);
    } catch {
      /* ignore */
    }
    try {
      await _pca.clearCache?.();
    } catch {
      /* ignore */
    }
  }
  if (!_pca || !acc) return;
  const cfg = readBuildEnv();
  try {
    await _pca.logoutRedirect({
      account: acc,
      postLogoutRedirectUri: entraRedirectUri(cfg),
    });
  } catch {
    /* local logout already ended this browser's credential use */
  }
}

function needsInteractiveGrant(e) {
  const s = `${e?.errorCode || ""} ${e?.name || ""}`;
  return /interaction_required|consent_required|login_required|InteractionRequiredAuthError/i.test(
    s,
  );
}

/**
 * Acquire an access token for downstream API calls. Falls back to
 * ``acquireTokenRedirect`` if silent auth needs consent or interaction.
 *
 * Returns ``null`` if auth is disabled (callers should treat this as
 * "no bearer to attach").
 */
export async function getAccessToken(scopes = ["User.Read"]) {
  if (!_pca || !credentialsAreFresh()) {
    if (!isAuthEnabled()) {
      const labelled = readLabelledGraphAssertion();
      if (labelled) return labelled;
    }
    return null;
  }
  const account = _pca.getActiveAccount();
  if (!account) return null;
  const epochAtStart = currentAuthEpoch();
  try {
    const r = await _pca.acquireTokenSilent({ account, scopes });
    return acceptTokenIfSessionFresh(r?.accessToken || null, epochAtStart);
  } catch (e) {
    if (!credentialsAreFresh() || currentAuthEpoch() !== epochAtStart) return null;
    // First Graph call after a User.Read-only login is consent_required,
    // not only interaction_required. Missing that left Open my SharePoint
    // with a null token and an empty folder.
    if (needsInteractiveGrant(e)) {
      try {
        await _pca.acquireTokenRedirect({ account, scopes });
      } catch {
        /* redirect re-enters bootstrapAuth */
      }
    }
    return null;
  }
}

/**
 * Same scopes as Sign in. A silent request for only openid/profile/email
 * misses the login cache entry. Pull still renews User.Read, so SharePoint
 * succeeds while Open Bid never sends a gateway request.
 *
 * The gateway bearer is the ID token (audience = this app). Never send the
 * Graph access token.
 */
const GATEWAY_ID_SCOPES = ["openid", "profile", "email", "User.Read"];

/**
 * Acquire the Entra **ID token** for authenticating to the Luxon gateway.
 *
 * Why the ID token (not getAccessToken): an access token for ``User.Read`` is
 * audienced to **Microsoft Graph**, which our own gateway cannot (and should
 * not) validate. The ID token is audienced to **this app's client ID**, so the
 * gateway validates it with ``OPENCLAW_ENTRA_AUDIENCE = <client id>``.
 *
 * Returns ``null`` when auth is disabled or no account is signed in (callers
 * then fall back to a manually-pasted bearer, or treat it as unconfigured).
 */
export async function getIdToken() {
  if (!_pca || !credentialsAreFresh()) return null;
  const account = _pca.getActiveAccount();
  if (!account) return null;
  const scopes = GATEWAY_ID_SCOPES;
  const epochAtStart = currentAuthEpoch();
  try {
    let r = await _pca.acquireTokenSilent({ account, scopes });
    if (!r?.idToken) {
      r = await _pca.acquireTokenSilent({ account, scopes, forceRefresh: true });
    }
    return acceptTokenIfSessionFresh(r?.idToken || null, epochAtStart);
  } catch (e) {
    if (!credentialsAreFresh() || currentAuthEpoch() !== epochAtStart) return null;
    if (needsInteractiveGrant(e)) {
      try {
        await _pca.acquireTokenRedirect({ account, scopes });
      } catch {
        /* redirect will re-enter bootstrapAuth; nothing to return here */
      }
    }
    return null;
  }
}
