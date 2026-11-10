/**
 * Failure status + fix pathway — one call, never a dead-end.
 *
 * Golden rule 4: every blocking message names its fix and carries a
 * button to it. Panels with a status element call
 * `paintFailStatus(el, "Execute failed", e)` instead of setting
 * `textContent` — the same friendly line paints, PLUS the pathway that
 * matches the failure class:
 *   403 / role / access  → Open Help →   (role & ACL explanations)
 *   config / not connected / network → Open Chat settings →
 *   anything else        → Ask in Chat →  (the deterministic doctor)
 *
 * Returns the short reason string so callers can reuse it for toasts
 * without recomputing (`const reason = paintFailStatus(...)`).
 */
import { extractServerDetail, friendlyErrorLine } from "./error_messages.js";
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";

/**
 * Pick the pathway target for an error's failure class.
 * @param {unknown} error
 * @returns {{ label: string, id: string }}
 */
export function pathwayForError(error) {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  if (/\b403\b|insufficient_role|insufficient_class|don't have access|denied/i.test(raw)) {
    return { label: "Open Help →", id: "help" };
  }
  if (/not configured|settings|service url|failed to fetch|network ?error|networkerror|load failed|\b401\b/i.test(raw)) {
    return { label: "Open Chat settings →", id: "chat" };
  }
  return { label: "Ask in Chat →", id: "chat" };
}

/**
 * Paint `prefix — <friendly reason>` into `el` and append the matching
 * fix pathway. Never throws (a broken status paint must not break the
 * primary action's error handling).
 *
 * @param {HTMLElement|null} el     status element (cleared first)
 * @param {string} prefix          e.g. "Execute failed"
 * @param {unknown} error          the thrown error
 * @returns {string} the short friendly reason line
 */
export function paintFailStatus(el, prefix, error) {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  const detail = extractServerDetail(raw);
  const reason = detail && /\s/.test(detail) ? detail : friendlyErrorLine(error, { short: true });
  try {
    if (el) {
      const doc = el.ownerDocument;
      el.setAttribute("aria-live", "polite");
      el.setAttribute("aria-atomic", "true");
      el.style.flexShrink = "0";
      el.style.overflowWrap = "anywhere";
      el.style.whiteSpace = "normal";
      el.textContent = "";
      const message = doc.createElement("span");
      message.style.display = "block";
      message.textContent = `${prefix ? `${prefix} — ` : ""}${reason}`;
      el.appendChild(message);
      const p = pathwayForError(error);
      el.appendChild(pathwayButton(tr(p.label), { id: p.id }, { document: doc }));
    }
  } catch {
    if (el) el.textContent = `${prefix ? `${prefix} — ` : ""}${reason}`;
  }
  return reason;
}

export default { pathwayForError, paintFailStatus };
