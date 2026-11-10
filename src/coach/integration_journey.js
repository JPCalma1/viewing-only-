/**
 * Integration journey (data) — the deepened, end-to-end workspace walkthrough.
 *
 * Where `first_run_journey.js` teaches the nine core controls, this journey
 * proves the WHOLE orchestration runs against a connected (mock) SharePoint
 * workspace: sign in -> connect -> pull files -> open a snapshot -> read docs
 * -> decide a proposal -> read the gates -> ask AI -> send/download back out.
 *
 * It is a *sibling* of the first-run journey, not a replacement: the original
 * 9-step coach (and its e2e) is untouched. This one is launched explicitly
 * ("Workspace tour") and, on completion, hands the live signals summary to the
 * functionality-evaluation scorecard so the operator sees, concretely, that
 * every stage of the engine actually fired.
 *
 * Same step grammar as the first-run journey:
 *   - `advance.topic`         — resolve when this bus topic fires (real work).
 *   - `advance.onTargetClick` — resolve when the spotlighted control is clicked.
 *   - none                    — a reading step; advances on the bubble's Next.
 *
 * Targets are mode-robust selector LISTS (own `data-coach`/`data-workspace`
 * hook first, then the spine control, then the classic drawer toggle); the
 * overlay points at the first on-screen match. Steps that live inside the
 * body-overlay picker (`data-workspace-picker="…"`) need no `openMenuFirst`
 * because the picker is already on top; drawer-hosted steps set it so classic
 * mode surfaces the control. Every step keeps Next/Skip/Exit, so nothing traps.
 */

import { FIRST_RUN_STEPS } from "../first_run_guide.js";

/** Bus topics this journey reacts to (must be real published topics). */
export const KNOWN_INTEGRATION_TOPICS = Object.freeze([
  "workspace:connected",
  "workspace:files_pulled",
  "workspace:files_downloaded",
  "workspace:files_pushed",
  "bid:context_changed",
  "decision:row_added",
]);

/** Titles for the workspace-specific steps (the loop steps reuse the checklist). */
const _WS_TITLES = Object.freeze({
  ws_signin: "Sign in to your workspace",
  ws_open: "Open your SharePoint",
  ws_connect: "Connect the workspace",
  ws_pull: "Pull files into AEP AI",
  spine_rcd: "See the design-intent baseline",
  spine_runtime: "Watch the runtime propose",
  ws_out: "Send results back",
});

const _LOOP_TITLES = new Map(FIRST_RUN_STEPS.map((s) => [s.id, s.title]));

/** Resolve a human title for a step id (workspace-specific first, then loop). */
export function titleForStep(id) {
  return _WS_TITLES[id] || _LOOP_TITLES.get(id) || id;
}

/**
 * The full integration walkthrough, in canonical order. Loop steps reuse the
 * `FIRST_RUN_STEPS` ids (open/docs/decide/gates/ask) so coach progress and the
 * Help checklist write the SAME doneIds store; workspace steps use `ws_*` ids.
 */
