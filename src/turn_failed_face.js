/**
 * Turn-failed face — when a turn of the loop breaks, say the disease and the fix
 * (FABLE_3_0 B2 · goal G9: "when it broke, it said so").
 *
 * Three legs can fail mid-turn: Process (the publish runner), Return (the
 * SharePoint write), Pull (Microsoft Graph). Each used to surface a raw
 * message — "HTTP 502", "fetch failed", "Microsoft Graph … HTTP 429" — with
 * no fix and no count. This leaf classifies the raw error into one sentence
 * with the disease and the fix, names the pathway, and counts it as
 * `integration_fail:{leg}_{disease}` so Platform Command and the Chat doctor
 * can see the week's breakage. Never hides the raw message (it rides as
 * detail); never invents a cause it cannot read from the error.
 */

import { tr } from "./i18n.js";
import { noteFriction } from "./friction_evidence.js";

/** @typedef {"process"|"return"|"pull"} TurnLeg */

const RULES = [
  // leg, disease id, matcher, sentence (disease — fix), pathway
  // Gateway detail only. A Graph 403 accessDenied is not this disease.
  ["process", "session_rejected", /bad token|missing bearer|expired token|token expired/i,
    "The gateway rejected this session — sign in again. Process did not start.", "chat"],
  ["pull", "session_rejected", /bad token|missing bearer|expired token|token expired/i,
    "The gateway rejected this session — sign in again. The folder list did not load.", "chat"],
  ["return", "session_rejected", /bad token|missing bearer|expired token|token expired/i,
    "The gateway rejected this session — sign in again. Return did not start.", "chat"],
  ["process", "deploy_draining", /workers are draining/i,
    "Process did not start — the publish runner is finishing work already running so it can update. Retry after that deploy finishes. Nothing new was left running.", "versions"],
  ["process", "runner_unreachable", /\b(502|503|504)\b|ECONN|ETIMEDOUT|timed? ?out|fetch failed|network|unreachable|Failed to fetch/i,
    "The publish runner did not answer — Process did not start. Retry request first; if it repeats, the droplet is down (ops, not your file).", "versions"],
  ["process", "refused", /\b(409|422)\b|refused|invalid|not a file|unsupported/i,
    "Process refused the input — {detail}. Fix the file named, then Retry request first.", "versions"],
  ["process", "unauthorised", /\b(401|403)\b|unauthori[sz]ed|forbidden/i,
    "Process could not be started with your role — sign in again, or ask an approver to run it.", "versions"],
  ["process", "stopped_midway", /partial|mid-?way|incomplete|killed|interrupted|OOM|out of memory/i,
    "Process stopped mid-way — outputs may be partial. Request reprocess writes a fresh receipt; the ledger says what landed.", "versions"],
  ["return", "site_ids_empty", /SITE_IDS allowlist empty/i,
    "Return waits: the site allowlist is empty — ops adds OPENCLAW_SHAREPOINT_SITE_IDS; download meanwhile.", "withdraw"],
  ["return", "auth_missing", /SharePoint auth|TENANT\/CLIENT\/SECRET/i,
    "Return waits: SharePoint app credentials missing — ops sets the Graph app trio; download meanwhile.", "withdraw"],
  ["return", "lane_off", /\b404\b|disabled|not enabled|OPENCLAW_SHAREPOINT_RETURN/i,
    "Return is off on this platform — download the pack instead; the note under Return names which wait.", "withdraw"],
  ["return", "write_consent", /consent|write access|Files\.ReadWrite|Sign in with Microsoft and accept/i,
    "Return needs SharePoint write access (Files.ReadWrite.All). Sign in and accept write access, then Return again.", "withdraw"],
  ["return", "delegated_permission", /Graph 403|accessDenied|cannot write that library|your Microsoft account cannot/i,
    "Your Microsoft account cannot write that library. Sign in again and accept Files.ReadWrite.All, or ask the owner to share it, then Return again.", "withdraw"],
  ["return", "site_not_allowlisted", /allowlist|SITE_IDS|not allowed/i,
    "Return refused: this library is not on the platform's site allowlist — ops adds the site (OPENCLAW_SHAREPOINT_SITE_IDS); download meanwhile.", "withdraw"],
  ["return", "throttled", /\b429\b|throttl/i,
    "SharePoint is throttling the Return write — wait a minute and Return again; already-written files are kept.", "withdraw"],
  ["return", "open_decision", /still proposed|Decisions not read/i,
    "Return waits on an open decision — Approve or Reject it in Decision Space. This pack does not leave while that row is still proposed.", "decision_space"],
  ["return", "empty_pack", /no files to return|stays 0 of 0/i,
    "This pack has no files to return. Create a new draft from a Scope that shows files on this bid, Approve that pack, then Return. Retrying this pack stays 0 of 0.", "withdraw"],
  ["return", "write_failed", /\b(5\d\d)\b|failed|error/i,
    "The Return write failed — {detail}. Return again to retry the failed files; the files stay in this bid.", "withdraw"],
  ["pull", "graph_throttled", /\b429\b|throttl/i,
    "Microsoft Graph is throttling this pull — wait a minute and pull again; a whole library can use the server lane.", "bid"],
  ["pull", "graph_forbidden", /\b403\b|accessDenied|forbidden/i,
    "SharePoint refused one folder for your sign-in — the rest still pulled; ask the library owner for access, or pull that folder from your own library.", "bid"],
  ["pull", "graph_unreachable", /\b(502|503|504)\b|fetch failed|network|ETIMEDOUT/i,
    "Microsoft Graph did not answer — the pull did not finish. Pull again; nothing was half-staged.", "bid"],
];

/**
 * Classify a raw error on one leg.
 * @param {TurnLeg} leg
 * @param {unknown} error Error | string | { message }
 * @returns {{ leg: TurnLeg, disease: string, text: string, detail: string, pathway: string, friction: string }}
 */
export function turnFailureView(leg, error) {
  const raw = error == null ? "" : String(typeof error === "string" ? error : error?.message || error).trim();
  const detail = raw.slice(0, 160);
  for (const [l, disease, rx, sentence, pathway] of RULES) {
    if (l !== leg) continue;
    if (rx.test(raw)) {
      return {
        leg,
        disease,
        text: tr(sentence).replace("{detail}", detail || tr("no detail from the gateway")),
        detail,
        pathway,
        friction: `integration_fail:${leg}_${disease}`,
      };
    }
  }
  const generic = {
    process: "Process failed — {detail}. Retry request first; if it repeats, open Live Bid Package and read the receipt.",
    return: "Return failed — {detail}. Return again to retry; the files stay in this bid.",
    pull: "The pull failed — {detail}. Pull again, or add the files From my computer.",
  }[leg];
  return {
    leg,
    disease: "unknown",
    text: tr(generic).replace("{detail}", detail || tr("no detail from the gateway")),
    detail,
    pathway: leg === "process" ? "versions" : leg === "return" ? "withdraw" : "bid",
    friction: `integration_fail:${leg}_unknown`,
  };
}

/**
 * Classify and count — one call at the catch site.
 * @param {TurnLeg} leg
 * @param {unknown} error
 * @param {string} [panel] friction panel id
 */
export function noteTurnFailure(leg, error, panel = "") {
  const view = turnFailureView(leg, error);
  try {
    noteFriction(view.friction, panel || leg);
  } catch {
    /* side hook — never fails the face */
  }
  return view;
}

export default { noteTurnFailure, turnFailureView };
