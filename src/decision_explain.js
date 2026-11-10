/**
 * Decision transparency — one shared voice for what each decision click
 * does, what changes next, and what basis to check before clicking.
 *
 * Read by the Decision Space panel (button tooltips + basis line), the
 * runtime loop ribbon (gate tray), and Chat/Help (decide topic). Copy
 * only — no writes, no state machine change. Field UAT root cause: one
 * panel hosts two different gates (durable entry Validate/Reject vs the
 * loop's preview-only Accept) and neither said so.
 */

/** What each entry action does · what changes next · basis to check. */
export const DECISION_ENTRY_EXPLAINS = Object.freeze({
  validate: Object.freeze({
    does: "You checked the row and it is right — state moves to validated.",
    next: "Next: Commit (approver), or Draft RFQ on procurement rows.",
    basis:
      "Basis: the interpreter + source shown on the row, the rationale line, and soft-gate warnings. Wrong, duplicate, or unclear source → Reject. Unsure → leave it open (defer is honest — nothing is written).",
  }),
  reject: Object.freeze({
    does: "You checked the row and it is wrong or duplicate — state moves to rejected.",
    next: "Next: nothing spawns; the row stays on record with your name. Wrong click? Reopen puts it back — both decisions stay on record.",
    basis:
      "Basis: same evidence as Validate — interpreter, source, rationale, warnings. Reject is a recorded human decision, not a delete.",
  }),
  reopen: Object.freeze({
    does: "Puts this row back to open for re-review — a new recorded decision on top; the earlier Reject/Validate stays in history.",
    next: "Next: Validate or Reject it again with fresh eyes. You will be asked for the reason (audited).",
    basis:
      "Basis: the earlier decision was a mis-click, or new evidence changed the picture. Reopen never erases — the state history keeps every hop.",
  }),
  commit: Object.freeze({
    does: "Approver locks the validated decision in — state moves to committed.",
    next: "Next: downstream surfaces read it (soft-gate warnings ask for an override note, never block).",
    basis: "Basis: row already validated by an operator; you own the spend/effect.",
  }),
  draft_rfq: Object.freeze({
    does: "Creates a draft RFQ purchase order from this validated requirement.",
    next: "Next: Purchase Orders ledger (the row links there) — entry moves to committed.",
    basis: "Basis: validated requirement + recommended vendor's declared price/lead.",
  }),
  supersede: Object.freeze({
    does: "Marks this decision as replaced by a newer one — state moves to superseded.",
    next: "Next: the newer entry carries the decision; this row stays on record.",
    basis: "Basis: a newer entry covers the same scope.",
  }),
});

/**
 * One readable line for a decision-entry action button.
 * @param {string} actionId validate | reject | commit | draft_rfq | supersede | reopen
 * @returns {string} empty when unknown — never invented copy
 */
export function explainDecisionAction(actionId) {
  const e = DECISION_ENTRY_EXPLAINS[String(actionId || "").trim().toLowerCase()];
  return e ? `${e.does} ${e.next} ${e.basis}` : "";
}

/**
 * Frozen-state honesty — a row in a resting state says why it is resting and
 * what (if anything) moves it. No dead faces: a decided row is a record with
 * a named next, never a silent wall (Recover, in the house words).
 */
export const DECISION_STATE_LINES = Object.freeze({
  rejected:
    "Rejected — a recorded decision, not a delete. Wrong row or new evidence? Reopen puts it back to open for re-review (reason required, audited); both decisions stay in the history.",
  superseded:
    "Superseded — a newer entry carries this decision; this row stays on record as the trail. Nothing moves it (re-seed / optimize mints the successor).",
  cancelled:
    "Cancelled by an admin — a recorded kill, kept for the trail. Nothing moves it; if the need returns, seed a fresh entry.",
});

/**
 * @param {string} state entry state
 * @returns {string} the resting-state line, empty for live states
 */
export function explainDecisionState(state) {
  return DECISION_STATE_LINES[String(state || "").trim().toLowerCase()] || "";
}

/** Basis line under the Validate/Reject pair (open/proposed rows). */
export const DECISION_BASIS_LINE =
  "Check before you click: interpreter + source, the rationale line, and soft-gate warnings. Validate = right (unlocks Commit / Draft RFQ). Reject = wrong or duplicate. Unsure = leave it — nothing is written.";

/**
 * The loop's Accept is a preview, not a commit — the honesty the field
 * asked for. Durable state moves only on the decision rows / Withdraw.
 */
export const LOOP_GATE_PREVIEW_LINE =
  "Accept runs a preview only — nothing is committed and the decision rows below do not change. Reject skips it. Commit stays on validated rows / Withdraw.";

/** Tool-specific preview explains for the loop gate tray. */
const _LOOP_TOOL_EXPLAINS = Object.freeze({
  allocate_fabrication:
    "Preview: propose factories for this bid's scenes from vendor capability + lead time + reuse. 0 scenes means no CAD specs landed yet — an empty preview is honest, not a failure.",
  derive_boq:
    "Preview: derive BOQ quantities from the allocated scenes. Advisory — the committed BOQ stays on Outputs.",
});

/**
 * @param {string} tool pending gate tool id
 * @returns {string} preview line (+ tool detail when known)
 */
export function explainLoopGate(tool) {
  const detail = _LOOP_TOOL_EXPLAINS[String(tool || "").trim().toLowerCase()] || "";
  return detail ? `${LOOP_GATE_PREVIEW_LINE} ${detail}` : LOOP_GATE_PREVIEW_LINE;
}

/** Help/Chat decide topic — both gates, named apart, with the criteria. */
export const DECIDE_HELP_KEYWORDS = Object.freeze([
  "governance",
  "decide",
  "proposal",
  "proposals",
  "accept",
  "reject",
  "defer",
  "approve",
  "approval",
  "release gate",
  "sign off",
  "sign-off",
  "review",
  "validate",
  "validated",
  "criteria",
  "basis",
  "decision space",
  "run loop",
  "runtime loop",
  "allocate fabrication",
]);

export const DECIDE_HELP_ANSWER =
  "Decide has two different gates — they do not move each other. " +
  "(1) Vendor Links Accept / Reject / Defer — vendor↔part proposals; the OE card and drive HUD say Decide · N prepared with per-row Accept (leaving a row is defer). " +
  "(2) Decision Space rows — expand a row, then Validate (right → unlocks Commit / Draft RFQ for the approver) or Reject (wrong / duplicate). " +
  "Looking at a detail does not add Approves — Interpret and Seed this object are the writes. " +
  "Wrong click or new evidence? Reopen on a rejected or validated row puts it back to open — the reason is recorded and both decisions stay in the history. " +
  DECISION_BASIS_LINE +
  " The Run loop ribbon in that panel is separate: it walks read tools and pauses at write-class gates like allocate fabrication — " +
  LOOP_GATE_PREVIEW_LINE +
  " Approve / Withdraw lives on Issue. Never invent FIT or silent Go.";

export default {
  DECISION_ENTRY_EXPLAINS,
  explainDecisionAction,
  DECISION_STATE_LINES,
  explainDecisionState,
  DECISION_BASIS_LINE,
  LOOP_GATE_PREVIEW_LINE,
  explainLoopGate,
  DECIDE_HELP_KEYWORDS,
  DECIDE_HELP_ANSWER,
};
