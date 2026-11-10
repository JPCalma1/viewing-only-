import { tr } from "./i18n.js";
import { postDecisionTransition } from "./decision_space_transition.js";
import { makeButton } from "./ui/buttons.js";

export function precedentRefs(entry) {
  const refs = entry?.payload?.precedent_refs ?? entry?.precedent_refs;
  if (!Array.isArray(refs)) return [];
  return refs
    .filter((ref) => ref && typeof ref === "object" && String(ref.bid || "").trim())
    .slice(0, 3);
}

export function precedentBadgeLine(entry) {
  const refs = precedentRefs(entry);
  if (!refs.length) return "";
  const first = refs[0];
  const section = entry?.payload?.section_profile;
  const note = first.note;
  return `${tr("Prior ruling")}: ${first.bid}` +
    (section ? ` (${section})` : "") +
    (note ? ` — ${note}` : "") +
    (refs.length > 1 ? ` (+${refs.length - 1} ${tr("more")})` : "");
}

export function applyPriorRulingNote(bid) {
  return `applied prior ruling from ${bid}`;
}

export async function applyPriorRuling(entry, opts = {}) {
  const first = precedentRefs(entry)[0];
  if (!first) return { ok: false, status: 0, detail: "no_precedent" };
  let status = 0;
  try {
    const result = await postDecisionTransition(
      entry.entry_id,
      opts.prefix,
      "validated",
      applyPriorRulingNote(first.bid),
      {
        gatewayFetch: async (...args) => {
          const response = await opts.fetcher(...args);
          status = response?.status || 0;
          return response;
        },
      },
    );
    return { ok: Boolean(result?.ok), status, detail: String(result?.detail || "") };
  } catch (error) {
    return { ok: false, status, detail: String(error?.message || error) };
  }
}

export function paintPrecedentBadge(host, entry, opts = {}) {
  const refs = precedentRefs(entry);
  if (!refs.length) return null;
  const doc = host.ownerDocument || document;
  const badge = doc.createElement("div");
  badge.className = "vlink-why ds-precedent-ref";
  badge.dataset.precedentRef = "1";
  const line = precedentBadgeLine(entry);
  const text = doc.createElement("span");
  text.textContent = line;
  text.title = line;
  badge.appendChild(text);

  const said = doc.createElement("span");
  said.className = "ds-precedent-said";
  said.dataset.precedentSaid = "";
  badge.appendChild(said);

  if (
    ["open", "proposed"].includes(String(entry?.state || "").trim().toLowerCase()) &&
    opts.canDecide !== false &&
    typeof opts.fetcher === "function"
  ) {
    let button;
    button = makeButton({
      label: tr("Validate (apply prior ruling)"),
      ariaLabel: tr("Validate this row by applying the prior ruling"),
      variant: "secondary",
      onClick: async (event) => {
        event.stopPropagation();
        // Guard every action on this row — an inline Validate/Reject in flight
        // must not race the prior-ruling transition.
        const actions = [
          ...host.querySelectorAll(
            "[data-ds-inline], [data-precedent-apply], .po-order-detail .step-dec-btn",
          ),
        ];
        for (const control of actions) control.disabled = true;
        opts.setStatus?.(tr("Applying prior ruling…"));
        try {
          const result = await applyPriorRuling(entry, opts);
          let message;
          let tone;
          if (result.ok) {
            message = tr("Prior ruling applied — row validated.");
            tone = "ok";
          } else if (result.status === 401 || result.status === 403) {
            message = tr("Validate needs an operator role on this project — sign in again or ask an admin to grant it.");
            tone = "error";
          } else if (result.status === 409) {
            message = `${tr("Validate refused")}: ${result.detail}`;
            tone = "error";
          } else {
            message = `${tr("Validate failed")}: ${result.detail || "unknown error"}`;
            tone = "error";
          }
          said.textContent = message;
          opts.setStatus?.(message, tone);
          if (result.ok) await opts.onDone?.();
          else for (const control of actions) control.disabled = false;
        } catch (error) {
          const message = `${tr("Validate failed")}: ${error?.message || error}`;
          said.textContent = message;
          opts.setStatus?.(message, "error");
          for (const control of actions) control.disabled = false;
        }
      },
    });
    if (button) {
      button.dataset.precedentApply = "1";
      badge.appendChild(button);
    }
  }

  host.appendChild(badge);
  return badge;
}
