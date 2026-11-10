/** Entra callback (`code` / `error` / `client_info`) must run before the public door. */

export function isEntraRedirectReturn(href = "") {
  return /[?#&](?:code|error|client_info)=/.test(String(href || ""));
}

/** Cold Arrive may paint before MSAL; demo and Entra return stay on the old order. */
export function shouldPaintPublicLandingBeforeAuth({
  authEnabled = false,
  guestMode = false,
  href = "",
} = {}) {
  return Boolean(authEnabled) && !guestMode && !isEntraRedirectReturn(href);
}
