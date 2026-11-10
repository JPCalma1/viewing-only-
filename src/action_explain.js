import { tr } from "./i18n.js";

/**
 * Action transparency — one shared voice for what each gate/write button
 * does, what changes next, and what basis to check before clicking.
 *
 * Sibling of decision_explain.js (Decision Space); this file covers the
 * other write gates field UAT flagged: Deliverables, Purchase Orders, STEP
 * Decisions, Vendor Links, RCD¹/RCD², ONM, and the formless kit Promote.
 * Copy only — no writes, no state machine change. Read by button tooltips.
 */

/** What each action does · what changes next · basis to check. */
export const ACTION_EXPLAINS = Object.freeze({
  withdraw_approve: Object.freeze({
    does: "Approver signs off this deliverable draft — status moves to approved.",
    next: "Next: Withdraw for signed URLs, then Purchase Orders.",
    basis:
      "Basis: the contents list on the row and soft-gate warnings — a non-green release gate asks for an override note (audit-trailed), never blocks.",
  }),
  withdraw_create_draft: Object.freeze({
    does: "Composes a deliverable draft from the picked scope — committed files only, nothing is released yet.",
    next: "Next: Approve (approver).",
    basis:
      "Basis: pick the scope first; evidence_pack is the board-ready pack of approvals + ledgers + verify receipt.",
  }),
  po_submit: Object.freeze({
    does: "Operator sends this RFQ draft to the vendor — status moves to submitted on the committed ledger.",
    next: "Next: Confirm (approver).",
    basis: "Basis: the staged lines and vendor on the draft; nothing is spent until an approver confirms.",
  }),
  po_confirm: Object.freeze({
    does: "Approver confirms this submitted order — status moves to confirmed; you own the spend.",
    next: "Next: Deliverables (the order → deliverable hand-off).",
    basis:
      "Basis: the vendor's declared price/lead on the row; a stale or boq-only line is a soft gate that asks for an override note, never blocks.",
  }),
  po_cancel: Object.freeze({
    does: "Cancels this order — status moves to cancelled; the row stays on the ledger.",
    next: "Next: nothing spawns; draft a new RFQ if the need remains.",
    basis: "Basis: an optional reason is recorded — cancel is a recorded decision, not a delete.",
  }),
  step_confirm: Object.freeze({
    does: "Approver signs off this STEP row as required for the factory handoff — the decision is recorded with your name.",
    next: "Next: Deliverables (fabrication pack → Approve → Withdraw).",
    basis:
      "Basis: the 3D entity behind the row, the BOQ line, and the proposer's evidence; an optional note is audit-trailed.",
  }),
  step_waive: Object.freeze({
    does: "Approver waives this STEP row — recorded as waived; no STEP file is required for this handoff.",
    next: "Next: the row leaves the awaiting queue; the waive stays on record.",
    basis: "Basis: same evidence as Confirm — entity, BOQ line, proposer; put the reason in the note.",
  }),
  vendor_accept: Object.freeze({
    does: "Accepts this vendor product for a part that already exists. It never creates one.",
    next: "Next: the price shows on Vendors and on purchase orders.",
    basis:
      "Basis: the match, earlier bids, and the Why column. Unsure — leave the row (defer is honest, nothing is written); there is no Reject write.",
  }),
  rcd_save_baseline: Object.freeze({
    does: "Saves the RCD¹ baseline for this project with the picked status (draft / approved / superseded).",
    next: "Next: approved means the team may build on it — ONM seeds X from these layouts.",
    basis:
      "Basis: datums, clearances, and limits taken from the drawings; the runtime never changes the baseline alone.",
  }),
  rcd2_save: Object.freeze({
    does: "Stores this RCD² site-instance row — where the family STEP is applied (layout × repetition × ceiling/wall/floor).",
    next: "Next: fill terminations until the row reads ready — production reads ready rows.",
    basis:
      "Basis: rows seeded from ONM bind (pick, don't type); unready terminations warn on the first click and store a draft on the second — never a block.",
  }),
  onm_seed: Object.freeze({
    does: "Seeds an ONM family — from approved RCD¹ typical layouts, or a starter draft (axes only).",
    next: "Next: author cells (size/count/finish), then Bind compound STEP path.",
    basis: "Basis: RCD¹ layouts when seeding from RCD; cells stay empty until you author them.",
  }),
  onm_bind: Object.freeze({
    does: "Binds the compound STEP path for this family's aggregation plan — and can seed RCD² site rows.",
    next: "Next: RCD² terminations, or Decide after emit.",
    basis: "Basis: saved cells (size/count/finish); empty cells fail the bind — no invented geometry.",
  }),
  onm_save: Object.freeze({
    does: "Saves the authored ONM cells and Y part links for this family.",
    next: "Next: Bind compound STEP path.",
    basis:
      "Basis: what you authored in the matrix — the plan sizes one compound STEP family so many sizes share few STEP files.",
  }),
  promote_kits: Object.freeze({
    does: "Proposes recurring part kits from the assembly catalogue into the module library — propose-only, nothing is fabricated.",
    next: "Next: Loop Monitor picks up the promoted Formations (pre-Detail).",
    basis:
      "Basis: catalogue/reusable rows in assembly_catalogue.csv; already-promoted kits report honestly as up to date.",
  }),
  catch_join: Object.freeze({
    does: "Reads catch already on runtime state — trigger, leftover counts, catch as-of. Never invents a packet.",
    next: "Next: Decision Space when packets exist; Versions when the desk is empty.",
    basis:
      "Basis: GET /v1/runtime/state.catch — absent stays absent. Never Process-as-click.",
  }),
});

/**
 * One readable line for an action button tooltip.
 * @param {string} actionId key of ACTION_EXPLAINS
 * @returns {string} empty when unknown — never invented copy
 */
export function explainAction(actionId) {
  const e = ACTION_EXPLAINS[String(actionId || "").trim().toLowerCase()];
  return e ? `${e.does} ${e.next} ${e.basis}` : "";
}

/** Status line after Approve. A STEP pack still names signed URLs. */
export function approvedNextLine(scopeType) {
  if (String(scopeType || "").trim() === "fabrication_package") {
    return tr("Approved. Next: Withdraw for signed URLs.");
  }
  return tr("Approved. Next: Return to SharePoint.");
}

/** Approve tooltip. A non-STEP pack names Return instead of fab signed URLs. */
export function approveButtonTitle(scopeType) {
  const e = ACTION_EXPLAINS.withdraw_approve;
  if (!e) return "";
  const next =
    String(scopeType || "").trim() === "fabrication_package" ? e.next : tr("Next: Return to SharePoint.");
  return `${e.does} ${next} ${e.basis}`;
}

export default { ACTION_EXPLAINS, explainAction };
