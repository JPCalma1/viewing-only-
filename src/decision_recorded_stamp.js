/**
 * Sign-in and time on a decided row.
 * New ledger lines keep a hash, not a plaintext name or email.
 */

import { tr } from "./i18n.js";

const DECIDED = new Set(["validated", "rejected", "committed"]);

/**
 * @param {unknown} entry
 * @returns {string} empty until a person has decided the row
 */
export function decisionRecordedStamp(entry) {
  const row = entry && typeof entry === "object" ? entry : {};
  const state = String(row.state || "").trim().toLowerCase();
  if (!DECIDED.has(state)) return "";
  const hist = Array.isArray(row.state_history) ? row.state_history : [];
  const hit = [...hist].reverse().find((ev) => String(ev?.to_state || "").trim().toLowerCase() === state);
  // An edit/creation timestamp is not evidence of who made this decision.
  if (!hit) return tr("Decision event not recorded");
  const when = String(hit.ts || "").trim();
  const email = String(hit?.actor_email || "").trim();
  const hash = String(hit?.actor_subject_hash || "").trim();
  const who = email ? `${tr("Recorded for")} ${email}`
    : hash ? tr("Recorded actor") : tr("Actor not recorded");
  const bits = [who];
  if (when) bits.push(when);
  if (!email && hash) bits.push(hash);
  return bits.join(" · ");
}
