/**
 * First-run journey (data) — the nine coached steps, as pure data.
 *
 * This is the bridge between three things that already exist separately:
 *   1. `FIRST_RUN_STEPS` (first_run_guide.js) — the Help checklist ids/titles.
 *   2. The real shell controls a new operator must touch.
 *   3. The event-bus topics the signals probe already consumes.
 *
 * Each journey step reuses a `FIRST_RUN_STEPS` id (so coach progress and the
 * Help checklist write the *same* doneIds store — one source of truth), points
 * at a real, stable control, and declares how it advances:
 *
 *   - `advance.topic`         — resolve when this event-bus topic fires (the
 *                               user actually did the thing). Optional payload
 *                               filter via `advance.where = {key, equals}`.
 *   - `advance.onTargetClick` — resolve when the user clicks the very control
 *                               we spotlighted (e.g. "open Docs").
 *   - none                    — a read-only step; advances on the bubble's Next.
 *
 * Next / Skip / Exit are always on the bubble, so no step can trap a user.
 *
 * Targets are mode-robust. The shell is a cohort rollout (classic *or* spine):
 * in classic every panel hides behind the "More" flyout; in spine three actions
 * live in the always-visible command bar and EA is rehosted inline. So each
 * target is a *selector list* — its own `data-coach` hook first, then the spine
 * control, then the classic drawer toggle — and the overlay points at the first
 * *visible* match. Every step sets `openMenuFirst`, but the host treats it as
 * "open the flyout only if the chosen target isn't already on screen", so it
 * surfaces a drawer toggle in classic without dismissing a panel already open
 * in spine. Every selector resolves to a real element, so no `data-coach`
 * attributes need adding yet.
 */

import { FIRST_RUN_STEPS } from "../first_run_guide.js";

/** The event-bus topics this journey reacts to (must be real published topics). */
export const KNOWN_JOURNEY_TOPICS = Object.freeze([
  "ingest:row_added",
  "bid:context_changed",
  "decision:row_added",
  "dfma:coordination_state_updated",
]);

const _TITLES = new Map(FIRST_RUN_STEPS.map((s) => [s.id, s.title]));

/**
 * The nine steps, in the canonical first-run order. Order matches
 * `FIRST_RUN_STEPS` so the coach walks the same path the checklist lists.
 */
