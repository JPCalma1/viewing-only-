/**
 * Decide surface: committed Approve vs the published drawing revision.
 *
 * Command already stamps authorized_revision on issued rows. The named
 * human who must re-Approve lands on Decision Space — that row must
 * recite the same bind. Overlay publishes the current catalogue
 * revision without overwriting the persisted Approve cell.
 *
 * Missing either revision stays current. Never invents a new Approve.
 */

import { tr } from "./i18n.js";

function text(value) {
  return String(value == null ? "" : value).trim();
}

/** @param {Record<string, unknown>|null|undefined} entry */
export function decisionApproveRevisionLine(entry) {
  const e = entry && typeof entry === "object" ? entry : {};
  if (text(e.state).toLowerCase() !== "committed") return "";
  const p = e.payload && typeof e.payload === "object" ? e.payload : {};
  const approved = text(p.controlling_doc_revision);
  const published = text(p.published_controlling_doc_revision);
  if (!approved || !published || /%/.test(approved) || /%/.test(published)) {
    return "";
  }
  if (approved === published) return "";
  return tr(
    "Authorized on revision {approved} — issued row is {issued} — named human must re-Approve",
  )
    .replace("{approved}", approved)
    .replace("{issued}", published);
}

export default { decisionApproveRevisionLine };
