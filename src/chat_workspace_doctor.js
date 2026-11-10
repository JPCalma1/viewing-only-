/**
 * Chat workspace doctor — "why won't SharePoint open?" answered from live
 * evidence, not a recipe (jailbreak case JB-1, ARTIFACT_JAILBREAKS.md).
 *
 * The static SharePoint help topic keeps the HOW (where to click); this
 * doctor owns the WHY-IS-IT-FAILING ask: it reads the sign-in state and the
 * latest recorded workspace attempt (workspace_truth.js — the picker notes
 * every browse), names the disease, and says the one fix. Look-only — it
 * never clicks, never retries, never invents a state it did not read.
 */
import { readWorkspaceTruth, WORKSPACE_FAILURES } from "./workspace/workspace_truth.js";
import { isDelegatedWorkspaceAvailable } from "./workspace/delegated_graph_provider.js";
import { tr } from "./i18n.js";

const _SHAREPOINTISH = /\b(sharepoint|share point|onedrive|one drive|microsoft files|workspace|m365|microsoft 365)\b/i;
const _BROKENISH =
  /\b(won'?t|wont|can'?t|cannot|not|hindi|ayaw|di)\s+(be\s+)?(ma)?-?\s*(open|opening|opened|buksan|bumuksan|bukas|load|browse|work|working|gumagana|connect|add files?)\b|\b(fail|fails|failed|failing|error|broken|nag-?error|walang lumalabas|blank|empty list)\b|\bwhy\b.*\b(open|fail|work)\b/i;

/**
 * A problem-shaped SharePoint/workspace ask (EN + Tagalog). How-to asks
 * ("how do I add from sharepoint") stay with the static help topic.
 * @param {string} q
 */
export function matchWorkspaceAsk(q) {
  const text = String(q || "").trim();
  if (!text || text.length > 400) return false;
  if (!_SHAREPOINTISH.test(text)) return false;
  if (/^how\b|paano\b/i.test(text) && !_BROKENISH.test(text)) return false;
  return _BROKENISH.test(text);
}

/**
 * Build the look-only reply from what actually happened.
 * @param {{ signedIn?: boolean, truth?: object|null }} [deps] injected for tests;
 *   defaults read the live MSAL account + the cached workspace truth.
 * @returns {{ answer: string, pathwayId: string }}
 */
export function buildWorkspaceDoctorReply(deps = {}) {
  let signedIn = deps.signedIn;
  if (signedIn == null) {
    try {
      signedIn = isDelegatedWorkspaceAvailable();
    } catch {
      signedIn = null;
    }
  }
  const truth = deps.truth !== undefined ? deps.truth : readWorkspaceTruth();

  const lines = [];
  if (signedIn === true) lines.push(tr("Microsoft sign-in: you are signed in."));
  else if (signedIn === false) lines.push(tr("Microsoft sign-in: you are NOT signed in — that alone keeps SharePoint closed."));
  else lines.push(tr("Microsoft sign-in: could not be read from here."));

  if (!truth) {
    lines.push(
      tr("No SharePoint attempt has been recorded this session yet — open Add Files → From SharePoint → Open my SharePoint once, then ask me again and I will read what actually happened."),
    );
  } else if (truth.ok) {
    lines.push(
      tr("Last attempt: SharePoint opened fine. If a later click failed, try it again. The Images picker shows images only; add DWG and PDF files through Add files."),
    );
  } else if (truth.failure) {
    lines.push(`${tr("Last attempt failed —")} ${_nameOf(truth.failure.id)}.`);
    lines.push(tr(truth.failure.face));
    if (truth.failure.detail) lines.push(`${tr("Exact error:")} ${String(truth.failure.detail).slice(0, 160)}`);
  }
  lines.push(tr("I can only look — the clicks stay yours. Files always land From my computer while this is stuck."));
  return {
    answer: lines.join("\n"),
    buttonLabel: tr("Open Add Files"),
    pathwayId: (truth && truth.failure && truth.failure.pathwayId) || "bid_upload",
  };
}

function _nameOf(id) {
  const names = {
    signed_out: tr("you are not signed in"),
    consent_missing: tr("Microsoft has not granted file access yet"),
    permission: tr("your account lacks permission for that library"),
    gateway_not_connected: tr("the platform connection is not set (IT check)"),
    graph_error: tr("Microsoft returned an error status"),
    binding_unread: tr("the saved SharePoint binding could not be read"),
    browse_empty: tr("the bound folder was not opened — tenant browse is empty"),
    throttled: tr("Microsoft asked us to wait — not a permission check"),
    network: tr("the browser could not reach Microsoft"),
    outside_bind: tr("that folder is outside this bid's bind"),
    bid_role: tr("this account cannot open that bid"),
    no_bid: tr("no bid is open for this folder list"),
    bid_switched: tr("the folder list started on another bid"),
    unknown: tr("an unrecognized error"),
  };
  return names[id] || names.unknown;
}

export { WORKSPACE_FAILURES };
export default { matchWorkspaceAsk, buildWorkspaceDoctorReply };
