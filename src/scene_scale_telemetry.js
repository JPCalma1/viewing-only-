/**
 * Scene-scale telemetry — the measurement half of AE-X3 / G1 (viewer scale).
 *
 * The scale plan (AE_X3_XEOKIT_SCALE_PLAN.md §4) gates the per-scene-split
 * strategy on five acceptance signals. Three of them are measurable inline,
 * every load, with zero profiler ceremony:
 *
 *   - time-to-interactive per scene load (`load_ms`),
 *   - median frame rate in the window right after load (`fps_median`),
 *   - JS heap after load + heap drift across load cycles (`heap_mb`,
 *     `heap_drift_mb_per_cycle` — the §4 leak check).
 *
 * `createSceneScaleTelemetry()` owns a ring of recent loads and publishes a
 * `scene:scale_sample` bus event per completed measurement so wave evidence
 * (release preflight: "no silent degradation") can read fresh numbers from
 * any pilot session. `report()` returns the current §4 snapshot; main.js
 * exposes it as `window.__sceneScaleReport` for one-line capture during the
 * acceptance week.
 *
 * Injectable clock/RAF/memory so the math is unit-testable headlessly.
 */

const RING_SIZE = 20;
const FPS_SAMPLE_MS = 4000;

/**
 * @param {{
 *   now?: () => number,
 *   raf?: (cb: FrameRequestCallback) => number,
 *   memory?: () => number | null,
 *   publish?: (topic: string, payload: object) => void,
 *   fpsSampleMs?: number,
 * }} [opts]
 */
export function createSceneScaleTelemetry(opts = {}) {
  void import("./loop_hud.js").then((m) => m.mountLoopHud?.()).catch(() => {});
  void import("./loop_state_paint.js").then((m) => m.mountLoopStatePaint?.()).catch(() => {});
  void import("./scene_scale_record.js").then((m) => m.mountSceneScaleRecord?.()).catch(() => {}); // J9: over budget is on record
  const now = opts.now || (() => performance.now());
  const raf =
    opts.raf ||
    ((cb) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(cb) : 0));
  const readHeap =
    opts.memory ||
    (() => {
      try {
        const m = /** @type {any} */ (performance).memory;
        return m && Number.isFinite(m.usedJSHeapSize) ? m.usedJSHeapSize : null;
      } catch {
        return null;
      }
    });
  const publish = opts.publish || (() => {});
  const fpsSampleMs = opts.fpsSampleMs ?? FPS_SAMPLE_MS;

  /** @type {Array<{sceneId:string,load_ms:number,fps_median:number|null,heap_mb:number|null,at:number}>} */
  const loads = [];
  let pending = /** @type {{ sceneId: string, t0: number } | null} */ (null);

  function beginLoad(sceneId) {
    pending = { sceneId: String(sceneId || ""), t0: now() };
  }

  function endLoad(sceneId) {
    const id = String(sceneId || "");
    if (!pending || pending.sceneId !== id) return;
    const loadMs = Math.round(now() - pending.t0);
    pending = null;
    const heap = readHeap();
    const rec = {
      sceneId: id,
      load_ms: loadMs,
      fps_median: /** @type {number | null} */ (null),
      heap_mb: heap == null ? null : Math.round((heap / 1048576) * 10) / 10,
      at: Date.now(),
    };
    loads.push(rec);
    if (loads.length > RING_SIZE) loads.shift();
    sampleFps((median) => {
      rec.fps_median = median;
      emit(rec);
    });
    return rec;
  }

  /**
   * Median FPS over the post-load window via RAF deltas. Falls back to a
   * single emit with null when RAF is unavailable (headless).
   */
  function sampleFps(done) {
    const t0 = now();
    /** @type {number[]} */
    const deltas = [];
    let last = t0;
    function tick() {
      const t = now();
      if (t > last) deltas.push(t - last);
      last = t;
      if (t - t0 < fpsSampleMs) {
        const handle = raf(tick);
        if (!handle && deltas.length === 0) done(null); // RAF unavailable
        return;
      }
      done(medianFps(deltas));
    }
    const handle = raf(tick);
    if (!handle) done(null);
  }

  function emit(rec) {
    try {
      publish("scene:scale_sample", { ...rec, ...driftStats() });
    } catch {
      /* telemetry is best-effort */
    }
  }

  /** §4 leak check: average heap delta per completed load cycle. */
  function driftStats() {
    const withHeap = loads.filter((l) => l.heap_mb != null);
    if (withHeap.length < 2) return { heap_drift_mb_per_cycle: null };
    const first = withHeap[0].heap_mb;
    const lastH = withHeap[withHeap.length - 1].heap_mb;
    const cycles = withHeap.length - 1;
    return {
      heap_drift_mb_per_cycle: Math.round(((lastH - first) / cycles) * 10) / 10,
    };
  }

  /** Current AE-X3 §4 snapshot — the acceptance-week one-liner. */
  function report() {
    const latest = loads[loads.length - 1] || null;
    return {
      signal_contract: "AE_X3_XEOKIT_SCALE_PLAN.md §4",
      loads: loads.slice(),
      latest,
      ...driftStats(),
    };
  }

  return { beginLoad, endLoad, report };
}

/** @param {number[]} deltas RAF frame deltas in ms @returns {number | null} */
export function medianFps(deltas) {
  const valid = deltas.filter((d) => Number.isFinite(d) && d > 0);
  if (!valid.length) return null;
  const sorted = valid.slice().sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const medianDelta =
    sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.round((1000 / medianDelta) * 10) / 10;
}
