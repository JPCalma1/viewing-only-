/**
 * Fused runtime objective — the viewer-side mirror of CER-P0.
 *
 * The publish writes `runtime_objective.json` from the readiness rows
 * (`cad_pipeline/intelligence/runtime_objective.py`). This module is a faithful
 * JavaScript port of that fusion so the viewer can re-derive the SAME objective
 * **live in-session**, the moment it has fresh readiness — the first slice of
 * CER-P2 (continuous re-score), turning the publish-tail CSV into an
 * always-available surface that grounds the in-app director (CER-P4).
 *
 * Doctrine (mirrors `next_action.js`):
 *   • PURE + deterministic. Readiness rows in, the objective object out — no
 *     DOM, no fetch, no bus. The fetch wrapper lives in
 *     `runtime_objective_client.js`; this is the algorithm only.
 *   • FAITHFUL. Same gate→axis map, status weights, axis means, weighted
 *     headline, bands, and delta ordering as the Python, and it emits the SAME
 *     shape as `runtime_objective_json` so the gateway's director-brief builder
 *     (`openclaw/workflow_director.py`) consumes it identically.
 *   • FAIL-OPEN. A missing axis (no gates) is *unavailable*, not a zero — the
 *     headline renormalises over the axes that exist; empty input → score 0
 *     with band "na", never a throw.
 *
 * Keep this in lockstep with `runtime_objective.py`; the unit tests pin parity.
 */

/** The four north-star axes, in display order (mirror of AXIS_ORDER). */
export const AXIS_ORDER = Object.freeze([
  "design_fit",
  "manufacturability",
  "procurement_price",
  "scope",
]);

export const AXIS_LABELS = Object.freeze({
  design_fit: "Design fit",
  manufacturability: "Manufacturability",
  procurement_price: "Procurement & price",
  scope: "Scope coverage",
});

/** Default weights — a DFMA platform weights manufacturability highest. */
export const DEFAULT_AXIS_WEIGHTS = Object.freeze({
  design_fit: 0.25,
  manufacturability: 0.35,
  procurement_price: 0.15,
  scope: 0.25,
});

// FP-3: STRONG reuse target (parity with runtime_objective.DEFAULT_REUSE_TARGET)
// -- the objective scores reuse against 4.0 (>=4 pass, >=2 warning). Distinct
// from the ADVISOR's NUDGE threshold of 3.0 (next_action.js / runtime_advisor):
// two intentional reuse semantics, not a drift.
export const DEFAULT_REUSE_TARGET = 4.0;

/** Which readiness `gate` feeds which axis (mirror of _GATE_AXIS). */
const GATE_AXIS = Object.freeze({
  input: "design_fit",
  document_control: "design_fit",
  ifc: "design_fit",
  scenes: "design_fit",
  documents: "design_fit",
  mepf: "design_fit",
  rcd: "design_fit",
  dfma: "manufacturability",
  step: "manufacturability",
  assembly_sequence: "manufacturability",
  production_schedule: "manufacturability",
  build_layers: "manufacturability",
  delivery_forecast: "procurement_price",
  boq: "scope",
  scope_matrix: "scope",
});

const STATUS_WEIGHT = Object.freeze({ pass: 1.0, warning: 0.5, fail: 0.0 });
const STATUS_RANK = Object.freeze({ fail: 0, warning: 1 }); // delta ordering

const PASS_BAND = 0.85;
const WARN_BAND = 0.6;
const DEFAULT_TOP_DELTAS = 8;

function round(n, digits) {
  const f = 10 ** digits;
  return Math.round((n + Number.EPSILON) * f) / f;
}

function toFloat(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(String(value).trim());
  return Number.isFinite(n) ? n : null;
}

function band(score) {
  if (score >= PASS_BAND) return "pass";
  if (score >= WARN_BAND) return "warning";
  return "fail";
}

function reuseStatus(reuse, target) {
  if (reuse === null || reuse === undefined) return "na";
  if (reuse >= target) return "pass";
  if (reuse >= target / 2.0) return "warning";
  return "fail";
}

function axisForGate(gate) {
  return GATE_AXIS[String(gate || "").trim().toLowerCase()] || null;
}

/**
 * Fuse readiness rows into one objective, returning the SAME shape as the
 * Python `runtime_objective_json` (camelCase) so the director consumes it
 * unchanged. Pure + deterministic.
 *
 * @param {Array<{gate?: string, metric?: string, status?: string, value?: unknown, notes?: unknown}>} rows
 * @param {object} [opts]
 * @param {Record<string, number>} [opts.weights]      Axis weight overrides.
 * @param {number} [opts.reuseRatioTarget]             Reuse KPI target.
 * @param {number} [opts.topDeltas]                    How many drivers to keep.
 * @param {string} [opts.computeRunId]
 * @returns {object} runtime_objective_json-shaped object.
 */
