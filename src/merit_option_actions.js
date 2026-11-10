/**
 * Phase 37 V8 — a person verifies and decides from the merit comparison (MERIT_ENGINEERING.md; KICK_ASS_DESIGN M3 · M4).
 *
 * Per option row, for an approver only (the server checks the role again):
 *   Verify — the named test standard of the offer and its evidence source → POST /v1/procurement/merit/verify.
 *            Verified only when the evidence names the same standard and a person approves; otherwise it stays
 *            "claimed" and says so.
 *   Decide — a reason → POST /v1/procurement/merit/decide. A named person chooses; ranking never does.
 * Refusals name their fix. The caller refreshes the comparison after a change.
 * W13: no Verify when the requirement names no test standard (it could never succeed) — the cause and a
 * Decision Space door instead; a 401 carries a sign-in door, a 403 the role sentence without the raw code.
 */
import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";

const text = (v) => String(v ?? "").trim();

function input(doc, placeholder, name) {
  const field = doc.createElement("input");
  field.type = "text";
  field.placeholder = placeholder;
  field.name = name;
  field.className = "ds-merit-input";
  return field;
}

function button(doc, label, onClick) {
  const b = doc.createElement("button");
  b.type = "button";
  b.className = "luxon-pathway-btn luxon-pathway-btn--quiet";
  b.textContent = label;
  b.addEventListener("click", onClick);
  return b;
}

async function post(fetcher, path, body) {
  const r = await fetcher(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const said = await r.json().catch(() => ({}));
  if (!r.ok) {
    const raw = text(said?.detail);
    // A bare machine code ("insufficient_role") is not said to a person; a server sentence is.
    const detail = r.status === 403 && /^[a-z_]+$/.test(raw) ? "" : raw || (r.status === 401 ? "" : `HTTP ${r.status}`);
    const fix = r.status === 403 ? tr("Only a named approver on this project can do this — ask the project owner.")
      : r.status === 401 ? tr("Sign in again — your session has ended.") : "";
    const error = new Error([detail, fix].filter(Boolean).join(" "));
    error.status = r.status;
    throw error;
  }
  return said;
}

/** The door a refusal carries: a seat or sign-in problem opens Chat settings (as paintRefusal does). */
function refusalDoor(doc, error) {
  const status = Number(error && error.status);
  if (status === 401 || status === 403) return pathwayButton(tr("Open Chat settings →"), { id: "chat" }, { document: doc });
  return null;
}

/**
 * The paintOptionAction for merit_requirement_face.js.
 * @param {{ fetcher: Function, prefix: string, orderId: string, requirement: object, onDone?: Function }} ctx
 */
export function meritOptionActions(ctx) {
  return (row, option) => {
    const doc = row.ownerDocument || document;
    const box = doc.createElement("div");
    box.className = "ds-merit-actions";
    box.dataset.meritActions = text(option.quote_id || option.option);
    const status = doc.createElement("div");
    status.className = "vlink-why";
    const doors = doc.createElement("div");
    const say = (msg, door = null) => {
      status.textContent = msg;
      doors.replaceChildren(...(door ? [door] : []));
    };

    if (option.quote_id && option.truth_state !== "verified" && !text(ctx.requirement?.test_standard)) {
      box.append(
        Object.assign(doc.createElement("div"), {
          className: "vlink-why",
          textContent: tr("This requirement names no test standard — state it on the requirement first, then verify the claim."),
        }),
        pathwayButton(tr("Open Decision Space →"), { id: "decision_space", prefix: ctx.prefix,
          entry_id: text(ctx.requirement?.entry_id) }, { document: doc }),
      );
    } else if (option.quote_id && option.truth_state !== "verified") {
      const standard = input(doc, tr("Evidence names standard (e.g. BS 476-22)"), "evidence_standard");
      const source = input(doc, tr("Evidence source (certificate, test report)"), "evidence_source");
      box.append(standard, source, button(doc, tr("Verify claim"), async () => {
        try {
          const got = await post(ctx.fetcher, "/v1/procurement/merit/verify", {
            key_prefix: ctx.prefix, quote_id: option.quote_id, test_standard: text(ctx.requirement?.test_standard),
            evidence_standard: text(standard.value), evidence_source: text(source.value),
          });
          say(got.truth_state === "verified" ? tr("Verified by you.")
            : tr("Still a claim: the evidence must name the same standard and its source."));
          if (got.truth_state === "verified" && typeof ctx.onDone === "function") ctx.onDone();
        } catch (error) {
          say(`${tr("Not verified:")} ${error.message}`, refusalDoor(doc, error));
        }
      }));
    }
    // W12: the chosen row offers no second choice; the others replace it, said plainly.
    const chosen = text(ctx.decision?.option);
    if (chosen && chosen === text(option.option)) {
      box.append(status, doors);
      row.appendChild(box);
      return;
    }
    const reason = input(doc, tr("Why this option (required)"), "reason");
    const chooseLabel = chosen ? tr("Replace the choice with this option") : tr("Choose this option");
    box.append(reason, button(doc, chooseLabel, async () => {
      if (!text(reason.value)) {
        say(tr("Say why — a choice needs a reason."));
        return;
      }
      try {
        await post(ctx.fetcher, "/v1/procurement/merit/decide", {
          key_prefix: ctx.prefix, order_id: ctx.orderId, option: text(option.option), reason: text(reason.value),
        });
        say(tr("Chosen by you, with your reason recorded."));
        if (typeof ctx.onDone === "function") ctx.onDone();
      } catch (error) {
        say(`${tr("Not recorded:")} ${error.message}`, refusalDoor(doc, error));
      }
    }));
    box.append(status, doors);
    row.appendChild(box);
  };
}

export default { meritOptionActions };
