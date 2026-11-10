/**
 * Chat friction doctor — look-class "where do operators get lost?" answer.
 *
 * Reads the cached fleet friction summary (friction_evidence.js; TTL ~5min)
 * and names the top stuck signals this week. Look only: paints a card,
 * pathways to Help — never auto-opens, never ranks people (the ledger is
 * aggregate by design, FRICTION_EVIDENCE.md).
 */

import { tr } from "./i18n.js";
import { lastFrictionMiss, lastFrictionSummary, primeFrictionSummary } from "./friction_evidence.js";

/**
 * Conservative matcher: friction / lost-where asks only.
 * @param {string} text
 * @returns {boolean}
 */
export function matchFrictionAsk(text) {
  const t = String(text || "").trim().toLowerCase();
  if (!t) return false;
  if (/^how (?:do i|to)\b/.test(t) || /^paano\b/.test(t)) return false;
  if (/\bwhere do (?:users|operators|people|we) get (?:lost|stuck)\b/.test(t)) return true;
  if (/\bfriction (?:evidence|report|summary|signals?)\b/.test(t)) return true;
  if (/\bsaan (?:naliligaw|naiipit)\b/.test(t)) return true;
  return false;
}

/**
 * @returns {{ answer: string, buttonLabel: string, pathwayId: string }}
 */
export function buildFrictionDoctorReply() {
  const look = tr("Chat can read this bid's status. It won't take actions for you.");
  const fence = tr("Aggregate counts only — never per-person; advisory, not authoritative.");
  const summary = lastFrictionSummary();
  // Warm the cache for the next ask — fire-and-forget, look stays sync.
  void primeFrictionSummary();
  if (!summary) {
    const miss = lastFrictionMiss();
    const absent =
      miss === "auth"
        ? tr(
            "Friction glance needs a signed-in session — Team Sign-in. Not a public summary. Weekly read stays a founder habit.",
          )
        : miss === "off"
          ? tr("Friction glance is off or the gateway is not configured — IT check. Not a public summary.")
          : miss === "error"
            ? tr("Friction glance failed this look — try again after sign-in. Not a public summary.")
            : tr("No friction summary loaded yet — ask again in a moment (the glance warms in the background).");
    return {
      answer: `${absent}\n${fence}\n${look}`,
      buttonLabel: tr("Open Help"),
      pathwayId: "help",
    };
  }
  const top = Array.isArray(summary.top) ? summary.top : [];
  const lines = [];
  if (!top.length) {
    lines.push(
      tr("No stuck moments recorded this week ({week}) — the ledger is honestly empty.").replace(
        "{week}",
        String(summary.week || ""),
      ),
    );
  } else {
    lines.push(
      tr("Top stuck moments this week ({week}):").replace("{week}", String(summary.week || "")),
    );
    for (const row of top.slice(0, 5)) {
      lines.push(`· ${row.signal} — ${row.count}`);
    }
  }
  // D5 — the Monday reading: how the top signal moved and which hygiene ship it names.
  const cadence = summary.cadence && typeof summary.cadence === "object" ? summary.cadence : null;
  if (cadence && cadence.line) lines.push(String(cadence.line));
  lines.push(fence);
  lines.push(look);
  return {
    answer: lines.join("\n"),
    buttonLabel: tr("Open Help"),
    pathwayId: "help",
  };
}
