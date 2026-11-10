/**
 * NS-23 slice 1 (03 §2.9): Full surface census across all 13 surface kinds.
 * Imported ONLY by specs so the entry bundle never grows.
 * Deletes no panels (P40-D11 is the owner's).
 */

export const SURFACE_KINDS = Object.freeze([
  "panel",
  "shell_region",
  "stage_pane",
  "banner",
  "rail",
  "waiting",
  "bulk_decide",
  "hud",
  "chip",
  "welcome",
  "coach",
  "toast",
  "modal",
]);

const row = (id, kind, region, stage, file) =>
  Object.freeze({ id, kind, region, stage, file });

export const SURFACE_CENSUS = Object.freeze([
  // --- 26 drawer panels (03 §2.9 table) ---
  row("versions", "panel", "work", "feed", "src/versions_panel.js"),
  row("files", "panel", "work", "feed", "src/files_panel.js"),
  row("bid_upload", "panel", "work", "feed", "src/bid_upload.js"),
  row("vendor_catalog", "panel", "work", "feed", "src/vendor_catalog_panel.js"),
  row("vendor_self_register", "panel", "work", "feed", "src/vendor_self_register_panel.js"),
  row("factories", "panel", "work", "feed", "src/factory_onboarding_panel.js"),
  row("live_board", "panel", "work", "arrival", "src/live_board_panel.js"),
  row("components", "panel", "work", "formations", "src/components_panel.js"),
  row("loop_monitor", "panel", "work", "formations", "src/loop_monitor.js"),
  row("onm", "panel", "work", "formations", "src/onm_panel.js"),
  row("rcd", "panel", "work", "detail", "src/rcd_panel.js"),
  row("data", "panel", "work", "detail", "src/drawer_panel_advanced.js"),
  row("reuse_galaxy", "panel", "work", "formations", "src/panels/reuse_galaxy_panel_mount.js"),
  row("docs", "panel", "work", "detail", "src/document_control_panel.js"),
  row("archive", "panel", "work", "detail", "src/archive_panel.js"),
  row("vendor_links", "panel", "work", "decide", "src/vendor_autolink_panel.js"),
  row("decision_space", "panel", "work", "decide", "src/decision_space_panel.js"),
  row("ea", "panel", "work", "decide", "src/ea_panel.js"),
  row("cpc_dashboard", "panel", "work", "decide", "src/cpc_dashboard.js"),
  row("manufacturing", "panel", "work", "ship", "src/manufacturing_dashboard_panel.js"),
  row("outputs", "panel", "work", "ship", "src/outputs_panel.js"),
  row("procurement", "panel", "work", "ship", "src/procurement_panel.js"),
  row("step_decisions", "panel", "work", "ship", "src/step_decisions_panel.js"),
  row("withdraw", "panel", "work", "ship", "src/withdraw_panel.js"),
  row("help", "panel", "work", "apart", "src/help_panel.js"),
  row("chat", "panel", "copilot", "apart", "src/llm_panel.js"),

  // --- 10 shell regions (03 §2.6, §2.9) ---
  row("param", "shell_region", "rail", "feed", "src/parameter_box.js"),
  row("ingest", "shell_region", "copilot", "feed", "src/all_ingest_panel.js"),
  row("llm", "shell_region", "copilot", "apart", "src/llm_box.js"),
  row("strip", "shell_region", "band", "decide", "src/decision_strip.js"),
  row("header", "shell_region", "header", "arrival", "src/identity_header.js"),
  row("notif", "shell_region", "copilot", "apart", "src/notification_center.js"),
  row("scene", "shell_region", "canvas", "formations", "src/scene_box.js"),
  row("drawer", "shell_region", "work", "arrival", "src/drawer.js"),
  row("timeline", "shell_region", "band", "decide", "src/orchestration_timeline.js"),
  row("telemetry", "shell_region", "header", "apart", "src/viewer_shell.js"),

  // --- 4 spine stage panes (03 §2.9) ---
  row("stage_pane_bring_in", "stage_pane", "work", "feed", "src/spine_shell.js"),
  row("stage_pane_understand", "stage_pane", "work", "formations", "src/spine_shell.js"),
  row("stage_pane_decide", "stage_pane", "work", "decide", "src/spine_shell.js"),
  row("stage_pane_issue", "stage_pane", "work", "ship", "src/spine_shell.js"),

  // --- 5 banners (03 §2.9) ---
  row("disclaimer_banner", "banner", "band", "arrival", "public/shell.css"),
  row("after_open_banner", "banner", "band", "feed", "src/upload_completion_cta.js"),
  row("upload_status_banner", "banner", "band", "feed", "src/upload_status_persist.js"),
  row("dpa_banner", "banner", "band", "arrival", "src/auth_dpa.js"),
  row("decision_progress_banner", "banner", "band", "decide", "src/decision_progress_banner.js"),

  // --- 3 rails (03 §2.9) ---
  row("tuesday_rail", "rail", "band", "arrival", "src/tuesday_rail_face.js"),
  row("stage_rail", "rail", "rail", "arrival", "src/spine_shell.js"),
  row("use_case_rail", "rail", "work", "ship", "src/use_case_lived.js"),

  // --- 5 waiting surfaces (03 §1.5, §2.9) ---
  row("awaits_me", "waiting", "copilot", "decide", "src/awaits_me_face.js"),
  row("runtime_waiting_on", "waiting", "copilot", "decide", "src/runtime_waiting_on.js"),
  row("decision_register", "waiting", "work", "decide", "src/decision_register_card.js"),
  row("spine_stage_readiness", "waiting", "work", "decide", "src/spine_stage_readiness.js"),
  row("my_work", "waiting", "copilot", "arrival", "src/my_work_face.js"),

  // --- 3 bulk decide controls (03 §2.3, §2.9) ---
  row("validate_all_open", "bulk_decide", "work", "decide", "src/decision_space_panel.js"),
  row("reject_all_open", "bulk_decide", "work", "decide", "src/decision_space_panel.js"),
  row("accept_all_vendor_links", "bulk_decide", "work", "decide", "src/vendor_autolink_panel.js"),

  // --- 7 scene HUDs (03 §2.9) ---
  row("loop_hud", "hud", "canvas", "formations", "src/loop_hud.js"),
  row("scene_diagnostics_hud", "hud", "canvas", "formations", "src/scene_diagnostics.js"),
  row("viewer_state_hud", "hud", "canvas", "formations", "src/viewer_state_hud.js"),
  row("climb_dry_hud", "hud", "canvas", "feed", "src/viewer_climb_dry.js"),
  row("climb_mesh_read_hud", "hud", "canvas", "formations", "src/viewer_climb_mesh_read.js"),
  row("climb_pick_hud", "hud", "canvas", "formations", "src/viewer_climb_pick.js"),
  row("climb_volume_hud", "hud", "canvas", "formations", "src/viewer_climb_volume.js"),

  // --- 5 canvas chips (03 §2.9) ---
  row("phone_chips_band", "chip", "canvas", "arrival", "src/phone_layout.js"),
  row("drawer_back_chip", "chip", "work", "arrival", "src/drawer_back_chip.js"),
  row("owner_step_chip", "chip", "canvas", "formations", "src/owner_step_open_ux.js"),
  row("climb_propose_chip", "chip", "canvas", "decide", "src/viewer_climb_propose.js"),
  row("climb_as_of_chip", "chip", "canvas", "formations", "src/viewer_climb_as_of.js"),

  // --- 1 welcome card (03 §2.9) ---
  row("welcome_card", "welcome", "canvas", "arrival", "src/welcome_card.js"),

  // --- 2 coach and teaching overlays (03 §2.9) ---
  row("coach_overlay", "coach", "overlay", "arrival", "src/coach/coach_overlay.js"),
  row("teaching_overlay", "coach", "overlay", "arrival", "src/teaching_overlay_lane.js"),

  // --- 2 toast systems (03 §2.9) ---
  row("notification_center_toast", "toast", "toast", "apart", "src/notification_center.js"),
  row("shoelace_alert_toast", "toast", "toast", "apart", "src/ui/sl.js"),

  // --- 5 modals (03 §2.9) ---
  row("workspace_picker_modal", "modal", "modal", "feed", "src/workspace/workspace_picker.js"),
  row("conflict_dialog_modal", "modal", "modal", "feed", "src/workspace/conflict_dialog.js"),
  row("withdraw_confirm_modal", "modal", "modal", "ship", "src/withdraw_modal_host.js"),
  row("image_bank_lightbox_modal", "modal", "modal", "formations", "src/image_bank_panel.js"),
  row("boot_error_modal", "modal", "modal", "arrival", "src/boot_error.js"),
]);

