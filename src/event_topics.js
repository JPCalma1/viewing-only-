/**
 * event_topics.js — the canonical event-bus contract (P0 guardrail).
 *
 * WHY THIS EXISTS
 * ---------------
 * Bus topics used to be raw strings scattered across ~65 publish()/subscribe()
 * call sites with no registry. A typo or an unregistered topic coupled two
 * modules invisibly and broke silently ("works in the shell, dead in a panel").
 *
 * This module is the SINGLE SOURCE OF TRUTH for every bus topic:
 *   - `TOPICS`         — frozen constants. Import these instead of typing
 *                        strings, so a typo is a build error, not a silent miss.
 *   - `TOPIC_REGISTRY` — the per-topic contract: payload shape, who publishes,
 *                        who subscribes, and a status.
 *
 * The enforcement test (`__tests__/unit/event_topics.spec.js`) fails CI if:
 *   - any publish()/subscribe() literal in `src/` is NOT registered here, or
 *   - an `active` topic has no publisher or no subscriber (dead wiring),
 *
 * Adding a feature with a new topic? Register it here FIRST — the test will
 * point you back to this file if you forget. That is the whole point: keep the
 * bus governed so the runtime stays legible as it grows.
 *
 * `status`:
 *   - "active"   — live in both directions; must have ≥1 publisher AND ≥1 subscriber.
 *   - "reserved" — intentionally wired on one side only (forward-declared);
 *                  exempt from the both-ends check, but still must be registered.
 */

/** Canonical topic constants. Prefer `TOPICS.X` over a raw string at call sites. */
export const TOPICS = Object.freeze({
  PARAMS_SAVED: "params:saved",
  BID_CONTEXT_CHANGED: "bid:context_changed",
  INGEST_ROW_ADDED: "ingest:row_added",
  DECISION_ROW_ADDED: "decision:row_added",
  REQUEST_OPEN_PANEL: "request:open_panel",
  REQUEST_SET_STAGE: "request:set_stage",
  REQUEST_COMMIT_GENERATED_STEP: "request:commit_generated_step",
  NAVIGATION_PANEL_CHANGED: "navigation:panel_changed",
  VERSIONS_START_WAITING_POLL: "versions:start_waiting_poll",
  BID_EVENT: "bid:event",

  COACH_START: "coach:start",
  COACH_STEP_COMPLETED: "coach:step_completed",
  COACH_JOURNEY_COMPLETED: "coach:journey_completed",

  WORKSPACE_SESSION_OPEN: "workspace:session_open",
  WORKSPACE_CONNECTED: "workspace:connected",
  WORKSPACE_FILES_PULLED: "workspace:files_pulled",
  WORKSPACE_FILES_PUSHED: "workspace:files_pushed",
  WORKSPACE_FILES_DOWNLOADED: "workspace:files_downloaded",
  WORKSPACE_REVISION_FLAGGED: "workspace:revision_flagged",
  WORKSPACE_REUSE_SURFACED: "workspace:reuse_surfaced",

  DFMA_STATE_UPDATED: "dfma:coordination_state_updated",
  DFMA_LANE_WARNING: "dfma:lane_warning",
  DFMA_LANE_ERROR: "dfma:lane_error",

  AUTONOMY_PROPOSED: "autonomy:proposed",
  AUTONOMY_ACCEPTED: "autonomy:accepted",
  AUTONOMY_STEERED: "autonomy:steered",
  RUNTIME_DRIVER_SET: "runtime:driver_set",

  RUNTIME_OBJECTIVE_CHANGED: "runtime:objective_changed",

  REUSE_EXPLORED: "reuse:explored",

  SCENE_CHANGED: "scene:changed",
  SCENE_SCALE_SAMPLE: "scene:scale_sample",
  VIEWER_GEOMETRY_CHANGED: "viewer:geometry_changed",
  STEP_PREVIEW_MISSING: "step_preview:missing",
  WORK_ARRIVED: "work:arrived",

  VIEW_PROJECTION_CHANGED: "view:projection_changed",

  STALE_MAP_READ: "stale_map:read",

  PANES_SCOPE_CHANGED: "panes:scope_changed",
  PANES_TRANSFORM_PREVIEW: "panes:transform_preview",
  PANES_ENTITY_PICKED: "panes:entity_picked",
});

