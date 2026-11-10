/**
 * Workspace integration truth — why SharePoint actually failed, said aloud.
 *
 * Jailbreak case JB-1 (ARTIFACT_JAILBREAKS.md): the picker painted ONE generic
 * "sign in again" line for five different diseases, so operators re-signed-in
 * at walls where sign-in was not the problem, and Chat could only recite the
 * static recipe. This module classifies a browse/pull failure into its named
 * disease and caches the latest truth so the Chat workspace doctor answers
 * from live evidence instead of a map. Pure + DOM-free; the picker owns paint.
 */

/** The named diseases — each face says its own fix (never one generic line). */
export const WORKSPACE_FAILURES = Object.freeze({
  signed_out: Object.freeze({
    face:
      "You are not signed in with a Microsoft account, so there are no files to browse. Sign in with your MDCC Microsoft account (top right), then Open my SharePoint again.",
    pathwayId: "bid_upload",
    pathwayLabel: "From my computer →",
  }),
  consent_missing: Object.freeze({
    face:
      "Microsoft has not granted file access to this app yet. Click Open my SharePoint again and ACCEPT the Microsoft permission prompt — if no prompt appears, your browser blocked the popup: allow popups for this site and retry. Signing out will not fix this.",
    pathwayId: "bid_upload",
    pathwayLabel: "From my computer →",
  }),
  permission: Object.freeze({
    face:
      "Your Microsoft account is signed in, but it does not have permission for this library. This is a SharePoint share setting, not a platform error — ask the project admin to share the library with your MDCC account. Other libraries you do have may still open.",
    pathwayId: "bid_upload",
    pathwayLabel: "From my computer →",
  }),
  gateway_not_connected: Object.freeze({
    face:
      "The platform connection is not set, so the shared SharePoint lane cannot be reached. This is the IT connection check: open Chat → Settings and set the Service URL, then retry.",
    pathwayId: "llm",
    pathwayLabel: "Open Chat settings →",
  }),
  graph_error: Object.freeze({
    face:
      "Microsoft's file service returned an error (not a 401 or 403 in this response). Retry; re-signing-in will not help this response. If it keeps failing, work continues from your computer.",
    pathwayId: "bid_upload",
    pathwayLabel: "From my computer →",
  }),
  throttled: Object.freeze({
    face:
      "Microsoft asked this folder list to wait (HTTP 429). That is a throttle, not a permission check. Re-signing-in will not help a throttle. Wait, then retry the folder list.",
    pathwayId: "bid_upload",
    pathwayLabel: "Retry from Add Files →",
    pathwayRoute: "sharepoint",
  }),
  network: Object.freeze({
    face:
      "The browser could not reach Microsoft's file service. This response has no permission result and does not say whether signing in again would help. Check the connection, then retry the folder list.",
    pathwayId: "bid_upload",
    pathwayLabel: "Retry from Add Files →",
    pathwayRoute: "sharepoint",
  }),
  binding_unread: Object.freeze({
    face:
      "Could not read this bid's saved SharePoint binding. Retry the folder list. This response is not a permission result.",
    pathwayId: "bid_upload",
    pathwayLabel: "Retry from Add Files →",
    pathwayRoute: "sharepoint",
  }),
  browse_empty: Object.freeze({
    face:
      "This bid's SharePoint folder is not open yet. Bind the folder, then open it. Tenant browse being empty is not a Microsoft permission result.",
    pathwayId: "bid_upload",
    pathwayLabel: "Bind the folder →",
    pathwayRoute: "sharepoint",
  }),
  outside_bind: Object.freeze({
    face:
      "That folder is outside this bid's SharePoint bind. Open the folder that was bound, or Bind the folder you mean to pull from.",
    pathwayId: "bid_upload",
    pathwayLabel: "Bind the folder →",
    pathwayRoute: "sharepoint",
  }),
  bid_role: Object.freeze({
    face:
      "This account cannot open that bid's SharePoint folder. Switch to a bid this account can view, then open the folder again.",
    pathwayId: "versions",
    pathwayLabel: "Switch in Versions →",
  }),
  no_bid: Object.freeze({
    face:
      "No bid is open for this folder list. Name the destination bid, then open the folder again.",
    pathwayId: "bid_upload",
    pathwayLabel: "Name this bid →",
    pathwayRoute: "sharepoint",
  }),
  bid_switched: Object.freeze({
    face:
      "This folder list started on another bid. The files from that request were not shown. Open the folder again for the bid you are on.",
    pathwayId: "versions",
    pathwayLabel: "Switch in Versions →",
  }),
  session_rejected: Object.freeze({
    face:
      "The gateway rejected this session — bad token or missing bearer. Sign in again. This response is not a SharePoint library permission and does not say the share failed.",
    pathwayId: "chat",
    pathwayLabel: "Open Chat →",
  }),
  unknown: Object.freeze({
    face:
      "Could not open your Microsoft files. Retry Open my SharePoint once; if it fails again, work continues from your computer and the exact error is on this message (hover).",
    pathwayId: "bid_upload",
    pathwayLabel: "From my computer →",
  }),
});