export const INTEGRATION_JOURNEY = Object.freeze([
  {
    id: "ws_signin",
    target:
      '[data-coach="signin"], [data-shell-region="identity"] .id-header-action, [data-shell-region="identity"]',
    openMenuFirst: false,
    advance: {}, // orientation — soft sign-in reloads, so we never await it mid-run
    narration:
      "This is your MDCC workspace identity. Signing in with your @mdcc email is the door to your SharePoint — everything you pull or send back is stamped with it.",
  },
  {
    id: "ws_open",
    target:
      '[data-workspace="browse"], [data-workspace="segment-sharepoint"], [data-coach="upload"], #bid_panel, #toggle_bid_upload',
    panel: "bid_upload",
    openMenuFirst: true,
    advance: { onTargetClick: true },
    narration:
      "Open Bid Upload, switch to From SharePoint, then Open my SharePoint. That opens your document libraries. Chat cannot ingest.",
  },
  {
    id: "ws_connect",
    target: '[data-workspace-picker="connect"]',
    openMenuFirst: false,
    advance: { topic: "workspace:connected" },
    narration:
      "Open my SharePoint. Real MDCC libraries mean you are live. Practice files only when you are not signed in \u2014 use From my computer. Do not wait on Chat or IT.",
  },
  {
    id: "ws_pull",
    // Ring the Pull control specifically. The old `[data-workspace-item]`
    // fallback could ring an arbitrary (or stale) file row when Pull was
    // disabled; a clean centred-bubble fallback is better than a wrong anchor.
    target: '[data-workspace-picker="pull"]',
    openMenuFirst: false,
    advance: { topic: "workspace:files_pulled" },
    narration:
      "Tick the drawings, specs, IFC or BOQ you need, then Pull into AEP AI. Each file lands in your bid carrying its SharePoint lineage (item id, revision, web link).",
  },
  {
    id: "open",
    target: '[data-coach="open"], #versions_panel, #toggle_versions',
    panel: "versions",
    openMenuFirst: true,
    advance: { topic: "bid:context_changed" },
    narration:
      "Open loads the bid. Versions \u2192 Open the newest snapshot. Ask: Opened? Honest empty? Bring in (Feed) can keep taking files. Authored Promote can unlock Formations (Loop Monitor) while types are still empty.",
  },
  {
    id: "spine_rcd",
    target: "[data-spine-rcd]",
    spineStage: "understand",
    openMenuFirst: false,
    advance: {}, // reading step — the window is always present
    narration:
      "Formations \u00b7 shape. This is the design-intent baseline (code \u00b7 scope \u00b7 intent). It constrains \u2014 trade walls don't. Ask: types? Pattern? Click Next.",
  },
  {
    id: "spine_runtime",
    // Prefer the live "Next" hint, then the last-publish record, then the
    // RCD window — so the spotlight always lands on a present surface even
    // when the loop is momentarily clean.
    target: "[data-spine-next], [data-spine-published], [data-spine-rcd]",
    spineStage: "understand",
    openMenuFirst: false,
    advance: {}, // reading step
    narration:
      "Yellow What's next is the GPS \u2014 this tour is not the long path. Ask the category for the tab you are on. The engine proposes; you still Approve.",
  },
  {
    id: "docs",
    target: '[data-coach="docs"], #docs_panel, #toggle_docs',
    panel: "docs",
    openMenuFirst: true,
    advance: { onTargetClick: true },
    narration:
      "Docs support Formations \u2014 not the long path. Replaced means a newer revision. Ask shape on STEP / Pattern, not here.",
  },
  {
    id: "decide",
    target: '[data-coach="decide"], #decision_space_panel',
    // Decide home is Decision Space (D8). Reveal the Decide pane so the ring has a target.
    spineStage: "decide",
    panel: "decision_space",
    openMenuFirst: true,
    advance: { topic: "decision:row_added" },
    narration:
      "Human gate \u2014 not a fourth depth. Accept, Reject, or Defer after types exist. Old Governance is Chat-only. Approve is Withdraw. I'll move on when you decide one.",
  },
  {
    id: "gates",
    target: '[data-coach="gates"], #manufacturing_panel, #toggle_manufacturing',
    spineStage: "issue",
    panel: "manufacturing",
    openMenuFirst: true,
    advance: {}, // reading step
    narration:
      "Old \u00a75.1 gate colours live on Menu. Clearance is Platform Command. Soft gates warn, never block. Click Next when you've read them.",
  },
  {
    id: "command",
    target: "#manufacturing_panel, #toggle_manufacturing",
    spineStage: "issue",
    panel: "manufacturing",
    openMenuFirst: true,
    advance: {},
    narration:
      "Detail \u00b7 clearance. Platform Command ranks Do this #1 and points to the panel that clears open Form · surface path (Formless) · Fix work. Ask: is that work quiet? Click Next after reading the top problem.",
  },
  {
    id: "issue",
    target: "#outputs_panel, #toggle_outputs",
    spineStage: "issue",
    panel: "outputs",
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
      "Map \u2014 ask ingest / shape / gate / clearance for the tab you are on. Chat: what's next or the interior-order walk. Yellow What's next owns the click.",
  },
  {
    id: "ws_out",
    target:
      '[data-workspace="push"], [data-workspace="download"], [data-workspace="segment-sharepoint"], #toggle_bid_upload',
    openMenuFirst: true,
    // Either way of closing the loop advances it — a push-only operator should
    // not be stranded waiting for a download that never comes.
    advance: { topics: ["workspace:files_pushed", "workspace:files_downloaded"] },
    narration:
      "Close the loop: Download from AEP AI for your records, or Send to SharePoint workspace to write a governed copy back where your team will find it.",
  },
]);

export const INTEGRATION_TOTAL = INTEGRATION_JOURNEY.length;

/**
 * Compile the journey into a tour script the pure `runTour`/`parseTourScript`
 * runner understands. The coach host supplies the `spotlight` implementation;
 * this only shapes data.
 *
 * @param {ReadonlyArray<object>} [journey]
 * @returns {Array<object>} tour steps
 */
export function buildIntegrationTour(journey = INTEGRATION_JOURNEY) {
  const list = Array.isArray(journey) ? journey : [];
  const total = list.length;
  return list.map((s) => ({
    id: s.id,
    label: titleForStep(s.id),
    narration: s.narration,
    action: {
      kind: "spotlight",
      target: s.target,
      text: s.narration,
      total,
      openMenuFirst: !!s.openMenuFirst,
      spineStage: s.spineStage || "",
      panel: s.panel || "",
      awaitTopic: (s.advance && s.advance.topic) || "",
      awaitTopics: (s.advance && s.advance.topics) || null,
      awaitWhere: (s.advance && s.advance.where) || null,
      advanceOnTargetClick: !!(s.advance && s.advance.onTargetClick),
      timeoutMs: (s.advance && s.advance.timeoutMs) || 0,
    },
  }));
}

export default {
  INTEGRATION_JOURNEY,
  INTEGRATION_TOTAL,
  KNOWN_INTEGRATION_TOPICS,
  titleForStep,
  buildIntegrationTour,
};