/**
 * The contract for each topic. `publishers` / `subscribers` are the modules
 * known to use the topic today (documentation + the both-ends check); they are
 * representative, not exhaustive call-site lists.
 *
 * @type {Record<string, {
 *   payload: string,
 *   publishers: string[],
 *   subscribers: string[],
 *   status: "active" | "reserved",
 *   note?: string,
 * }>}
 */
export const TOPIC_REGISTRY = Object.freeze({
  [TOPICS.PARAMS_SAVED]: {
    payload:
      "{ project, bid, version } locally; { source:'sse', component_id } when fanned out from a remote SSE parameter_changed frame.",
    publishers: ["parameter_box.js", "main.js (SSE fan-out)"],
    subscribers: [
      "state/stores.js",
      "ui/toast_bridge.js",
      "workflow_efficiency.js",
      "llm_box.js",
      "orchestration_timeline.js",
      "signals_probe.js",
    ],
    status: "active",
  },
  [TOPICS.BID_CONTEXT_CHANGED]: {
    payload: "{ project, bid, prefix } — the active bid was (re)wired.",
    // PHASE_40 §4 rule 1: the one writer (open_bid_census.spec.js fails on any other).
    publishers: ["state/open_bid.js"],
    subscribers: [
      "state/stores.js",
      "parameter_box.js",
      "all_ingest_panel.js",
      "llm_box.js",
      "scene_box.js",
      "decision_strip.js",
      "decision_register_card.js",
      "orchestration_timeline.js",
      "help_panel.js",
      "signals_probe.js",
      // S12 c4 — every prefix-scoped panel resyncs via state/bid_sync.js:
      "state/bid_sync.js (step_decisions, procurement, vendor_autolink, vendor_catalog, withdraw, decision_space, ea_panel, identity_header, loop_monitor)",
      "manufacturing_dashboard_panel.js",
      "loop_monitor.js",
      "sharepoint_return_ui.js",
    ],
    status: "active",
  },
  [TOPICS.INGEST_ROW_ADDED]: {
    payload: "{ rowId?, source? } — a file entered the bid (any ingest path, incl. an Image Bank image used in the build).",
    publishers: ["bid_upload.js", "all_ingest_panel.js", "main.js"],
    subscribers: ["state/stores.js", "ui/toast_bridge.js", "help_panel.js", "orchestration_timeline.js", "signals_probe.js", "all_ingest_panel.js", "decision_strip.js", "loop_monitor.js", "decision_space_panel.js", "manufacturing_dashboard_panel.js", "live_board_panel.js", "tuesday_rail_face.js"],
    status: "active",
  },
  [TOPICS.DECISION_ROW_ADDED]: {
    payload:
      "{ source, kind, … } — ANY surface advanced the decide loop: EA proposal, STEP sign-off, vendor link, purchase order, deliverable, decision-space transition, or a remote decision fanned out from SSE. This is the platform's single decision pulse.",
    publishers: [
      "ea_panel.js",
      "step_decisions_panel.js",
      "vendor_autolink_panel.js",
      "procurement_panel.js",
      "withdraw_panel.js",
      "decision_space_panel.js",
      "viewer_climb_propose.js",
      "pdf_boq_review_ui.js",
      "osm_bind_ui.js",
      "main.js (SSE fan-out)",
    ],
    subscribers: [
      "state/stores.js",
      "ui/toast_bridge.js",
      "help_panel.js",
      "orchestration_timeline.js",
      "signals_probe.js",
      "decision_register_card.js",
      "decision_strip.js",
      "manufacturing_dashboard_panel.js",
      "tuesday_rail_face.js",
    ],
    status: "active",
  },
  [TOPICS.REQUEST_OPEN_PANEL]: {
    payload:
      "{ id, entry_id? } — cross-module intent to open a drawer/panel by id. Optional entry_id focuses that Decision Space row (same ledger, See door).",
    publishers: [
      "decision_strip.js",
      "scene_box.js",
      "orchestration_timeline.js",
      "notification_center.js",
      "identity_header.js",
      "procurement_panel.js",
      "withdraw_panel.js",
      "components_panel.js (image bank → docs)",
      "owner_step_open_ux.js (Open receipt → STEP Library)",
      "component_mapping_card.js (Promote → Loop Monitor)",
      "oe_copilot_drive.js",
    ],
    subscribers: [
      "main.js",
      "spine_runtime_next.js",
      "contextual_location.js",
      "spine_stage_readiness.js",
      "decision_space_focus.js",
    ],
    status: "active",
  },
  [TOPICS.REQUEST_SET_STAGE]: {
    payload: "{ stage } — switch the spine stage (bring_in|understand|decide|issue).",
    publishers: ["upload_completion_cta.js", "oe_copilot_drive.js"],
    subscribers: ["main.js"],
    status: "active",
    note: "All-Ingest / Process watch CTAs live on the spine, not as drawer panels",
  },
  [TOPICS.VERSIONS_START_WAITING_POLL]: {
    payload:
      "{ source?, keyPrefix?, runId?, expectRunId? } — start Versions Process poll after banner Process or a SharePoint Pull whose after_pull.trigger is files_arrived.",
    publishers: ["upload_status_persist.js", "bid_upload_support.js", "sharepoint_pull_process_wait.js"],
    subscribers: ["versions_panel.js"],
    status: "active",
  },
  [TOPICS.BID_EVENT]: {
    payload: "{ prefix, journeys, states } — a watched bid moved: its ledger, its counts, a write, or its climb note (EVENT_FACTORY F2/F3); readers re-read quietly.",
    publishers: ["bid_events_stream.js"],
    subscribers: ["versions_bid_events.js", "my_work_face.js", "scene_box.js", "decision_register_card.js", "decision_strip.js", "climb_strip.js", "loop_monitor.js", "journey_record_read.js", "truth_chip_stream.js"],
    status: "active",
  },
  [TOPICS.NAVIGATION_PANEL_CHANGED]: {
    payload:
      "{ panelId, label, payload, stage, bidPrefix } — current drawer context for the header location trail.",
    publishers: ["drawer.js"],
    subscribers: ["contextual_location.js", "panel_open_signal.js"],
    status: "active",
  },
  [TOPICS.REQUEST_COMMIT_GENERATED_STEP]: {
    payload:
      "{ keyPrefix, componentIds?, materialIdsByComponent? } — persist AE-F1 STEP drafts for the bid.",
    publishers: ["notification_center.js"],
    subscribers: ["workspace/parts_bank_step_pathway.js"],
    status: "active",
    note: "Parts-bank create_new pathway → POST /generated-step/commit",
  },

  [TOPICS.COACH_START]: {
    payload: "{ source, journey? } — request to start a coach journey.",
    publishers: ["help_panel.js"],
    subscribers: ["main.js"],
    status: "active",
  },
  [TOPICS.COACH_STEP_COMPLETED]: {
    payload: "{ stepId } — a coach step finished.",
    publishers: ["main.js"],
    subscribers: ["help_panel.js", "signals_probe.js"],
    status: "active",
  },
  [TOPICS.COACH_JOURNEY_COMPLETED]: {
    payload: "{ journey } — a coach journey finished end to end.",
    publishers: ["main.js"],
    subscribers: ["signals_probe.js"],
    status: "active",
  },

  [TOPICS.WORKSPACE_SESSION_OPEN]: {
    payload: "{ sessionId } — a workspace integration session opened.",
    publishers: ["main.js"],
    subscribers: ["signals_probe.js"],
    status: "active",
  },
  [TOPICS.WORKSPACE_CONNECTED]: {
    payload: "{ provider } — a workspace (SharePoint/mock) connected.",
    publishers: ["main.js", "workspace/workspace_picker.js"],
    subscribers: ["signals_probe.js", "main.js (image index invalidate)", "components_panel.js (image bank refresh)"],
    status: "active",
  },
  [TOPICS.WORKSPACE_FILES_PULLED]: {
    payload: "{ count } — files were pulled from the workspace into the bid.",
    publishers: ["bid_upload.js", "bid_upload_support.js"],
    subscribers: [
      "document_control_panel.js",
      "signals_probe.js",
      "components_panel.js (image bank refresh)",
      "versions_process_wait_api.js",
      "tuesday_rail_face.js",
    ],
    status: "active",
  },
  [TOPICS.WORKSPACE_FILES_PUSHED]: {
    payload: "{ count } — files were pushed back to the workspace.",
    publishers: ["main.js"],
    subscribers: ["signals_probe.js", "tuesday_rail_face.js"],
    status: "active",
  },
  [TOPICS.WORKSPACE_FILES_DOWNLOADED]: {
    payload: "{ count } — deliverables were downloaded from the bid.",
    publishers: ["bid_upload.js"],
    subscribers: ["signals_probe.js"],
    status: "active",
  },
  [TOPICS.WORKSPACE_REVISION_FLAGGED]: {
    payload: "{ rev } — a revision conflict was flagged during a pull.",
    publishers: ["main.js"],
    subscribers: ["signals_probe.js"],
    status: "active",
  },
  [TOPICS.WORKSPACE_REUSE_SURFACED]: {
    payload: "{ stepReuseReady } — pulled items matched the parts bank.",
    publishers: ["main.js"],
    subscribers: ["signals_probe.js"],
    status: "active",
  },

  [TOPICS.DFMA_STATE_UPDATED]: {
    payload: "{ state, changeSummary } — DFMA coordination posture changed.",
    publishers: ["dfma_coordination_kernel.js"],
    subscribers: [
      "state/stores.js",
      "dfma_badges.js",
      "orchestration_timeline.js",
      "workflow_efficiency.js",
      "help_panel.js",
      "signals_probe.js",
      "notification_center.js (system-health dot)",
      "manufacturing_dashboard_panel.js",
    ],
    status: "active",
  },
  [TOPICS.DFMA_LANE_WARNING]: {
    payload: "{ lane, message } — a DFMA lane raised a warning.",
    publishers: ["dfma_coordination_kernel.js"],
    subscribers: ["ui/toast_bridge.js", "orchestration_timeline.js"],
    status: "active",
  },
  [TOPICS.DFMA_LANE_ERROR]: {
    payload: "{ lane, message } — a DFMA lane raised an error.",
    publishers: ["dfma_coordination_kernel.js"],
    subscribers: ["ui/toast_bridge.js", "orchestration_timeline.js"],
    status: "active",
  },

  [TOPICS.AUTONOMY_PROPOSED]: {
    payload: "{ actionId } — the engine surfaced a next-best action.",
    publishers: ["spine_shell.js"],
    subscribers: ["signals_probe.js"],
    status: "active",
  },
  [TOPICS.AUTONOMY_ACCEPTED]: {
    payload: "{ actionId } — the operator acted on a proposed action.",
    publishers: ["spine_shell.js"],
    subscribers: ["signals_probe.js", "manufacturing_dashboard_panel.js"],
    status: "active",
  },
  [TOPICS.AUTONOMY_STEERED]: {
    payload:
      "{ id, panelId, command, stage, signal, actionClass:'navigate' } — runtime auto-opened the next surface; never an Accept/Confirm mutation.",
    publishers: ["runtime_driver.js (via spine_shell)", "oe_copilot_drive.js"],
    subscribers: ["signals_probe.js"],
    status: "active",
  },
  [TOPICS.RUNTIME_DRIVER_SET]: {
    payload: "{ enabled } — pause/resume navigate auto-steer for this browser.",
    publishers: ["spine_shell.js", "runtime_driver.js"],
    subscribers: ["runtime_driver.js"],
    status: "active",
  },

  [TOPICS.RUNTIME_OBJECTIVE_CHANGED]: {
    payload:
      "{ objective } (CER-P2) — the gateway pushed a runtime_objective_changed SSE frame; the SSE dispatcher fans it onto the bus (via setSseBusPublish) so the live objective atom, header widget, and chat envelope resync without a reload.",
    publishers: ["sse_dispatcher.js (default handler, fanned from main.js SSE consumer)"],
    subscribers: ["state/stores.js", "manufacturing_dashboard_panel.js"],
    status: "active",
  },

  [TOPICS.REUSE_EXPLORED]: {
    payload: "{ type } — operator inspected the reuse landscape.",
    publishers: ["panels/reuseGalaxy.js"],
    subscribers: ["signals_probe.js"],
    status: "active",
  },

  [TOPICS.SCENE_CHANGED]: {
    payload: "{ sceneId, filename } — the active 3D scene switched.",
    publishers: ["main.js (loadScene)"],
    subscribers: ["scene_box.js", "viewer_climb_propose.js"],
    status: "active",
    note: "Activated in S12 c3: loadScene publishes on every scene switch so the Scene box refreshes immediately instead of on its 60 s poll.",
  },
  [TOPICS.VIEWER_GEOMETRY_CHANGED]: {
    payload:
      "{ state: 'ready'|'failed'|'empty'|'unknown' } — canvas geometry posture flipped (XKT/glTF). Versions relabels Active Open → Loaded.",
    publishers: ["viewer_geometry_state.js"],
    subscribers: ["versions_panel.js", "viewer_climb_propose.js"],
    status: "active",
  },
  [TOPICS.STEP_PREVIEW_MISSING]: {
    payload:
      "{ status:'missing', globalId } — a canvas pick (or ONM preview) has no published glTF/STEP. Notification Center shows an honest miss + Versions pathway.",
    publishers: ["step_preview_render.js"],
    subscribers: ["notification_center.js"],
    status: "active",
    note: "Non-blocking; a notify failure never breaks the pick. Distinct from a pick failure.",
  },
  [TOPICS.WORK_ARRIVED]: {
    payload:
      "{ level, message, meta: { dfmaAction } } plus the My work item (prefix, what, count) — a ready Notification Center notice.",
    publishers: ["my_work_face.js"],
    subscribers: ["notification_center.js"],
    status: "active",
    note: "Push 2 (2026-10-21): the next person is told when a step finishes, without opening the bid.",
  },
  [TOPICS.SCENE_SCALE_SAMPLE]: {
    payload:
      "{ sceneId, load_ms, fps_median, heap_mb, heap_drift_mb_per_cycle, at } — one AE-X3 §4 scale measurement per completed scene load.",
    publishers: ["scene_scale_telemetry.js (via main.js loadScene)"],
    subscribers: ["wave evidence capture (window.__sceneScaleReport consumers)"],
    status: "active",
    note: "AE-X3/G1 close-out: the §4 acceptance signals self-measure on every load so release preflights always have fresh scale numbers.",
  },

  [TOPICS.VIEW_PROJECTION_CHANGED]: {
    payload:
      "{ projection: 'perspective'|'ortho', roleId? } — the operator flipped the camera projection via the runtime toolbar toggle. Feeds the axonometric-cadence probe so ortho usage and ortho-at-commit discipline become measurable per role.",
    publishers: ["main.js (projection toggle)"],
    subscribers: ["axonometric_cadence_probe.js"],
    status: "active",
  },
  [TOPICS.STALE_MAP_READ]: {
    payload: "{ parts } — the picker's delta banner read a stale map (RECONCILIATION_LOOP.md §4a); the scene re-tints, look-only.",
    publishers: ["stale_map_state.js"],
    subscribers: ["viewer_climb_propose.js (→ viewer_stale_zone.js)"],
    status: "active",
  },
  [TOPICS.PANES_SCOPE_CHANGED]: {
    payload: "{ modality, source } — Left pane Deterministic Control scope filter changed (THREE_PANE_LAYOUT.md §17 Sprint 6).",
    publishers: ["panes_left_control.js"],
    subscribers: ["panes_right_transforms.js", "panes_middle_result.js"],
    status: "active",
  },
  [TOPICS.PANES_TRANSFORM_PREVIEW]: {
    payload: "{ id, kind, modality, source, targetIds, label } — Right pane AI Transformation Queue card previewed in the Middle pane (THREE_PANE_LAYOUT.md §17 Sprints 7–9).",
    publishers: ["panes_right_transforms.js", "panes_copilot_transforms.js"],
    subscribers: ["panes_middle_result.js"],
    status: "active",
  },
  [TOPICS.PANES_ENTITY_PICKED]: {
    payload: "{ entityId } — a 3D pick or citation asks the middle pane to reconcile that object.",
    publishers: ["chat_actions.js"],
    subscribers: ["panes_middle_result.js"],
    status: "active",
  },
});

/** Set of every registered topic string — used by the enforcement test. */
export const ALL_TOPICS = Object.freeze(new Set(Object.values(TOPICS)));

/** True when `topic` is a registered bus topic. */
export function isKnownTopic(topic) {
  return ALL_TOPICS.has(String(topic || ""));
}