export const FIRST_RUN_JOURNEY = Object.freeze([
  {
    id: "connect",
    target:
      '[data-coach="connect"], [data-role="welcome-selfcheck"], [data-command="openSettings"], #toggle_chat',
    // Settings is parked under More. Opening the flyout here covers the
    // coach's Next button, so leave the menu closed and narrate the check.
    openMenuFirst: false,
    advance: { onTargetClick: true },
    narration:
      "Sign in with Microsoft. Use Chat \u2192 Settings only if connection needs a check.",
  },
  {
    id: "upload",
    target:
      '[data-coach="upload"], [data-command="addData"], #bid_panel, #toggle_bid_upload',
    panel: "bid_upload",
    spineStage: "bring_in",
    openMenuFirst: true,
    advance: { topic: "ingest:row_added" },
    narration:
      "Bring in (Feed). From SharePoint or Live Bid Package. Add ID + MEP, Upload, Request reprocess. Chat cannot ingest. Ask: is the bid in? Not SKU. I'll move on when the first row lands.",
  },
  {
    id: "open",
    target: '[data-coach="open"], #versions_panel, #toggle_versions',
    panel: "versions",
    spineStage: "bring_in",
    openMenuFirst: true,
    advance: { topic: "bid:context_changed" },
    narration:
      "Open loads the bid. Versions \u2192 Open the newest snapshot. Ask: Opened? Honest empty? Bring in (Feed) can keep taking files. Authored Promote can unlock Formations (Loop Monitor) while types are still empty. The design-intent pack (RCD) rides in with the snapshot.",
  },
  {
    id: "docs",
    // Ring the Docs panel content once it's open — the flyout toggle is hidden
    // again after the panel opens, which used to leave the ring on a stale box.
    target: '[data-coach="docs"], #docs_panel, #toggle_docs',
    panel: "docs",
    spineStage: "understand",
    openMenuFirst: true,
    advance: { onTargetClick: true },
    narration:
      "Docs support Formations \u2014 not the long path. Replaced means a newer revision. Ask shape on STEP / Pattern, not here.",
  },
  {
    id: "decide",
    target: '[data-coach="decide"], #decision_space_panel',
    panel: "decision_space",
    // Decide home is Decision Space (D8). Leftover EA stays on the gates step (Chat-only). Reveal Decide so the ring has a target.
    spineStage: "decide",
    openMenuFirst: true,
    advance: { topic: "decision:row_added" },
    narration:
      "Human gate \u2014 not a fourth depth. Accept, Reject, or Defer after types exist. Old Governance is Chat-only. Approve is Withdraw (Detail). I'll move on when you decide one.",
  },
  {
    id: "gates",
    target: '[data-coach="gates"], #manufacturing_panel, #toggle_manufacturing',
    panel: "manufacturing",
    spineStage: "issue",
    openMenuFirst: true,
    advance: {}, // reading step — advances on Next
    narration:
      "Old \u00a75.1 gate colours live on Menu. Clearance is Platform Command. Soft gates warn, never block. Click Next when done.",
  },
  {
    id: "command",
    target: '[data-coach="command"], #manufacturing_panel, #toggle_manufacturing',
    panel: "manufacturing",
    spineStage: "issue",
    openMenuFirst: true,
    advance: {},
    narration:
      "Detail \u00b7 clearance. Platform Command ranks Do this #1 and points to the panel that clears open Form · surface path (Formless) · Fix work (FFF). Ask: is that work quiet? Follow that panel. Click Next after reading the top problem.",
  },
  {
    id: "issue",
    target: '[data-coach="issue"], #outputs_panel, #toggle_outputs',
    panel: "outputs",
    spineStage: "issue",
    openMenuFirst: true,
    advance: {},
    narration:
      "Detail. Outputs = look. Withdraw = release. evidence_pack = board. Ask: looking or releasing? A person still clicks Approve.",
  },
  {
    id: "ask",
    target: '[data-coach="ask"], [data-command="askAi"], #chat_panel, #toggle_chat',
    panel: "chat",
    openMenuFirst: true,
    advance: { onTargetClick: true },
    narration:
      "Map \u2014 ask the category for the tab you are on: ingest / shape / gate / clearance. Chat: what's next or the interior-order walk (SOS). Yellow What's next owns the click. No citation means verify before trusting it.",
  },
]);

export const JOURNEY_TOTAL = FIRST_RUN_JOURNEY.length;

/**
 * Topic → step id map for *passive* checklist auto-ticking (Help panel). When
 * one of these fires we mark the matching step done even outside a coached run,
 * so the checklist reflects what the operator has actually done.
 */
export const STEP_ADVANCE_TOPICS = Object.freeze([
  { topic: "ingest:row_added", stepId: "upload" },
  { topic: "bid:context_changed", stepId: "open" },
  { topic: "decision:row_added", stepId: "decide" },
  { topic: "dfma:coordination_state_updated", stepId: "gates" },
]);

/**
 * Compile the journey into a tour script (an array of `spotlight` steps the
 * pure `runTour`/`parseTourScript` runner understands). The coach host supplies
 * the `spotlight` implementation; this only shapes data.
 *
 * @param {ReadonlyArray<object>} [journey]
 * @returns {Array<object>} tour steps
 */
export function buildFirstRunTour(journey = FIRST_RUN_JOURNEY) {
  const list = Array.isArray(journey) ? journey : [];
  const total = list.length;
  return list.map((s) => ({
    id: s.id,
    label: _TITLES.get(s.id) || s.id,
    narration: s.narration,
    action: {
      kind: "spotlight",
      target: s.target,
      text: s.narration,
      total,
      openMenuFirst: !!s.openMenuFirst,
      panel: s.panel || "",
      spineStage: s.spineStage || "",
      awaitTopic: (s.advance && s.advance.topic) || "",
      awaitWhere: (s.advance && s.advance.where) || null,
      advanceOnTargetClick: !!(s.advance && s.advance.onTargetClick),
      timeoutMs: (s.advance && s.advance.timeoutMs) || 0,
    },
  }));
}

export default {
  FIRST_RUN_JOURNEY,
  JOURNEY_TOTAL,
  KNOWN_JOURNEY_TOPICS,
  STEP_ADVANCE_TOPICS,
  buildFirstRunTour,
};
