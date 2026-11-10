/**
 * T7 (WAY_FORWARD §15b): the Release Gate's live reason in Decide. Reads
 * `release_gate_fff` from GET /v1/decision-space/groups — the bid's FFF decision
 * row counts and the gate Deliverable Pack release reads. Null when the rows do
 * not judge the gate or a count is unread: the caller keeps its precondition list.
 */
import { tr } from "./i18n.js";
import { focusFirstOpenEntry } from "./decision_space_fff_header.js";

function count(value) {
  const n = Number(value);
  return value != null && value !== "" && Number.isInteger(n) && n >= 0 ? n : null;
}

/** `{ kind: "open" | "go", text, open, total }` or null. The FFF noun stays plain text. */
export function fffGateReason(fff) {
  if (!fff || typeof fff !== "object") return null;
  const total = count(fff.total);
  const open = count(fff.open);
  const validated = count(fff.validated);
  const gate = String(fff.gate || "").trim().toLowerCase();
  if (total === null || open === null || validated === null || !gate) return null;
  if (gate === "pass") {
    const rows = total
      ? ` — ${validated} ${tr("of")} ${total} FFF ${tr("decision rows validated")}${open ? `, ${open} ${tr("still open")}` : ""}.`
      : ".";
    return { kind: "go", open, total, text: `${tr("Release Gate: Go")}${rows} ${tr("Approve the Deliverable Pack in Withdraw to release it.")}` };
  }
  if (fff.rows_judge !== true || !total) return null;
  if (!open) {
    // Every row is decided. When none was validated the gate stays No-go and
    // the rows themselves are the blocker — say so instead of the generic list.
    if (validated) return null;
    return {
      kind: "no_validated",
      open,
      total,
      text:
        `${tr("Release Gate: No-go")} — 0 ${tr("of")} ${total} FFF ${tr("decision rows validated")}. ` +
        tr("Reopen or validate a row below to unlock Deliverable Pack release."),
    };
  }
  if (Array.isArray(fff.revalidation) && fff.revalidation.length) {
    return {
      kind: "revalidation",
      open,
      total,
      text:
        `${tr("Release Gate: No-go")} — ${open} ${tr("of")} ${total} FFF ${tr("decision rows are still unvalidated.")} ` +
        `${tr("A revision broke a banked family:")} ${String(fff.revalidation[0])} ` +
        tr("Re-validate that row below to unlock Deliverable Pack release."),
    };
  }
  return {
    kind: "open",
    open,
    total,
    text:
      `${tr("Release Gate: No-go")} — ${open} ${tr("of")} ${total} FFF ${tr("decision rows are still unvalidated.")} ` +
      tr("Validate the open rows below (or click Validate All Open) to unlock Deliverable Pack release."),
  };
}

/** The precondition shape `releaseGatePreconditions` returns, for one FFF reason. */
export function fffReasonPreconditions(reason) {
  const item = reason.kind === "go"
    ? { code: "withdraw", panelId: "withdraw", label: "", buttonLabel: tr("Open Withdraw to Approve →") }
    : reason.kind === "no_validated"
      ? { code: "fff_zero_validated", panelId: "decision_space", label: "", buttonLabel: tr("Open Decision Space →") }
      : reason.kind === "revalidation"
        ? { code: "fff_revalidation", panelId: "decision_space", label: "", buttonLabel: `${tr("Go to the open rows")} (${reason.open}) →` }
      : { code: "fff_open_rows", panelId: "decision_space", label: "", buttonLabel: `${tr("Go to the open rows")} (${reason.open}) →` };
  return { blocked: reason.kind !== "go", go: reason.kind === "go", fff: reason.kind, reading: reason.text, items: [item] };
}

/** Scroll to the first open row in Decision Space; open the panel when no row is painted. */
export function focusOpenFffRows(body, openPanel) {
  const root = body?.closest?.("#decision_space_panel") || body?.ownerDocument;
  if (root && focusFirstOpenEntry(root)) return true;
  openPanel({ id: "decision_space" });
  return false;
}
