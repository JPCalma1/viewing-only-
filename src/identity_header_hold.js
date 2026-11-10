/**
 * lastMe hold: mid-session /v1/me blip only.
 * Not a session after logout or Entra account switch.
 */
import { getActiveAccount } from "./auth.js";
import {
  clearBidWorkspaceMemory,
  rememberBidWorkspaceAccess,
} from "./bid_prefix_workspace.js";
import { credentialsAreFresh } from "./credential_session.js";

function _upnKey(raw) {
  return String(raw || "").trim().toLowerCase();
}

export function nextHeldPrincipal(me, lastMe) {
  if (!credentialsAreFresh()) {
    clearBidWorkspaceMemory();
    return { shownMe: null, lastMe: null };
  }
  if (me) {
    rememberBidWorkspaceAccess(me.project_access);
    return { shownMe: me, lastMe: me };
  }
  const acc = _upnKey(getActiveAccount()?.username);
  const held = _upnKey(lastMe?.email || lastMe?.subject || lastMe?.username);
  if (acc && held && acc !== held) {
    clearBidWorkspaceMemory();
    return { shownMe: null, lastMe: null };
  }
  return { shownMe: lastMe || null, lastMe };
}
