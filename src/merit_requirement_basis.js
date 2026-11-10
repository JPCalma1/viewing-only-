/**
 * Phase 38 W9 — the requirement basis door (MERIT_ENGINEERING.md M1).
 *
 * A requirement row whose test basis is unread can never be verified or compared: merit Verify
 * stays "Still a claim" and every option is "not comparable". An operator states value · unit ·
 * test standard here; it goes through the existing PATCH /v1/decision-space/entries/{id} (the
 * server checks the operator role, merges the payload, keys the retry and appends the audit),
 * then the caller re-reads. A frozen row names its own state and why its basis is frozen; a seat without the
 * operator role is told who states it. Lazy-loaded by merit_requirement_face.js.
 */
import { ownerPrefix } from "./bid_prefix.js";
import { tr } from "./i18n.js";
import { keyForRetryableWrite, settleRetryableWrite, withIdempotencyKey } from "./idempotency_header.js";
import { pathwayButton } from "./pathway_button.js";

/** Each frozen state names itself; only a committed row is sent to supersede (the others already left). */
const FROZEN_SAY = {
  committed: () => tr("This requirement is committed; its basis is frozen — supersede it in Decision Space to state value, unit and test standard."),
  superseded: () => tr("This requirement is superseded; its basis is frozen. State it on the current requirement in Decision Space."),
  rejected: () => tr("This requirement is rejected; its basis is frozen. State it on the current requirement in Decision Space."),
  cancelled: () => tr("This requirement is cancelled; its basis is frozen. State it on the current requirement in Decision Space."),
};

const text = (v) => String(v ?? "").trim();

function line(doc, message) {
  const node = doc.createElement("div");
  node.className = "vlink-why";
  node.textContent = message;
  return node;
}

function input(doc, placeholder, name) {
  const field = doc.createElement("input");
  field.type = "text";
  field.placeholder = placeholder;
  field.name = name;
  field.className = "ds-merit-input";
  return field;
}

function decisionSpaceDoor(doc, prefix, entryId) {
  return pathwayButton(tr("Open Decision Space →"), { id: "decision_space", prefix, entry_id: entryId }, { document: doc });
}

function signInDoor(doc) {
  return pathwayButton(tr("Open Chat settings →"), { id: "chat" }, { document: doc });
}

/** A refusal in words: the server's sentence, never a bare machine code; 401/403 carry the sign-in door. */
async function refusal(r) {
  const said = await r.json().catch(() => ({}));
  const raw = typeof said?.detail === "string" ? text(said.detail) : "";
  if (r.status === 401) return { message: tr("Sign in again — your session has ended."), door: "chat" };
  if (r.status === 403) {
    const sentence = /^[a-z_]+$/.test(raw) ? "" : raw;
    return { message: [sentence, tr("Stating the basis needs the operator role on this project — ask the project owner.")]
      .filter(Boolean).join(" "), door: "chat" };
  }
  if (r.status === 409) return { message: raw || tr("This requirement cannot be edited in its current state."), door: "decision_space" };
  return { message: raw || `HTTP ${r.status}`, door: "" };
}

/**
 * Paint the basis door into ``host``.
 * @param {HTMLElement} host
 * @param {object} entry a Decision Space requirement row
 * @param {{ prefix: string, fetcher: Function, canEdit: boolean, onDone?: Function }} ctx
 */
export function paintRequirementBasis(host, entry, ctx = {}) {
  if (!host || !entry) return null;
  const doc = host.ownerDocument || document;
  const prefix = text(ctx.prefix || entry.key_prefix);
  const entryId = text(entry.entry_id);
  const box = doc.createElement("div");
  box.className = "ds-merit-basis";
  box.dataset.meritBasis = entryId;
  host.appendChild(box);

  const frozen = FROZEN_SAY[text(entry.state)];
  if (frozen) {
    box.append(
      line(doc, frozen()),
      decisionSpaceDoor(doc, prefix, entryId),
    );
    return box;
  }
  if (!ctx.canEdit || typeof ctx.fetcher !== "function") {
    box.append(
      line(doc, tr("Basis unread: an operator on this project states value, unit and test standard so offers can be verified and compared.")),
      signInDoor(doc),
    );
    return box;
  }

  box.appendChild(line(doc, tr("State the basis so offers can be verified and compared: value, unit and the test standard.")));
  const value = input(doc, tr("Value (e.g. 60)"), "value");
  const unit = input(doc, tr("Unit (e.g. min)"), "unit");
  const standard = input(doc, tr("Test standard (e.g. BS 476-22)"), "test_standard");
  const status = line(doc, "");
  const doors = doc.createElement("div");
  const say = (message, door = "") => {
    status.textContent = message;
    const node = door === "chat" ? signInDoor(doc) : door === "decision_space" ? decisionSpaceDoor(doc, prefix, entryId) : null;
    doors.replaceChildren(...(node ? [node] : []));
  };
  const submit = doc.createElement("button");
  submit.type = "button";
  submit.className = "luxon-pathway-btn";
  submit.textContent = tr("State the basis");
  submit.addEventListener("click", async () => {
    const basis = { value: text(value.value), unit: text(unit.value), test_standard: text(standard.value) };
    if (!basis.value || !basis.unit || !basis.test_standard) {
      say(tr("All three are needed — value, unit and test standard are what offers are compared on."));
      return;
    }
    const owner = ownerPrefix(prefix);
    const fp = `merit-basis:${owner}:${entryId}:${basis.value}:${basis.unit}:${basis.test_standard}`;
    const key = keyForRetryableWrite(fp, `merit-basis:${owner}:${entryId}`);
    submit.disabled = true;
    try {
      const r = await ctx.fetcher(
        `/v1/decision-space/entries/${encodeURIComponent(entryId)}?prefix=${encodeURIComponent(owner)}`,
        {
          method: "PATCH",
          headers: withIdempotencyKey({ "Content-Type": "application/json" }, key),
          body: JSON.stringify({ payload: basis, note: "basis stated" }),
        },
      );
      settleRetryableWrite(fp, r.status);
      if (!r.ok) {
        const refused = await refusal(r);
        say(`${tr("Basis not stated:")} ${refused.message}`, refused.door);
        return;
      }
      const updated = await r.json().catch(() => null);
      say(tr("Basis stated by you — re-reading the comparison."));
      if (typeof ctx.onDone === "function") {
        ctx.onDone(updated && typeof updated === "object" && updated.payload ? updated
          : { ...entry, payload: { ...(entry.payload || {}), ...basis } });
      }
    } catch (error) {
      say(`${tr("Basis not stated:")} ${String((error && error.message) || error)} ${tr("Try again — the same attempt is kept.")}`);
    } finally {
      submit.disabled = false;
    }
  });
  box.append(value, unit, standard, submit, status, doors);
  return box;
}

export default { paintRequirementBasis };
