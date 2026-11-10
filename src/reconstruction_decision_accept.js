/**
 * Human Accept of one reconstruction decision.
 * Create stays open. Transition stops at validated.
 * A typed value is basis human. The sheet value stays empty.
 */

import { decisionTransitionPath } from "./decision_space_transition.js";
import { ownerPrefix } from "./bid_prefix.js";
import { keyForRetryableWrite, settleRetryableWrite, withIdempotencyKey } from "./idempotency_header.js";

function text(value) {
  return String(value == null ? "" : value).trim();
}

function readable(value) {
  const raw = text(value);
  if (!raw || raw === "0" || raw.includes("%") || raw.startsWith("=")) return "";
  return raw;
}

/** @param {string} decisionId @param {unknown} value */
export function humanSuppliedBasis(decisionId, value) {
  const id = text(decisionId);
  const cleaned = readable(value);
  if (!id || !cleaned) return null;
  return { basis: "human", decision_id: id, value: cleaned };
}

async function _json(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

/**
 * @param {Function} gatewayFetch
 * @param {string} prefix
 * @param {object} step
 * @param {unknown} [humanValue]
 */
export async function acceptReconstructionDecision(gatewayFetch, prefix, step, humanValue) {
  const accept = step && step.accept;
  const rec = (step && step.reconstruction) || {};
  if (!accept || accept.via !== "decision_space_transition") return { ok: false, detail: "not_reconstruction" };
  if (accept.auto_approve || accept.to_state !== "validated") return { ok: false, detail: "auto_approve" };
  if (text(step.value) || text(rec.value)) return { ok: false, detail: "sheet_value" };
  const bid = text(prefix);
  const stepId = text(step.id);
  if (!bid || !stepId || typeof gatewayFetch !== "function") return { ok: false, detail: "no_gateway" };

  const createFp = `recon-create:${bid}:${stepId}`;
  const createKey = keyForRetryableWrite(createFp, `recon-create:${bid}:${stepId}`);
  const created = await gatewayFetch("/v1/decision-space/entries", {
    method: "POST",
    headers: withIdempotencyKey({ "Content-Type": "application/json" }, createKey),
    body: JSON.stringify({
      key_prefix: bid,
      entry_kind: accept.entry_kind || "pdf_reconstruction",
      source_status: "requires_validation",
      interpreter: "pdf_reconstruction",
      triggered_by: stepId,
      payload: {
        room: text(rec.room),
        mark: text(rec.mark),
        f: text(rec.f),
        kind: text(rec.kind),
        missing: text(rec.missing),
        sheet: text(rec.sheet),
        cell: text(rec.cell),
        first_move: text(rec.first_move) || "Decision Space row",
        value: "",
      },
    }),
  });
  settleRetryableWrite(createFp, created && created.status);
  if (!created || !created.ok) return { ok: false, detail: `HTTP ${created && created.status}` };
  const entry = await _json(created);
  const entryId = text(entry.entry_id);
  if (!entryId || entry.state === "committed") return { ok: false, detail: "no_entry" };

  const basis = humanSuppliedBasis(entryId, humanValue);
  if (basis) {
    const patched = await gatewayFetch(
      `/v1/decision-space/entries/${encodeURIComponent(entryId)}?prefix=${encodeURIComponent(ownerPrefix(bid))}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload: basis, note: "human value" }),
      },
    );
    if (!patched || !patched.ok) return { ok: false, detail: `HTTP ${patched && patched.status}` };
    const patchedBody = await _json(patched);
    if (patchedBody.payload?.basis !== "human" || patchedBody.payload?.value !== basis.value) {
      return { ok: false, detail: "basis" };
    }
  }

  const transFp = `recon-trans:${bid}:${entryId}:validated`;
  const transKey = keyForRetryableWrite(transFp, `recon-trans:${bid}:${entryId}`);
  const note = text(rec.missing) || "reconstruction decision";
  const transitioned = await gatewayFetch(decisionTransitionPath(entryId, bid), {
    method: "POST",
    headers: withIdempotencyKey({ "Content-Type": "application/json" }, transKey),
    body: JSON.stringify({ to_state: "validated", override_notes: note }),
  });
  settleRetryableWrite(transFp, transitioned && transitioned.status);
  if (!transitioned || !transitioned.ok) return { ok: false, detail: `HTTP ${transitioned && transitioned.status}` };
  const done = await _json(transitioned);
  if (done.state !== "validated") return { ok: false, detail: done.state || "state" };
  return { ok: true, entry: done };
}

export default { acceptReconstructionDecision, humanSuppliedBasis };
