/**
 * U-6 — intent on the snapshot, scope as the bank, schedule as Issue / Command.
 * Lived readings from artefacts. Never invented 0. Not landing copy.
 */

import { tr } from "./i18n.js";

export const INTENT_ON_SNAPSHOT = "Intent: RCD¹ on this snapshot.";
export const INTENT_ABSENT = "Intent: RCD¹ absent on this snapshot.";
export const INTENT_SQUEEZE = "Intent: RCD¹ is the squeeze.";
export const SCOPE_AS_BANK = "Scope: the bank (coverage of assemblies).";
export const SCHEDULE_ISSUE = "Schedule: Issue is this pack.";
export const SCHEDULE_COMMAND =
  "Schedule: Command names problems from the artefacts.";

/**
 * @param {{ rcd?: string, intent?: string, scope?: string, assemblies?: unknown, schedule?: string, consumed?: boolean, command?: boolean }} read
 * @returns {string}
 */
export function useCaseLivedLine(read) {
  const blob = read && typeof read === "object" ? read : {};
  const bits = [];
  const intent = String(blob.intent || blob.rcd || "").trim();
  if (intent === "present") bits.push(tr(INTENT_ON_SNAPSHOT));
  else if (intent === "absent") bits.push(tr(INTENT_ABSENT));
  else if (intent) bits.push(`${tr(INTENT_SQUEEZE)} · ${intent}`);
  if (blob.scope === "bank" || blob.consumed) {
    const n = Number(blob.assemblies);
    bits.push(
      Number.isFinite(n) && n > 0 ? `${tr(SCOPE_AS_BANK)} · ${n} assemblies` : tr(SCOPE_AS_BANK),
    );
  }
  if (blob.schedule === "issue") bits.push(tr(SCHEDULE_ISSUE));
  if (blob.schedule === "command" || blob.command) bits.push(tr(SCHEDULE_COMMAND));
  return bits.join(" · ");
}

export default { useCaseLivedLine, INTENT_ON_SNAPSHOT, SCOPE_AS_BANK, SCHEDULE_ISSUE };