/**
 * Count census rows by kind.
 * @param {ReadonlyArray<{ kind: string }>} [rows]
 * @returns {Record<string, number>}
 */
export function countByKind(rows = SURFACE_CENSUS) {
  const counts = Object.fromEntries(SURFACE_KINDS.map((k) => [k, 0]));
  for (const item of rows) {
    if (item && Object.prototype.hasOwnProperty.call(counts, item.kind)) {
      counts[item.kind] += 1;
    } else if (item && item.kind) {
      counts[item.kind] = (counts[item.kind] || 0) + 1;
    }
  }
  return counts;
}

/** Re-count pinned on 2026-11-07. Later all-kinds rows may only fall. */
const COUNTED_2026_11_07 = Object.freeze({
  panel: 26,
  shell_region: 10,
  stage_pane: 4,
  banner: 5,
  rail: 3,
  waiting: 5,
  bulk_decide: 3,
  hud: 7,
  chip: 5,
  welcome: 1,
  coach: 2,
  toast: 2,
  modal: 5,
});

/**
 * Historical drawer-panel ceiling edits from `git log -L159,159:src/__tests__/unit/ui_surface_budget.spec.js`
 * (14 upward edits from 12 to 26), then real-count entries across all 13 kinds.
 * From the first real-count entry onward, ceilings may only fall.
 */