/**
 * Name the disease from the failure the provider threw.
 * @param {unknown} error Error (or string) from listLibraries/listFolder/getItem
 * @param {{ signedIn?: boolean }} [ctx]
 * @returns {{ id: string, face: string, pathwayId: string, pathwayLabel: string, detail: string }}
 */
export function classifyWorkspaceFailure(error, ctx = {}) {
  const msg = String((error && error.message) || error || "");
  const m = msg.toLowerCase();
  let id = "unknown";
  if (ctx.signedIn === false || (error && error.signedOut)) {
    id = "signed_out";
  } else if (m.includes("no bid is open")) {
    id = "no_bid";
  } else if (m.includes("started on another bid")) {
    id = "bid_switched";
  } else if (m.includes("outside_bind") || m.includes("outside this bid")) {
    id = "outside_bind";
  } else if (
    m.includes("bid_forbidden") ||
    m.includes("viewer role required") ||
    m.includes("cannot open that bid")
  ) {
    id = "bid_role";
  } else if (m.includes("could not read this bid")) {
    id = "binding_unread";
  } else if (
    m.includes("tenant browse is empty") ||
    m.includes("bind a library url") ||
    m.includes("bind this bid")
  ) {
    id = "browse_empty";
  } else if (m.includes("bad token") || m.includes("missing bearer") || m.includes("expired token") || m.includes("token expired")) {
    id = "session_rejected";
  } else if (m.includes("did not grant file access") || /aadsts|interaction_required|consent/i.test(m)) {
    id = "consent_missing";
  } else if (/http 401/.test(m)) {
    id = "consent_missing";
  } else if (/http 403/.test(m)) {
    id = "permission";
  } else if (m.includes("not connected") && m.includes("service url")) {
    id = "gateway_not_connected";
  } else if (m.includes("throttl") || /http 429/.test(m)) {
    id = "throttled";
  } else if (/failed to fetch|networkerror|load failed/i.test(m)) {
    id = "network";
  } else if (/http 5\d\d/.test(m)) {
    id = "graph_error";
  }
  const known = WORKSPACE_FAILURES[id] || WORKSPACE_FAILURES.unknown;
  return { id, ...known, detail: msg };
}

// ---- cached truth (what the Chat doctor reads) -----------------------------

let _truth = null;

/**
 * Record the latest workspace attempt — the picker calls this on every browse
 * (ok or failed) so "why won't SharePoint open?" answers from what actually
 * happened, not a recipe. Advisory cache; never throws.
 * @param {{ lane?: string, ok: boolean, failure?: object|null }} t
 */
export function noteWorkspaceTruth(t) {
  try {
    _truth = {
      lane: String((t && t.lane) || ""),
      ok: Boolean(t && t.ok),
      failure: (t && t.failure) || null,
      at: Date.now(),
    };
  } catch {
    /* advisory */
  }
}

/** @returns {{ lane: string, ok: boolean, failure: object|null, at: number } | null} */
export function readWorkspaceTruth() {
  return _truth;
}

export function _resetWorkspaceTruthForTests() {
  _truth = null;
}

