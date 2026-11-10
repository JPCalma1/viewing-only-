/**
 * Viewer-side retryable writes after idempotency Ship D.
 *
 * Server COVERED + no client key is legal pass-through (IDEMPOTENCY_TODAY).
 * A `Date.now()` inside `Idempotency-Key` is a lie — every retry misses the
 * store. Frozen god-files stay named; do not grow them to add a header.
 */

/** Retryable viewer writes that must send a stable key (retry reuses). */
export const STABLE_KEY_WRITES = [
  { file: "bid_upload_api.js", route: "POST /v1/uploads/complete" },
  { file: "all_ingest_panel.js", route: "POST /v1/uploads/complete republish via notifyComplete" },
  { file: "archive_panel.js", route: "POST /v1/reference/uploads/complete" },
  { file: "vendor_autolink_panel.js", route: "POST /v1/vendors/{id}/products/{sku}/link" },
  { file: "vendor_autolink_panel.js", route: "POST /v1/vendor-part-options/auto-link/run apply=exact" },
  { file: "reference_scene_confirm.js", route: "POST /v1/fabrication/alignments/confirm" },
  { file: "osm_bind_ui.js", route: "POST /v1/osm-fff/binds" },
  { file: "parameter_box.js", route: "POST /v1/projects/{p}/bids/{b}/parameters/step" },
  { file: "workspace/parts_bank_step_pathway.js", route: "POST /v1/bids/{prefix}/generated-step/commit" },
  { file: "decision_space_transition.js", route: "POST /v1/decision-space/entries/{id}/transition" },
  { file: "prototyping_section_selection.js", route: "PATCH /v1/decision-space/entries/{id}" },
  { file: "merit_requirement_basis.js", route: "PATCH /v1/decision-space/entries/{id} basis stated" },
  { file: "procurement_confirm_client.js", route: "POST /v1/procurement/orders/{id}/confirm" },
  { file: "sharepoint_bind_client.js", route: "PUT /v1/bids/{prefix}/sharepoint/binding" },
  { file: "workspace/direct_transfer.js", route: "POST /v1/workspace/sharepoint/pull-to-bid" },
  { file: "sharepoint_pull_replace_face.js", route: "POST /v1/workspace/sharepoint/pull-to-bid replace" },
  { file: "fernane_sharepoint_ui.js", route: "POST /v1/bids/{prefix}/sharepoint/pull label=Catalog" },
];

/** Prefix-scoped drawers that must pulse while visible (stale-open gap). */
export const PREFIX_PULSE_SURFACES = [
  { file: "files_panel.js", also: ["ingest:row_added"] },
  { file: "step_decisions_panel.js", also: ["decision:row_added", "ingest:row_added"] },
  { file: "rcd_panel.js", also: ["decision:row_added", "ingest:row_added"] },
  { file: "live_board_panel.js", also: ["ingest:row_added"] },
  { file: "onm_panel.js", also: ["ingest:row_added", "decision:row_added"] },
  { file: "components_panel.js", also: ["ingest:row_added", "decision:row_added"] },
  { file: "procurement_panel.js", also: ["decision:row_added", "ingest:row_added"] },
  { file: "vendor_autolink_panel.js", also: ["ingest:row_added"] },
  { file: "vendor_catalog_panel.js", also: ["ingest:row_added"] },
  { file: "loop_monitor.js", also: ["ingest:row_added"] },
  { file: "decision_space_panel.js", also: ["decision:row_added", "ingest:row_added"] },
  { file: "manufacturing_dashboard_panel.js", also: ["ingest:row_added"] },
];

/** Client keys not added — file budget / product. Not a fourth cache. */
export const NAMED_NOT_BUILT_VIEWER_KEYS = [
  { file: "llm_panel.js", reason: "frozen god-file (968); extract before viewer-notes / feedback keys" },
  { file: "ea_panel.js", reason: "frozen god-file; proposals/apply" },
  { file: "main.js", reason: "frozen god-file; orchestrator execute" },
  { file: "versions_panel.js", reason: "bid picker — pulse can loop on bid:context_changed" },
];

/** Product decisions — name them; do not build. */
export const NAMED_NOT_BUILT_PRODUCT = [
  "DS accept ↛ STEP queue",
  "STEP sign-off ↛ RFQ",
  "RFQ vendor picker",
  "Accept drop ≠ catalog mint",
  "21 orphan Process outputArtifacts keys",
  "gateway middleware / durable idempotency table / outbox",
  "xeokit transitive image-size DoS (GHSA-w3rx-r6r6-pgpr / GHSA-5p2g-fcmc-qvqq) — closed by the package.json override to patched image-size 2.0.4 under texture-compressor; do not force-downgrade the SDK",
];
