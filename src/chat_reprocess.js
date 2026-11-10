/**
 * Chat one-call for RUNTIME_FIRST R3: type "reprocess", click once.
 * The click POSTs /v1/runtime/dryrun with trigger=requested. Nothing live.
 */

import { buildDryRunReply, matchDryRunAsk, paintDryRunTurn } from "./chat_dry_run.js";
import { tr } from "./i18n.js";

function _norm(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Imperative reprocess asks only — questions fall through. */
export function matchReprocessAsk(text) {
  const t = _norm(text);
  if (!t) return false;
  if (matchDryRunAsk(text)) return false;
  if (/^(what|what is|whats|why|how|which|ano|anong|bakit|paano)\b/.test(t)) return false;
  if (/\?/.test(String(text || ""))) return false;
  if (/\breprocess\b/.test(t)) return true;
  if (/\brequest reprocess\b/.test(t)) return true;
  return false;
}

export function buildReprocessReply(opts = {}) {
  const base = buildDryRunReply(opts);
  return {
    ...base,
    answer: tr(
      "Request a dry run — never live. Approve the ticket to write live. Click once.",
    ),
    buttonLabel: tr("Request reprocess (sandbox)"),
  };
}

export function paintReprocessTurn(bodyEl, reply, opts = {}) {
  paintDryRunTurn(bodyEl, reply, opts);
}

export default { buildReprocessReply, matchReprocessAsk, paintReprocessTurn };
