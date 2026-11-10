/**
 * "This stopped me" — the honest empty asks one question back (FRICTION_EVIDENCE.md, v3 signal).
 *
 * Every honest empty names its fix and carries a pathway. What it could not
 * say is whether the person left anyway. One ghost button, one click: the
 * collector counts `stopped:{face}` on the panel — aggregate, no name, no
 * text — and the button says so ("Noted — counted, no name attached"). The
 * Chat friction doctor already reads the summary, so a rising `stopped:*`
 * names the next hygiene ship from evidence, not guesswork.
 *
 * Fence (same as the collector): aggregate · best-effort · advisory · look-only.
 * Never a form, never a comment box, never a person.
 */

import { tr } from "./i18n.js";
import { flushFriction, noteFriction } from "./friction_evidence.js";

export const STOPPED_ME_ATTR = "data-stopped-me";
export const STOPPED_ME_SIGNAL_PREFIX = "stopped:";

/** @param {string} face */
export function stoppedMeSignal(face) {
  const f = String(face || "").trim().toLowerCase().replace(/[^a-z0-9_.:-]+/g, "_");
  return f ? `${STOPPED_ME_SIGNAL_PREFIX}${f}` : "";
}

/**
 * @param {{ face: string, panel?: string, document?: Document, note?: Function, flush?: Function }} opts
 * @returns {HTMLButtonElement|null}
 */
export function stoppedMeButton(opts) {
  const signal = stoppedMeSignal(opts?.face);
  if (!signal) return null;
  const doc = opts.document || document;
  const note = typeof opts.note === "function" ? opts.note : noteFriction;
  const flush = typeof opts.flush === "function" ? opts.flush : flushFriction;
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "stopped-me";
  btn.setAttribute(STOPPED_ME_ATTR, signal);
  btn.dataset.panel = String(opts.panel || "");
  btn.textContent = tr("This stopped me");
  btn.title = tr("Counts one stuck moment for this face — aggregate, no name attached. It does not send a message.");
  btn.style.cssText =
    "margin-top:6px;font-size:var(--lux-fs-xs, 0.8rem);background:transparent;color:var(--lux-text-muted, #9aa1ad);" +
    "border:1px dashed #3a4250;border-radius:4px;padding:2px 8px;cursor:pointer";
  btn.addEventListener("click", () => {
    if (btn.dataset.noted === "1") return;
    try {
      note(signal, String(opts.panel || ""));
    } catch {
      /* side hook — never fails the face */
    }
    btn.dataset.noted = "1";
    btn.disabled = true;
    btn.textContent = tr("Noted — counted, no name attached");
    btn.style.cursor = "default";
    try {
      void flush();
    } catch {
      /* best-effort */
    }
  });
  return btn;
}

/**
 * Append (once per host + face) under an honest empty.
 * @param {HTMLElement|null} host
 * @param {{ face: string, panel?: string, document?: Document }} opts
 */
export function appendStoppedMe(host, opts) {
  if (!host) return null;
  const signal = stoppedMeSignal(opts?.face);
  if (!signal) return null;
  const existing = host.querySelector(`[${STOPPED_ME_ATTR}="${signal}"]`);
  if (existing) return existing;
  const btn = stoppedMeButton({ ...opts, document: opts.document || host.ownerDocument || document });
  if (btn) host.appendChild(btn);
  return btn;
}

export default { stoppedMeSignal, stoppedMeButton, appendStoppedMe };