export const CEILING_HISTORY = Object.freeze([
  Object.freeze({ sha: "6ec4a197d", date: "2026-05-29", mode: "panels_only", panels: 12 }),
  Object.freeze({ sha: "5d9609a50", date: "2026-05-30", mode: "panels_only", panels: 13 }),
  Object.freeze({ sha: "e2ed61125", date: "2026-06-05", mode: "panels_only", panels: 14 }),
  Object.freeze({ sha: "30959a26b", date: "2026-06-05", mode: "panels_only", panels: 15 }),
  Object.freeze({ sha: "eb09450b5", date: "2026-06-05", mode: "panels_only", panels: 16 }),
  Object.freeze({ sha: "8eabde1c1", date: "2026-06-05", mode: "panels_only", panels: 17 }),
  Object.freeze({ sha: "e1f016084", date: "2026-06-16", mode: "panels_only", panels: 18 }),
  Object.freeze({ sha: "6311fd697", date: "2026-06-28", mode: "panels_only", panels: 19 }),
  Object.freeze({ sha: "a587dbc26", date: "2026-07-02", mode: "panels_only", panels: 20 }),
  Object.freeze({ sha: "a211b649e", date: "2026-07-02", mode: "panels_only", panels: 22 }),
  Object.freeze({ sha: "874b1620e", date: "2026-07-10", mode: "panels_only", panels: 23 }),
  Object.freeze({ sha: "81c96b497", date: "2026-07-11", mode: "panels_only", panels: 24 }),
  Object.freeze({ sha: "7d43190a0", date: "2026-07-16", mode: "panels_only", panels: 25 }),
  Object.freeze({ sha: "5e51b1703", date: "2026-07-19", mode: "panels_only", panels: 26 }),
  Object.freeze({
    sha: "ns-23-slice-1",
    date: "2026-11-06",
    mode: "all_kinds",
    panels: 26,
    total: 78,
    byKind: COUNTED_2026_11_07,
  }),
]);
