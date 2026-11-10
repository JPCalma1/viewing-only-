/**
 * Chat path doctor — "show me the path" answered locally, zero tokens
 * (VISIBLE_CLIMB.md). Field report: path asks fell through to the paid LLM
 * and died on a 402 wall, while the itinerary was ALREADY computed client-side
 * (`nextActionPlan`). Deterministic before probabilistic: this ask class
 * never costs a token and never needs credits. Look-only — the map, not the
 * GPS; yellow What's next keeps the click.
 */

import { tr } from "./i18n.js";
import { nextActionPlan } from "./state/stores.js";
import { buildPathAhead, PATH_AHEAD_FENCE } from "./visible_climb.js";

const _PATHISH =
  /(^|\b)(path ahead|show (?:me )?the path|the path|co-?pilot path|climb path|itinerary|plan ahead|what'?s the plan|where (?:is|are) (?:the )?co-?pilot (?:going|headed)|saan (?:ang|papunta ang) (?:path|co-?pilot|plano)|anong path)(\b|$)/i;

/**
 * A path/itinerary ask (EN + Tagalog). Bare "path" counts too — but never
 * "pathway" (that word belongs to buttons) and never how-to phrasing.
 * @param {string} text
 */
export function matchPathAsk(text) {
  const t = String(text || "").trim();
  if (!t || t.length > 200) return false;
  if (/^how\b|^paano\b/i.test(t)) return false;
  if (/pathway/i.test(t)) return false;
  if (/^path$/i.test(t)) return true;
  return _PATHISH.test(t);
}

/**
 * Build the look-only itinerary reply from the live ranked plan.
 * @param {{ plan?: object|null }} [deps] injected for tests
 * @returns {{ answer: string, buttonLabel: string, pathwayId: string }}
 */
export function buildPathDoctorReply(deps = {}) {
  let plan = deps.plan;
  if (plan === undefined) {
    try {
      plan = nextActionPlan.get?.() || null;
    } catch {
      plan = null;
    }
  }
  const top = plan && plan.top ? plan.top : null;
  const ahead = buildPathAhead(plan ? plan.actions : null, { skipTop: true });
  const lines = [tr("The co-pilot's path — a map, not a promise:")];
  if (!top) {
    lines.push(
      tr("No ranked step yet — open a bid and the path paints itself from evidence."),
    );
  } else {
    lines.push(`${tr("Now:")} ${String(top.title || "")}`);
    ahead.forEach((row, i) => {
      lines.push(`${i + 1}. ${row.title} — ${tr(row.gate)}`);
    });
    if (!ahead.length) {
      lines.push(tr("Nothing ranked beyond the current step — the map repaints as evidence lands."));
    }
  }
  lines.push(tr(PATH_AHEAD_FENCE));
  lines.push(tr("This answer is local — it costs no AI credits."));
  return {
    answer: lines.join("\n"),
    buttonLabel: tr("Open Loop Monitor"),
    pathwayId: "loop_monitor",
  };
}

export default { matchPathAsk, buildPathDoctorReply };
