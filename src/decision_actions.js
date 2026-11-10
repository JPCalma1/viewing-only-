/**
 * Decision-entry action affordances — pure mirror of the server lifecycle
 * (`openclaw/decision_lifecycle.py`: transitions, roles, the soft gate on
 * `committed`, and the reopen lane). Split out of decision_space_panel.js
 * so the policy is readable at a glance and the god-file budget holds.
 * The server stays the sole authority; this only shapes which buttons render.
 */

/**
 * Which actions to offer for an entry, given a role predicate.
 * Each action: { id, label, to?, kind, cls, committing, reasoned? }.
 * `reasoned` actions prompt for an audited reason before the POST (notes land
 * in override_notes). Reopen / Validate / Reject are refused server-side without
 * notes (409 requires_override_notes — REASONED_TARGETS). Field UAT a field user
 * 2026-09-01 · D2.
 */
export function decisionActionsFor(entry, hasRole) {
  const role = (r) => (typeof hasRole === "function" ? Boolean(hasRole(r)) : false);
  const st = String((entry && entry.state) || "");
  const kind = String((entry && entry.entry_kind) || "");
  const acts = [];
  if (st === "open" || st === "proposed") {
    if (role("operator")) {
      acts.push({ id: "validate", label: "Validate", to: "validated", kind: "transition", cls: "confirm", committing: false, reasoned: true });
      acts.push({ id: "reject", label: "Reject", to: "rejected", kind: "transition", cls: "waive", committing: false, reasoned: true });
    }
  } else if (st === "validated") {
    if (kind === "procurement_requirement") {
      if (role("approver")) acts.push({ id: "draft_rfq", label: "Draft RFQ", kind: "draft_rfq", cls: "approve", committing: true });
    } else if (role("approver")) {
      acts.push({ id: "commit", label: "Commit", to: "committed", kind: "transition", cls: "approve", committing: true });
    }
    if (role("operator")) {
      acts.push({ id: "supersede", label: "Supersede", to: "superseded", kind: "transition", cls: "waive", committing: false });
      acts.push({ id: "reopen", label: "Reopen", to: "open", kind: "transition", cls: "waive", committing: false, reasoned: true });
    }
  } else if (st === "committed") {
    if (role("operator")) acts.push({ id: "supersede", label: "Supersede", to: "superseded", kind: "transition", cls: "waive", committing: false });
  } else if (st === "rejected") {
    // Reopen lane: a Reject is a recorded decision, not a permanent trap.
    if (role("operator")) acts.push({ id: "reopen", label: "Reopen", to: "open", kind: "transition", cls: "waive", committing: false, reasoned: true });
  }
  return acts;
}

export default { decisionActionsFor };
