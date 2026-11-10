/**
 * Chat generation doctor — look-class "what did this bid generate?" answer.
 *
 * Reads the last `pack.generation` glance (droplet mint echo) and answers
 * with counts. Outputs when minted; Versions wait when not. Look only: paints a card, never
 * auto-opens. Reply shape matches the ingest doctor so
 * `paintIngestDoctorTurn` is reused. Never invents counts — a publish that
 * predates the summary waits on Versions for the ticket (never Approve-first).
 */

import { tr } from "./i18n.js";
import { lastGeneration } from "./loop_context_client.js";
import { generationGlanceLines } from "./generation_glance.js";
import { WAIT_TICKET_VERSIONS_LABEL } from "./process_vocabulary.js";

/**
 * Conservative matcher: mint/generate asks only. Never steals how-to,
 * what-now, or the ingest doctor's "why isn't it in" asks.
 * @param {string} text
 * @returns {boolean}
 */
export function matchGenerationAsk(text) {
  const t = String(text || "").trim().toLowerCase();
  if (!t) return false;
  if (/^how (?:do i|to)\b/.test(t) || /^paano\b/.test(t)) return false;
  if (/\bwhat (?:did|has|was)\b.*\b(mint|generat)/.test(t)) return true;
  if (/\b(mints?|minted|generated)\b.*\bthis bid\b/.test(t)) return true;
  if (/\bgeneration (?:summary|status|glance)\b/.test(t)) return true;
  if (/\bnext for (?:the )?generation\b/.test(t)) return true;
  if (/\bano ang na-?mint\b/.test(t)) return true;
  return false;
}

/**
 * @returns {{ answer: string, buttonLabel: string, pathwayId: string }}
 */
export function buildGenerationDoctorReply() {
  const look = tr("Chat can read this bid's status. It won't take actions for you.");
  const glance = lastGeneration();
  const lines = generationGlanceLines(glance);
  lines.push(look);
  const present = Boolean(glance && glance.present === true);
  return {
    answer: lines.join("\n"),
    buttonLabel: present ? tr("Open Outputs") : tr(WAIT_TICKET_VERSIONS_LABEL),
    pathwayId: present ? "outputs" : "versions",
  };
}
