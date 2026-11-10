/**
 * Prompt copy for reasoned Decision Space actions (Validate / Reject / Reopen).
 * Kept out of decision_space_panel.js so the god-file budget holds.
 * Notes land in override_notes (audited); the gateway already stores them.
 * Field UAT a field user D6 leftover: the prompt repeats the From: line so
 * Validate is not typed blind of the original file.
 *
 * @see app/docs/FIELD_UAT_2026_09_01.md
 */
import { decisionRecordedStamp } from "./decision_recorded_stamp.js";
import {
  decisionConsumeAsOfLine,
  decisionConsumeBasisLine,
  decisionConsumePartLine,
  decisionConsumeSourceLine,
  decisionConsumeLaterMillLine,
  decisionConsumeLine,
  decisionConsumeStaleLine,
} from "./decision_consume_line.js";
import { decisionSourceLine } from "./decision_source_line.js";

const PROMPTS = Object.freeze({
  validate:
    "Validate = this row is right for the opened bid. Short basis — why validate? (recorded, audited)",
  reject:
    "Reject = wrong, duplicate, or not for this bid. Why reject? (recorded, audited)",
  reopen:
    "Reopen puts this row back to open for re-review — the earlier decision stays in the history. Why redo this decision? (recorded, audited)",
});

const FALLBACK = "Why this decision? (recorded, audited)";

/**
 * @param {string} actionId validate | reject | reopen | …
 * @param {unknown} [entry] when present, the From: line leads the prompt
 * @returns {string} window.prompt message
 */
export function decisionActionReasonPrompt(actionId, entry) {
  const id = String(actionId || "").trim().toLowerCase();
  const base = PROMPTS[id] || FALLBACK;
  const source = decisionSourceLine(entry);
  const consume = decisionConsumeLine(entry);
  const consumeStale = decisionConsumeStaleLine(entry);
  const consumeLaterMill = decisionConsumeLaterMillLine(entry);
  const consumeBasis = decisionConsumeBasisLine(entry);
  const consumeAsOf = decisionConsumeAsOfLine(entry);
  const consumeSource = decisionConsumeSourceLine(entry);
  const consumePart = decisionConsumePartLine(entry);
  const lead = [
    source,
    consume,
    consumeStale,
    consumeLaterMill,
    consumeBasis,
    consumeAsOf,
    consumeSource,
    consumePart,
  ]
    .filter(Boolean)
    .join("\n");
  return lead ? `${lead}\n\n${base}` : base;
}

/**
 * Status after a reasoned click. Reopen is the only action that leaves the
 * row open. Validate and Reject name the recorded sign-in and time.
 * @param {{ id?: string, label?: string, to?: string }} action
 * @param {unknown} [entry] saved entry from the transition response
 * @returns {string}
 */
export function decisionActionDone(action, entry) {
  const label = String(action?.label || "Decision").trim() || "Decision";
  const id = String(action?.id || "").trim().toLowerCase();
  const to = String(action?.to || "").trim().toLowerCase();
  if (id === "reopen" || to === "open") {
    return `${label} done — the row is open for re-review; the earlier decision stays on record.`;
  }
  const stamp = decisionRecordedStamp(entry);
  if (id === "validate" || to === "validated") {
    return stamp ? `${label} done — ${stamp}. The row is validated.` : `${label} done. The row is validated.`;
  }
  if (id === "reject" || to === "rejected") {
    return stamp ? `${label} done — ${stamp}. The row is rejected.` : `${label} done. The row is rejected.`;
  }
  return stamp ? `${label} done — ${stamp}.` : `${label} done.`;
}

/** Cancelled-status line when the operator dismisses a reasoned prompt. */
export function decisionActionReasonCancelled(actionId) {
  const id = String(actionId || "").trim().toLowerCase();
  if (id === "validate") return "Cancelled — validating states its basis.";
  if (id === "reject") return "Cancelled — rejecting states its reason.";
  if (id === "reopen") return "Cancelled — reopening states its reason.";
  return "Cancelled — this action states its reason.";
}

export default { decisionActionReasonPrompt, decisionActionReasonCancelled, decisionActionDone };
