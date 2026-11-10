/**
 * List polls stop after HTTP 401 "token expired" until this tab signs in.
 * The flag lives on window so the header poll can see it without pulling
 * this module into the entry bundle.
 */

const KEY = "__ph";

function view() {
  return typeof window !== "undefined" ? window : globalThis;
}

export function gatewayPollHeld() {
  try {
    return Boolean(view()[KEY]);
  } catch {
    return false;
  }
}

export function holdGatewayPollUntilSignedIn() {
  try {
    view()[KEY] = true;
  } catch {
    /* a missing window cannot poll */
  }
}

export function releaseGatewayPoll() {
  try {
    view()[KEY] = false;
  } catch {
    /* ignore */
  }
}

/** @param {() => void} fn @returns {boolean} */
export function runIfGatewayPollAllowed(fn) {
  if (gatewayPollHeld()) return false;
  fn();
  return true;
}

try {
  view().addEventListener?.("luxon:auth-fresh", releaseGatewayPoll);
} catch {
  /* sign-in still clears the flag when this module is loaded */
}
