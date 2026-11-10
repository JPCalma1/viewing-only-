/**
 * In-memory workspace session hold.
 *
 * First mint wins for the page session until logout. beginLocalLogout /
 * other-tab logout drop the hold so SharePoint cannot keep
 * "Signed in as" the pre-logout UPN. Does not revoke other devices.
 */
import { fromEntraAccount, fromSoftIdentity } from "./workspace/integration_session.js";
import { subscribeAuthSession } from "./credential_session.js";

let _session = null;

function forgetDiagnosticGlobal() {
  try {
    if (typeof window !== "undefined") window.__luxonWorkspaceSession = null;
  } catch {
    /* diagnostic global only */
  }
}

export function heldWorkspaceSession() {
  return _session;
}

export function dropWorkspaceSession() {
  _session = null;
  forgetDiagnosticGlobal();
  return null;
}

export function holdWorkspaceSession(session) {
  _session = session || null;
  try {
    if (typeof window !== "undefined") window.__luxonWorkspaceSession = _session;
  } catch {
    /* diagnostic global only */
  }
  return _session;
}

subscribeAuthSession((detail) => {
  if (detail?.type !== "logout") return;
  dropWorkspaceSession();
});

export function openWorkspaceSession({ mint, getAccount, readSoft, now } = {}) {
  if (_session) return _session;
  const session =
    typeof mint === "function"
      ? mint()
      : fromEntraAccount(typeof getAccount === "function" ? getAccount() : null, now) ||
        fromSoftIdentity(typeof readSoft === "function" ? readSoft() : null, now);
  return holdWorkspaceSession(session);
}