export function computeRuntimeObjective(rows, opts = {}) {
  const usedWeights = { ...DEFAULT_AXIS_WEIGHTS };
  for (const [k, v] of Object.entries(opts.weights || {})) {
    if (k in DEFAULT_AXIS_WEIGHTS) {
      const n = Number(v);
      if (Number.isFinite(n)) usedWeights[k] = n;
    }
  }
  const target = Number(opts.reuseRatioTarget) > 0 ? Number(opts.reuseRatioTarget) : DEFAULT_REUSE_TARGET;
  const topN = Number.isFinite(opts.topDeltas) ? Math.max(0, Math.trunc(opts.topDeltas)) : DEFAULT_TOP_DELTAS;

  const sums = {};
  const census = {}; // [pass, warn, fail]
  for (const a of AXIS_ORDER) {
    sums[a] = 0;
    census[a] = [0, 0, 0];
  }
  const deltas = [];
  let excluded = 0;
  let reuseRatio = null;

  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r !== "object") {
      excluded += 1;
      continue;
    }
    const gate = String(r.gate || "").trim();
    const metric = String(r.metric || "").trim();
    const status = String(r.status || "").trim().toLowerCase();
    if (gate.toLowerCase() === "dfma" && metric.toLowerCase() === "reuse_ratio") {
      reuseRatio = toFloat(r.value);
    }
    const axis = axisForGate(gate);
    if (axis === null) {
      excluded += 1;
      continue;
    }
    const w = STATUS_WEIGHT[status];
    if (w === undefined) {
      excluded += 1;
      continue;
    }
    sums[axis] += w;
    if (status === "pass") census[axis][0] += 1;
    else if (status === "warning") census[axis][1] += 1;
    else if (status === "fail") census[axis][2] += 1;
    if (status in STATUS_RANK) {
      deltas.push({
        axis,
        gate,
        metric,
        status,
        value: String(r.value ?? "").trim(),
        notes: String(r.notes ?? "").trim(),
      });
    }
  }

  const axes = AXIS_ORDER.map((a) => {
    const [p, wn, f] = census[a];
    const n = p + wn + f;
    const score = n ? round(sums[a] / n, 4) : null;
    const available = n > 0 && score !== null;
    let status = "na";
    if (available) status = f ? "fail" : wn ? "warning" : "pass";
    return {
      axis: a,
      label: AXIS_LABELS[a] || a,
      available,
      score,
      scorePercent: available ? round((score || 0) * 100, 1) : null,
      status,
      weight: usedWeights[a],
      gateCount: n,
      passCount: p,
      warnCount: wn,
      failCount: f,
    };
  });

  const avail = axes.filter((a) => a.available);
  const wsum = avail.reduce((s, a) => s + a.weight, 0);
  const score = wsum ? round(avail.reduce((s, a) => s + a.weight * (a.score || 0), 0) / wsum, 4) : 0.0;
  const axesAvailable = avail.length;

  // Order deltas: fail before warning, then heavier axes first, then stable.
  deltas.sort((d1, d2) => {
    const r1 = STATUS_RANK[d1.status] ?? 9;
    const r2 = STATUS_RANK[d2.status] ?? 9;
    if (r1 !== r2) return r1 - r2;
    const w1 = usedWeights[d1.axis] || 0;
    const w2 = usedWeights[d2.axis] || 0;
    if (w1 !== w2) return w2 - w1;
    if (d1.gate !== d2.gate) return d1.gate < d2.gate ? -1 : 1;
    return d1.metric < d2.metric ? -1 : d1.metric > d2.metric ? 1 : 0;
  });

  const order = { fail: 0, warning: 1, pass: 2, na: 3 };
  const availStatuses = avail.map((a) => a.status);
  const worstAxisStatus = availStatuses.length
    ? availStatuses.reduce((best, s) => ((order[s] ?? 3) < (order[best] ?? 3) ? s : best))
    : "na";

  const gatesScored = axes.reduce((s, a) => s + a.gateCount, 0);

  return {
    version: 1,
    computeRunId: String(opts.computeRunId || "").trim(),
    score,
    scorePercent: round(score * 100, 1),
    band: axesAvailable ? band(score) : "na",
    worstAxisStatus,
    headlineKpi: {
      metric: "reuse_ratio",
      value: reuseRatio,
      target,
      status: reuseStatus(reuseRatio, target),
    },
    weights: usedWeights,
    axesAvailable,
    gatesScored,
    gatesExcluded: excluded,
    axes,
    topDeltas: deltas.slice(0, topN),
  };
}

/**
 * Extract readiness rows from a parsed `transformer_readiness_report.json`
 * payload. The Python writer emits `{ "rows": [...], ... }`; tolerate a bare
 * array too. Returns [] for anything unparseable (fail-open).
 * @param {unknown} payload
 * @returns {Array<object>}
 */
export function readinessRowsFromJson(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object" && Array.isArray(payload.rows)) return payload.rows;
  return [];
}
