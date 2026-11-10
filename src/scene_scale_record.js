/**
 * Phase 36 J9 — large models are measured on record, with their named limits (KICK_ASS_DESIGN S4).
 *
 * scene_scale_telemetry.js measures every load (load_ms · fps_median · heap_mb) on the bus only. A load past
 * the budget below is recorded on the one viewer-failure feed (viewer_failures.js → /v1/viewer-failures), so a
 * slow model is counted where operators read health, and the line names the limits that bound it today:
 * STEP opens as a coarse preview (linear deflection 5, at most 4 owner files — owner_step_canvas.py) and IFC
 * converts to XKT up to 400 MB and 8 files (LUXON_XEOKIT_MAX_IFC_MB / _FILES). No level-of-detail streaming
 * exists; this is the named limit, not a promise.
 */
import { subscribe } from "./event_bus.js";

export const SCALE_BUDGET = Object.freeze({ load_ms: 15000, fps_median: 15, heap_mb: 1500 });
export const SCALE_LIMITS =
  "STEP opens as a coarse preview (deflection 5, up to 4 files); IFC converts to XKT up to 400 MB and 8 files; no level-of-detail streaming";

/** The over-budget reading for one sample, or "" when the load was within budget. */
export function overBudget(sample) {
  const s = sample || {};
  const parts = [];
  if (Number(s.load_ms) > SCALE_BUDGET.load_ms) parts.push(`load ${(Number(s.load_ms) / 1000).toFixed(1)} s`);
  if (s.fps_median != null && Number(s.fps_median) < SCALE_BUDGET.fps_median) parts.push(`${Number(s.fps_median)} fps`);
  if (s.heap_mb != null && Number(s.heap_mb) > SCALE_BUDGET.heap_mb) parts.push(`${Number(s.heap_mb)} MB heap`);
  return parts.length ? `Large model over budget: ${parts.join(" · ")}. Limits today: ${SCALE_LIMITS}.` : "";
}

let _mounted = null;

/** Record over-budget loads on the viewer-failure feed. Idempotent; returns the unsubscribe handle. */
export function mountSceneScaleRecord({ report } = {}) {
  if (_mounted) return _mounted;
  const send = report || ((row) => import("./viewer_failures.js").then((m) => m.reportViewerFailure(row)).catch(() => false));
  _mounted = subscribe("scene:scale_sample", (sample) => {
    const reason = overBudget(sample);
    if (reason) void send({ surface: "model", reason, file: String(sample?.sceneId || "") });
  });
  return _mounted;
}

export function resetSceneScaleRecordForTests() {
  if (typeof _mounted === "function") _mounted();
  _mounted = null;
}

export default { SCALE_BUDGET, SCALE_LIMITS, mountSceneScaleRecord, overBudget };
