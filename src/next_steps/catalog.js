/**
 * Next steps — friendly catalog of “stuck?” moments and where to click.
 *
 * Each entry:
 *   · message   — plain words for the employee
 *   · button    — what the click does (not “Next”)
 *   · panelId   — Luxon panel that opens
 *   · fixIn     — source file that owns this (for agents / PRs)
 *
 * Add a new stuck moment here first, then call showNextStep({ id }) in the panel.
 */

/** @typedef {{
 *   id: string,
 *   message: string,
 *   button: string,
 *   panelId: string,
 *   fixIn: string,
 *   otherPanelId?: string,
 *   otherButton?: string,
 * }} NextStep */

import { processNextPointer } from "../process_next_pointer.js";

/** @type {Record<string, NextStep>} */
export const NEXT_STEPS = Object.freeze({
  waited_too_long: Object.freeze({
    id: "waited_too_long",
    ...processNextPointer("versions", "unknown"),
    fixIn: "src/versions_panel.js",
  }),
  process_failed: Object.freeze({ id: "process_failed", ...processNextPointer("versions", "failed"), fixIn: "src/process_wait_ceiling.js" }),
  process_running: Object.freeze({ id: "process_running", ...processNextPointer("versions", "running"), fixIn: "src/process_wait_ceiling.js" }),
  process_absent: Object.freeze({ id: "process_absent", ...processNextPointer("versions", "absent"), fixIn: "src/process_wait_ceiling.js" }),
  open_this_snapshot: Object.freeze({
    id: "open_this_snapshot",
    message:
      "A live snapshot is ready — Open it in Versions. STEP library and Understand stay empty until Open.",
    button: "Open this snapshot →",
    panelId: "versions",
    fixIn: "src/ops_after_open.js",
  }),
  not_connected: Object.freeze({
    id: "not_connected",
    message:
      "Not connected yet — open Chat → Settings and set Service URL + access token.",
    button: "Connect in Chat settings →",
    panelId: "chat",
    fixIn: "src/versions_panel.js",
  }),
  could_not_load: Object.freeze({
    id: "could_not_load",
    message: "Could not load this list. Try again, or report this.",
    button: "Try again →",
    panelId: "versions",
    otherPanelId: "help",
    otherButton: "Open Help →",
    fixIn: "src/gateway_connect_reason.js",
  }),
  no_fab_order_yet: Object.freeze({
    id: "no_fab_order_yet",
    message:
      "No fabrication order on this snapshot yet. Request reprocess or Open the bid again to fill it in.",
    button: "Request reprocess or Open this bid in Versions →",
    panelId: "versions",
    fixIn: "src/production_schedule_view.js",
  }),
  need_pattern_green: Object.freeze({
    id: "need_pattern_green",
    message:
      "Pattern isn't green yet — Form · Formless · Fix wait. Request reprocess in Versions, then Open the finished version. Only a held ticket needs Approve / Hold / Deny on Platform Command. Then STEP parts with STEP files → design-intent typical layouts → Loop Monitor. Not an access-key problem.",
    button: "Make Pattern green in Loop Monitor →",
    panelId: "loop_monitor",
    otherPanelId: "versions",
    otherButton: "Or Request reprocess in Versions →",
    fixIn: "src/production_command_streams.js",
  }),
  no_scope_yet: Object.freeze({
    id: "no_scope_yet",
    message:
      "No scope matrix on this bid yet — OSM counts stay blank (we never invent them).",
    button: "Request reprocess in Versions to build scope →",
    panelId: "versions",
    fixIn: "src/production_command_streams.js",
  }),
  no_library_yet: Object.freeze({
    id: "no_library_yet",
    message:
      "No module library yet — after Pattern is green, promote Formless.",
    button: "Promote Formless in Loop Monitor →",
    panelId: "loop_monitor",
    otherPanelId: "versions",
    otherButton: "Or Request reprocess in Versions →",
    fixIn: "src/production_command_streams.js",
  }),
  no_assemblies_yet: Object.freeze({
    id: "no_assemblies_yet",
    message:
      "No Form · Formless · Fix rows on this project yet. Bring in the interior and MEP files, then Process and Open the review in Versions.",
    button: "Request reprocess in Versions →",
    panelId: "versions",
    otherPanelId: "components",
    otherButton: "Open STEP library →",
    fixIn: "src/assembly_masterlist.js",
  }),
  unclassified_families: Object.freeze({
    id: "unclassified_families",
    message:
      "Some library families are not Form / Formless yet — Promote Formless kits or Process so authored modality lands. Geometry heuristic is fallback only.",
    button: "Promote Formless in Loop Monitor →",
    panelId: "loop_monitor",
    otherPanelId: "components",
    otherButton: "Open STEP library →",
    fixIn: "src/production_command_streams.js",
  }),
  fixing_absent: Object.freeze({
    id: "fixing_absent",
    message:
      "Fix lane is not available — project site instances are missing. Empty is honest until you author placement on the project.",
    button: "Open RCD →",
    panelId: "rcd",
    otherPanelId: "versions",
    otherButton: "Or Request reprocess in Versions →",
    fixIn: "src/production_command_streams.js",
  }),
  empty_formless_after_promote: Object.freeze({
    id: "empty_formless_after_promote",
    message:
      "Promote finished but Formless kits are still empty — catalogue may lack reusable types, or Process has not minted the assembly catalogue.",
    button: "Open Versions →",
    panelId: "versions",
    otherPanelId: "reuse_galaxy",
    otherButton: "Open Reuse galaxy →",
    fixIn: "src/component_mapping_card.js",
  }),
  osm_unbound: Object.freeze({
    id: "osm_unbound",
    message:
      "OSM lines are unbound — interface each owner-supplied item into Form · Formless · Fix (not a fourth modality).",
    button: "Open Data / Scope →",
    panelId: "data",
    otherPanelId: "components",
    otherButton: "Open STEP library →",
    fixIn: "src/production_command_streams.js",
  }),

  // --- Phase R10 fab release path (Outputs → Deliverables → Withdraw) ---
  download_failed: Object.freeze({
    id: "download_failed",
    message: "Download failed — reconnect or reopen the bid, then try again.",
    button: "Connect in Chat settings →",
    panelId: "chat",
    otherPanelId: "versions",
    otherButton: "Or open Versions →",
    fixIn: "src/download_status.js",
  }),
  no_active_bid_for_download: Object.freeze({
    id: "no_active_bid_for_download",
    message: "No active bid — open a published bid first, then Download.",
    button: "Open Versions →",
    panelId: "versions",
    fixIn: "src/outputs_panel.js",
  }),
  release_gate_not_green: Object.freeze({
    id: "release_gate_not_green",
    message:
      "Release gate isn't green — add an override note above, or clear open Form, Formless, and Fix work on Platform Command.",
    button: "Clear open Form, Formless, and Fix work on Platform Command →",
    panelId: "manufacturing",
    fixIn: "src/withdraw_panel.js",
  }),
  ready_for_approve: Object.freeze({
    id: "ready_for_approve",
    message:
      "Ready for Approve — Process finished and clearance is owed. Open Withdraw and Approve in-panel (silence ≠ consent; never silent Go).",
    button: "Open Withdraw to Approve →",
    panelId: "withdraw",
    otherPanelId: "manufacturing",
    otherButton: "Or open Platform Command →",
    fixIn: "src/withdraw_panel.js",
  }),
  withdraw_sign_failed: Object.freeze({
    id: "withdraw_sign_failed",
    message:
      "Could not create signed URLs — check connection, then retry Withdraw.",
    button: "Connect in Chat settings →",
    panelId: "chat",
    otherPanelId: "versions",
    otherButton: "Or open Versions →",
    fixIn: "src/withdraw_panel.js",
  }),
  no_signed_urls_returned: Object.freeze({
    id: "no_signed_urls_returned",
    message:
      "No signed URLs returned — package may have no file keys. Inspect Outputs, or Request reprocess.",
    button: "Open Outputs →",
    panelId: "outputs",
    otherPanelId: "versions",
    otherButton: "Request reprocess in Versions →",
    fixIn: "src/withdraw_panel.js",
  }),
  empty_fabrication_package: Object.freeze({
    id: "empty_fabrication_package",
    message:
      "Draft created with 0 file keys — Request reprocess so STEP lands, inspect Outputs, then create again before Approve.",
    button: "Open Outputs →",
    panelId: "outputs",
    otherPanelId: "versions",
    otherButton: "Request reprocess in Versions →",
    fixIn: "src/withdraw_panel.js",
  }),
  no_prefix_deliverable: Object.freeze({
    id: "no_prefix_deliverable",
    message: "No active bid — open a published bid first, then create a deliverable.",
    button: "Open Versions →",
    panelId: "versions",
    fixIn: "src/withdraw_panel.js",
  }),
  awaiting_approver_role: Object.freeze({
    id: "awaiting_approver_role",
    message:
      "Package ready — waiting on an approver (Design Director / approver role) to click Approve here. You can still prepare drafts; nothing is stuck on you.",
    button: "Open Help — who approves →",
    panelId: "help",
    otherPanelId: "withdraw",
    otherButton: "Open Withdraw →",
    fixIn: "src/withdraw_panel.js",
  }),

  // --- Day-one Bring in / Files / Docs / Archive / ONM / RCD ---
  no_ingest_rows: Object.freeze({
    id: "no_ingest_rows",
    message:
      "No ingest rows yet — From SharePoint or Live Bid Package, then Request reprocess in Versions.",
    button: "Open Live Bid Package →",
    panelId: "bid_upload",
    otherPanelId: "versions",
    otherButton: "Or open Versions →",
    fixIn: "src/all_ingest_panel.js",
  }),
  republish_needs_bid: Object.freeze({
    id: "republish_needs_bid",
    message:
      "Re-publish needs one specific bid — open its snapshot from Versions first.",
    button: "Open Versions →",
    panelId: "versions",
    fixIn: "src/all_ingest_panel.js",
  }),
  open_bid_first: Object.freeze({
    id: "open_bid_first",
    message: "Open a published bid first — this action is recorded against that snapshot.",
    button: "Open Versions →",
    panelId: "versions",
    fixIn: "src/rcd_panel.js",
  }),
  operator_role_required: Object.freeze({
    id: "operator_role_required",
    message:
      "Operator role required — sign in with an MDCC account that has operator access on this project.",
    button: "Open Help →",
    panelId: "help",
    otherPanelId: "chat",
    otherButton: "Or check Chat settings →",
    fixIn: "src/onm_panel.js",
  }),
  archive_api_unavailable: Object.freeze({
    id: "archive_api_unavailable",
    message:
      "Archive history API unavailable on this gateway — check connection, or ask ops.",
    button: "Connect in Chat settings →",
    panelId: "chat",
    otherPanelId: "help",
    otherButton: "Open Help →",
    fixIn: "src/archive_panel.js",
  }),
});

/**
 * @param {string} id
 * @returns {NextStep|null}
 */
export function getNextStep(id) {
  const key = String(id || "").trim();
  return NEXT_STEPS[key] || null;
}

/** @returns {NextStep[]} */
export function listNextSteps() {
  return Object.values(NEXT_STEPS);
}
