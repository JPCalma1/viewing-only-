/**
 * Visible climb — the co-pilot's path as a painted itinerary
 * (VISIBLE_CLIMB.md). Pure helpers: derive the OE move's waiting signal so
 * the Trace line is whole, and shape the ranked plan (`nextActionPlan.actions`
 * — already computed, never painted before) into PATH AHEAD rows that say
 * which gate each step will hit. A map, advisory, repaints on every re-read.
 * Yellow What's next keeps the click.
 */

/** How many planned steps the itinerary paints. */
export const PATH_AHEAD_LIMIT = 3;

export const PATH_AHEAD_HEAD = "PATH AHEAD — the co-pilot's map";

export const PATH_AHEAD_FENCE =
  "Advisory — repaints on evidence; yellow What's next owns the click. Gates stay human.";

/**
 * Which gate a planned step will hit, from the plan action's stage/command.
 * Conservative: gates are named only where the stage guarantees one.
 * @param {{ stage?: string, command?: string }} action
 * @returns {string}
 */
export function gateLineForAction(action) {
  const stage = String((action && action.stage) || "").trim();
  const command = String((action && action.command) || "").trim();
  if (stage === "decide" || command === "openVendorLinks") {
    return "human gate: Decide (Accept / Reject / Defer)";
  }
  if (stage === "issue") {
    return "human gate: Approve stays Withdraw";
  }
  return "look / navigate — no write";
}

const _STAGE_DEPTH = Object.freeze({
  bring_in: "feed",
  understand: "formations",
  decide: "decide",
  issue: "detail",
});

/**
 * Shape the ranked plan into itinerary rows. Steps beyond the current
 * Do this #1 (the caller decides whether to skip index 0 — the ledger
 * paints from step 1 because the Ask already IS step 0).
 * @param {Array<object>|null|undefined} actions nextActionPlan.actions
 * @param {{ limit?: number, skipTop?: boolean }} [opts]
 * @returns {Array<{ title: string, depth: string, gate: string }>}
 */
export function buildPathAhead(actions, opts = {}) {
  const list = Array.isArray(actions) ? actions.filter(Boolean) : [];
  const start = opts.skipTop ? 1 : 0;
  const limit = Math.max(0, Number(opts.limit ?? PATH_AHEAD_LIMIT));
  const rows = [];
  for (const a of list.slice(start, start + limit)) {
    const title = String(a.title || "").trim();
    if (!title) continue;
    rows.push({
      title,
      depth: _STAGE_DEPTH[String(a.stage || "").trim()] || "",
      gate: gateLineForAction(a),
    });
  }
  return rows;
}

/**
 * One muted line for narrow surfaces (the loop ribbon): the map as text.
 * Empty when there is no path — never an invented itinerary.
 * @param {Array<{ title: string }>} rows
 * @returns {string}
 */
export function pathAheadLine(rows) {
  const titles = (Array.isArray(rows) ? rows : [])
    .map((r) => String((r && r.title) || "").trim())
    .filter(Boolean);
  if (!titles.length) return "";
  return `Path ahead (map): ${titles.join(" → ")}`;
}

/**
 * The OE move's waiting-signal id, derived from the same evidence the reply
 * computed — so the ledger Trace (signal → root → depth) is whole instead of
 * root-only. Ids come from the sealed WAITING_SIGNAL_DEPTH map.
 * @param {{ opened?: boolean, processWaiting?: boolean, approveReady?: boolean, needDraft?: boolean, stage?: string }} input
 * @returns {string}
 */
export function deriveOeMoveSignal(input = {}) {
  if (!input.opened) return "open_bid";
  if (input.processWaiting) return "process";
  if (input.approveReady) return "ready_for_approve";
  if (input.needDraft) return "create_draft";
  const stage = String(input.stage || "").trim();
  if (stage === "feed") return "mint_pending";
  if (stage === "formations") return "pattern_climb";
  if (stage === "detail") return "onm_climb";
  if (stage === "quiet") return "quiet";
  return "climb_focus";
}

export default {
  PATH_AHEAD_LIMIT,
  PATH_AHEAD_HEAD,
  PATH_AHEAD_FENCE,
  gateLineForAction,
  buildPathAhead,
  pathAheadLine,
  deriveOeMoveSignal,
};
