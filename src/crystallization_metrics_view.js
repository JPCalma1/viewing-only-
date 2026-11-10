/**
 * S11-6 — Governance panel Metrics lane (pure DOM; crystallization metrics).
 *
 * Renders the four headline metrics + the top-reused-types list:
 *
 *   ┌──────────────────────────────────────────────────────────┐
 *   │ Acceptance rate         80%   (10 terminal decisions)    │
 *   │ Time to decision        2h 15m  (median, 8 pairs)        │
 *   │ Decisions last 7d        7    (acceptance 70%)            │
 *   │ Reuse ratio (I_s / M_t) 4.20                              │
 *   │                                                          │
 *   │ Top reused types: IfcWall ×42, IfcSlab ×31, …            │
 *   └──────────────────────────────────────────────────────────┘
 *
 * Each metric row carries a severity colour so the operator's eye
 * reads the lane the same way it reads the DFMA badges — green for
 * healthy, amber for "watch", red for "act". No interactive surface;
 * Metrics is a read-only summary lane.
 *
 * Pinned by ``app/docs/UI_SURFACE_INVENTORY.md`` §4. The DFMA
 * primary surface remains the decision-strip badges (§5); this lane
 * is a non-glance recall surface for the deeper numbers.
 */

import { hydrateSosFromReadinessRows } from "./sos_hydrate.js";
import {
  firstActionableSosRung,
  mountSosMetricsStrip,
  pathwayForSosRungId,
} from "./sos_metrics_strip.js";
import { pathwayButton } from "./pathway_button.js";
import { doThisPathwayLabel } from "./runtime_plain_labels.js";
import { bidContext, rcdDescriptor } from "./state/stores.js";
import { snapshotIdFromBid } from "./snapshot_ref.js";

// Severity speaks the shared colour language (ui/tokens.js); fallbacks keep
// token-less hosts (unit tests) pixel-identical to the historical literals.
const _SEVERITY_COLOUR = {
  ok: "var(--lux-go, #5ec06d)",
  warning: "var(--lux-check, #f0a14b)",
  fail: "var(--lux-act, #e95c5c)",
  unknown: "var(--lux-text-muted, #9aa1ad)",
};

/**
 * Pure helper — extract reuse_ratio + top_reused_types from the
 * already-loaded ``transformer_readiness_report.csv`` rows.
 *
 * The CSV rows come from the EA panel's existing readiness fetch
 * (see refresh() inside ea_panel.js), so the Metrics lane does not
 * have to issue a duplicate fetch. The CSV layout is:
 *
 *   gate,metric,value,status,target,notes
 *
 * The reuse_ratio row lives under the ``dfma`` gate (S10-8); the
 * value column is a string like ``"4.20"``; the notes column carries
 * a "top types: IfcWall×42, IfcSlab×31, …" segment we can extract
 * the type names from.
 *
 * @param {Array<{gate?: string, metric?: string, value?: string, notes?: string}>} rows
 * @returns {{ reuseRatio: number|null, manufacturableTypeCount: number|null, sceneInstanceCount: number|null, topReusedTypes: string[] }}
 */
export function extractDfmaFromReadinessRows(rows) {
  const out = {
    reuseRatio: null,
    manufacturableTypeCount: null,
    sceneInstanceCount: null,
    topReusedTypes: /** @type {string[]} */ ([]),
  };
  if (!Array.isArray(rows)) return out;
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    const gate = String(r.gate || "").trim();
    const metric = String(r.metric || "").trim();
    if (gate !== "dfma") continue;
    if (metric === "reuse_ratio") {
      const v = Number(String(r.value || "").trim());
      out.reuseRatio = Number.isFinite(v) ? v : null;
      // Parse "top types: IfcWall×42, IfcSlab×31, ..." out of notes.
      const notes = String(r.notes || "");
      const idx = notes.indexOf("top types:");
      if (idx >= 0) {
        const tail = notes.slice(idx + "top types:".length);
        const cleanTail = tail.split(";")[0] || tail;
        out.topReusedTypes = cleanTail
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 10);
      }
    } else if (metric === "manufacturable_type_count") {
      const v = Number(String(r.value || "").trim());
      out.manufacturableTypeCount = Number.isFinite(v) ? v : null;
    } else if (metric === "scene_instance_count") {
      const v = Number(String(r.value || "").trim());
      out.sceneInstanceCount = Number.isFinite(v) ? v : null;
    }
  }
  return out;
}

/**
 * Pure: human-friendly duration string for a seconds value.
 *
 *   3       -> "3s"
 *   90      -> "1m 30s"
 *   8100    -> "2h 15m"
 *   3600*30 -> "1d 6h"
 */
export function formatDurationSeconds(seconds) {
  if (seconds == null || !Number.isFinite(Number(seconds)) || seconds < 0) {
    return "—";
  }
  const s = Math.round(Number(seconds));
  if (s < 60) return `${s}s`;
  if (s < 3600) {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return rem ? `${m}m ${rem}s` : `${m}m`;
  }
  if (s < 86400) {
    const h = Math.floor(s / 3600);
    const rem = Math.floor((s % 3600) / 60);
    return rem ? `${h}h ${rem}m` : `${h}h`;
  }
  const d = Math.floor(s / 86400);
  const remH = Math.floor((s % 86400) / 3600);
  return remH ? `${d}d ${remH}h` : `${d}d`;
}

/**
 * Pure: severity for the acceptance-rate row.
 * Mirrors the Python ``crystallization_metrics_readiness_rows``
 * thresholds so the JSON-and-readiness surfaces tell the same story.
 */
export function classifyAcceptanceRate(rate, sampleSize) {
  if (!Number.isFinite(Number(rate)) || sampleSize < 5) return "unknown";
  if (rate >= 0.6) return "ok";
  if (rate >= 0.4) return "warning";
  return "fail";
}

/**
 * Pure: severity for the time-to-decision row (seconds).
 */
export function classifyTimeToDecision(seconds) {
  if (seconds == null || !Number.isFinite(Number(seconds))) return "unknown";
  if (seconds <= 86400) return "ok";
  if (seconds <= 86400 * 7) return "warning";
  return "fail";
}

/**
 * Pure: severity for the reuse-ratio row.
 * Thresholds match S10-8's readiness:
 *   >=4 pass; 2-4 warning; <2 fail.
 */
export function classifyReuseRatio(ratio) {
  if (ratio == null || !Number.isFinite(Number(ratio))) return "unknown";
  if (ratio >= 4) return "ok";
  if (ratio >= 2) return "warning";
  return "fail";
}

/**
 * Pure: one line of plain-English "what this means / what to do" for a
 * metric row, keyed by metric + severity. This is the learning-curve
 * layer — a new operator should be able to read the lane without anyone
 * explaining what amber, red, or grey mean.
 *
 * Returns "" for a healthy ("ok") row so the lane stays quiet when there
 * is nothing to act on. Grey ("unknown") rows DO get a line, because
 * "why is this empty?" is exactly the question a newcomer asks.
 *
 * Construction English only — no "snapshot", "pair", "terminal decision".
 *
 * @param {"acceptance_rate"|"time_to_decision"|"decisions_last_7d"|"reuse_ratio"} metricKey
 * @param {"ok"|"warning"|"fail"|"unknown"} severity
 * @returns {string}
 */
export function metricGuidance(metricKey, severity) {
  if (severity === "ok") return "";
  const guide = {
    acceptance_rate: {
      warning: "Acceptance is slipping — skim your recent rejects before accepting more.",
      fail: "Most proposals are rejected. Pause and check quality before accepting more.",
      unknown: "Not enough decisions to score yet. Keep deciding — turns green after five.",
    },
    time_to_decision: {
      warning: "Decisions take over a day. Clear the Proposals lane so work doesn't stall.",
      fail: "Proposals are over a week old — publish is blocked. Triage the Proposals lane now.",
      unknown: "No decisions matched to proposals yet — no speed to show.",
    },
    decisions_last_7d: {
      warning: "",
      fail: "",
      unknown: "No decisions in 7 days. If Proposals has rows waiting, the loop has stalled.",
    },
    reuse_ratio: {
      warning: "Reuse is moderate. Merge parts that could share a type to cut the count.",
      fail: "Low reuse — many one-off types. The type-merge proposals can consolidate them.",
      unknown: "No reuse figure yet — open a published bid with components.",
    },
  };
  const row = guide[metricKey];
  if (!row) return "";
  return row[severity] || "";
}

/**
 * Autocomplete pathway for an unhealthy Metrics row (same Do-this language as SOS).
 * @param {"acceptance_rate"|"time_to_decision"|"decisions_last_7d"|"reuse_ratio"} metricKey
 * @param {"ok"|"warning"|"fail"|"unknown"} severity
 * @returns {{ id: string, label: string }|null}
 */
export function metricPathway(metricKey, severity) {
  if (severity === "ok") return null;
  if (metricKey === "reuse_ratio") {
    if (severity === "unknown") {
      return { id: "versions", label: doThisPathwayLabel("versions") };
    }
    return { id: "decision_space", label: doThisPathwayLabel("decision_space") };
  }
  if (
    metricKey === "acceptance_rate" ||
    metricKey === "time_to_decision" ||
    metricKey === "decisions_last_7d"
  ) {
    // Accept / Reject / Defer lives on Vendor Links — leftover EA is Menu-only.
    return { id: "vendor_links", label: doThisPathwayLabel("vendor_links") };
  }
  return null;
}

/**
 * Pure: plain-language, jargon-free one-liners for the headline metrics — the
 * "what does this even mean?" layer a first-time, non-technical operator needs
 * (governance-onboarding feedback). Distinct from `metricGuidance`, which is the
 * act-now advice shown only when a row is unhealthy; this is the always-available
 * glossary so the lane reads in plain construction English, not KPI shorthand.
 * @returns {ReadonlyArray<[string, string]>}  [term, plain meaning] pairs.
 */
export function metricPlainMeanings() {
  return [
    ["Acceptance rate", "Of the engine's suggestions, how many you accept rather than reject."],
    ["Time to decision", "How long a suggestion waits before you accept or reject it."],
    ["Decisions last 7d", "How many suggestions you've acted on in the past week."],
    ["Reuse ratio", "How much the design reuses the same part types instead of one-offs — higher is cheaper to build."],
  ];
}

/**
 * The plain-language header for the lane: one sentence of what it's for, plus a
 * collapsed "What do these mean?" glossary. Collapsed by default so the lane
 * stays uncluttered, but one click gives a newcomer the full plain-English key.
 */
function _metricsIntro() {
  const wrap = document.createElement("div");
  wrap.className = "ea-metrics-intro";
  wrap.setAttribute(
    "style",
    "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem);line-height:1.5;margin-bottom:8px",
  );

  const lead = document.createElement("div");
  lead.textContent =
    "How your review loop is going — whether the engine's suggestions get accepted, and how fast.";
  wrap.appendChild(lead);

  const help = document.createElement("details");
  help.className = "ea-metrics-help";
  help.setAttribute("style", "margin-top:5px");
  const summary = document.createElement("summary");
  summary.textContent = "What do these mean?";
  summary.setAttribute("style", "cursor:pointer;color:#aeb8c4;font-weight:600");
  help.appendChild(summary);
  for (const [term, plain] of metricPlainMeanings()) {
    const row = document.createElement("div");
    row.className = "ea-metrics-gloss";
    row.setAttribute("style", "margin-top:4px;padding-left:2px;line-height:1.45");
    const t = document.createElement("span");
    t.textContent = `${term}: `;
    t.setAttribute("style", "color:#d2d6dc;font-weight:600");
    const d = document.createElement("span");
    d.textContent = plain;
    row.append(t, d);
    help.appendChild(row);
  }
  wrap.appendChild(help);
  return wrap;
}

/**
 * @param {string} label
 * @param {string} value
 * @param {string} severity
 * @param {string} [note]
 * @param {string} [guidance]
 * @param {{ label: string, id: string }|null} [pathway]
 */
function _metricRow(label, value, severity, note, guidance, pathway = null) {
  const row = document.createElement("div");
  row.className = "ea-metrics-row";
  row.dataset.severity = severity;
  row.setAttribute(
    "style",
    [
      "display:grid",
      "grid-template-columns:1fr auto",
      "gap:6px",
      "align-items:baseline",
      "padding:6px 8px",
      "border:1px solid #2c2f36",
      "border-radius:var(--lux-r-ctl, 4px)",
      "margin-bottom:4px",
      "background:rgba(22,25,31,0.6)",
      "font-size:var(--lux-fs-xs, 0.8rem)",
    ].join(";"),
  );

  const labelWrap = document.createElement("div");
  const labelEl = document.createElement("div");
  labelEl.textContent = label;
  labelEl.setAttribute("style", "color:#d2d6dc;font-size:var(--lux-fs-xs, 0.8rem)");
  labelWrap.appendChild(labelEl);
  if (note) {
    const noteEl = document.createElement("div");
    noteEl.textContent = note;
    noteEl.setAttribute("style", "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem)");
    labelWrap.appendChild(noteEl);
  }
  if (guidance) {
    const guideEl = document.createElement("div");
    guideEl.className = "ea-metrics-guidance";
    guideEl.textContent = guidance;
    // Muted tint of the severity colour: advisory, not a second alarm.
    guideEl.setAttribute(
      "style",
      [
        `color:${_SEVERITY_COLOUR[severity] || _SEVERITY_COLOUR.unknown}`,
        "opacity:0.92",
        "font-size:var(--lux-fs-xs, 0.8rem)",
        "line-height:1.4",
        "margin-top:3px",
        "max-width:30ch",
      ].join(";"),
    );
    labelWrap.appendChild(guideEl);
  }
  if (pathway && pathway.id && pathway.label) {
    labelWrap.appendChild(pathwayButton(pathway.label, { id: pathway.id }));
  }
  row.appendChild(labelWrap);

  const valueEl = document.createElement("div");
  valueEl.textContent = value;
  valueEl.setAttribute(
    "style",
    `color:${_SEVERITY_COLOUR[severity] || _SEVERITY_COLOUR.unknown};font-weight:600;font-family:ui-monospace,monospace`,
  );
  row.appendChild(valueEl);

  return row;
}

/**
 * @param {HTMLElement} host
 * @param {{
 *   acceptance_rate?: number,
 *   acceptance_sample_size?: number,
 *   median_time_to_decision_seconds?: number|null,
 *   time_to_decision_sample_size?: number,
 *   decisions_last_7_days?: number,
 *   acceptance_rate_last_7_days?: number|null,
 *   reuse_ratio?: number|null,
 *   top_reused_types?: string[],
 *   manufacturable_type_count?: number|null,
 *   scene_instance_count?: number|null,
 * } | null} snapshot
 * @param {{ loading?: boolean, error?: string, readinessRows?: object[] }} [opts]
 */
export function renderMetricsLane(host, snapshot, opts = {}) {
  if (!(host instanceof HTMLElement)) return;
  host.innerHTML = "";

  if (opts.loading) {
    const stub = document.createElement("div");
    stub.textContent = "Loading governance metrics…";
    stub.setAttribute(
      "style",
      "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem);font-style:italic;padding:8px 0",
    );
    host.appendChild(stub);
    return;
  }
  if (opts.error) {
    const err = document.createElement("div");
    err.textContent = `Metrics unavailable: ${opts.error}`;
    err.setAttribute("style", "color:var(--lux-act, #e95c5c);font-size:var(--lux-fs-xs, 0.8rem);padding:8px 0");
    host.appendChild(err);
    return;
  }

  const s = snapshot && typeof snapshot === "object" ? { ...snapshot } : {};
  // SOS ASG signal from readiness rows (keeps ea_panel under its line freeze).
  if (Array.isArray(opts.readinessRows) && opts.readinessRows.length) {
    const sos = hydrateSosFromReadinessRows(opts.readinessRows);
    if (sos) {
      s.sos_status = sos.status;
      s.sos_pass_count = sos.passCountLabel;
      s.sos_notes = sos.notes;
      s.sos_onm_bridge = sos.onmBridge?.value || "";
      s.sos_onm_notes = sos.onmBridge?.notes || "";
      s.sos_rungs = sos.rungs;
      s.sos_finish_kinds = sos.finishKinds?.kinds || [];
      s.sos_finish_notes = sos.finishKinds?.notes || "";
      s.sos_finish_value = sos.finishKinds?.value || "";
    }
  }
  const acceptanceRate = Number(s.acceptance_rate ?? 0);
  const acceptanceSample = Number(s.acceptance_sample_size ?? 0);
  const ttd =
    s.median_time_to_decision_seconds == null
      ? null
      : Number(s.median_time_to_decision_seconds);
  const ttdSample = Number(s.time_to_decision_sample_size ?? 0);
  const last7 = Number(s.decisions_last_7_days ?? 0);
  const last7Rate =
    s.acceptance_rate_last_7_days == null
      ? null
      : Number(s.acceptance_rate_last_7_days);
  const reuseRatio = s.reuse_ratio == null ? null : Number(s.reuse_ratio);
  const topTypes = Array.isArray(s.top_reused_types) ? s.top_reused_types : [];

  // Plain-language header first, so the numbers below aren't a wall of jargon
  // for a first-time / non-technical reader (governance-onboarding feedback).
  host.appendChild(_metricsIntro());

  // Acceptance rate.
  const acceptanceSeverity = classifyAcceptanceRate(acceptanceRate, acceptanceSample);
  host.appendChild(
    _metricRow(
      "Acceptance rate",
      Number.isFinite(acceptanceRate)
        ? `${Math.round(acceptanceRate * 100)}%`
        : "—",
      acceptanceSeverity,
      acceptanceSample > 0
        ? `${acceptanceSample} terminal decision${acceptanceSample === 1 ? "" : "s"}`
        : "no terminal decisions yet",
      metricGuidance("acceptance_rate", acceptanceSeverity),
      metricPathway("acceptance_rate", acceptanceSeverity),
    ),
  );

  // Median time to decision.
  const ttdSeverity = classifyTimeToDecision(ttd);
  host.appendChild(
    _metricRow(
      "Time to decision",
      formatDurationSeconds(ttd ?? -1),
      ttdSeverity,
      ttd == null
        ? "no proposal/decision pairs to compute"
        : `median over ${ttdSample} pair${ttdSample === 1 ? "" : "s"}`,
      metricGuidance("time_to_decision", ttdSeverity),
      metricPathway("time_to_decision", ttdSeverity),
    ),
  );

  // Last-7-day window.
  const last7Severity = last7 >= 1 ? "ok" : "unknown";
  host.appendChild(
    _metricRow(
      "Decisions last 7d",
      String(last7),
      last7Severity,
      last7Rate == null
        ? "—"
        : `acceptance ${Math.round(last7Rate * 100)}% in window`,
      metricGuidance("decisions_last_7d", last7Severity),
      metricPathway("decisions_last_7d", last7Severity),
    ),
  );

  // Reuse ratio (DFMA).
  const reuseSeverity = classifyReuseRatio(reuseRatio);
  host.appendChild(
    _metricRow(
      // Plain label; the technical I_s / M_t form moves into the note so the
      // headline reads in construction English (governance-onboarding feedback).
      "Reuse ratio",
      reuseRatio == null ? "—" : reuseRatio.toFixed(2),
      reuseSeverity,
      reuseRatio == null
        ? "instances ÷ part types (I_s / M_t)"
        : `${s.scene_instance_count ?? "?"} instances · ${s.manufacturable_type_count ?? "?"} types (I_s / M_t)`,
      metricGuidance("reuse_ratio", reuseSeverity),
      metricPathway("reuse_ratio", reuseSeverity),
    ),
  );

  // Live SOS signal — Interior DFMA ASG (parts→family→ONM→compound STEP→site→production).
  // `na` is not green: no evidence ≠ proven pass.
  const sosStatus = String(s.sos_status || "").toLowerCase();
  const sosSeverity =
    sosStatus === "fail"
      ? "fail"
      : sosStatus === "warning"
        ? "warning"
        : sosStatus === "pass"
          ? "ok"
          : "unknown";
  const sosCount = String(s.sos_pass_count || "—");
  const sosNeedsPath = sosSeverity === "fail" || sosSeverity === "warning";
  const sosActionable =
    s.sos_rungs && typeof s.sos_rungs === "object"
      ? firstActionableSosRung(s.sos_rungs)
      : null;
  const sosPath = sosActionable ? pathwayForSosRungId(sosActionable.id) : null;
  host.appendChild(
    _metricRow(
      "Live SOS signal",
      sosStatus === "na"
        ? "no evidence"
        : sosCount === "—" && sosStatus
          ? sosStatus
          : sosCount,
      sosSeverity,
      s.sos_notes
        ? String(s.sos_notes).slice(0, 160)
        : sosStatus === "na"
          ? "No SOS evidence yet — open a published bid; clear Baseline · Parts · Pattern first."
          : "RCD¹ → STEP-backed parts → pattern family — stop until the pattern is green.",
      sosNeedsPath
        ? sosActionable
          ? `Runtime is waiting on ${sosActionable.label}. Spine “Next” chip (top of screen) jumps there.`
          : "Spine “Next” chip (top of screen) jumps to the first failing SOS rung."
        : "",
      sosNeedsPath && sosPath
        ? { label: doThisPathwayLabel(sosPath.id), id: sosPath.id }
        : null,
    ),
  );
  if (s.sos_rungs && typeof s.sos_rungs === "object") {
    let snapshotId = "";
    try {
      snapshotId = snapshotIdFromBid(bidContext.get());
    } catch {
      snapshotId = "";
    }
    let rcdSnap = null;
    try {
      rcdSnap = rcdDescriptor.get();
    } catch {
      rcdSnap = null;
    }
    mountSosMetricsStrip(host, {
      rungs: s.sos_rungs,
      onmBridge: s.sos_onm_bridge
        ? { value: String(s.sos_onm_bridge) }
        : null,
      finishKinds: {
        kinds: Array.isArray(s.sos_finish_kinds) ? s.sos_finish_kinds : [],
        value: String(s.sos_finish_value || ""),
      },
      live: true,
      snapshotId,
      rcd: rcdSnap,
    });
  }

  // Finish kinds / texture — advisory (rides ② + ONM; not a sixth SOS rung).
  const finishKinds = Array.isArray(s.sos_finish_kinds) ? s.sos_finish_kinds : [];
  const finishLabel = finishKinds.length
    ? finishKinds.slice(0, 6).join(", ")
    : String(s.sos_finish_value || "named");
  host.appendChild(
    _metricRow(
      "Finish kinds (texture)",
      finishLabel,
      "ok",
      s.sos_finish_notes
        ? String(s.sos_finish_notes).slice(0, 160)
        : "House family = finish kind; hotel = area. Vendor pegs attach to parts.",
      finishKinds.length
        ? "Understand → ONM — carry finish in cells; Vendor Links attach texture pegs to parts."
        : "",
      finishKinds.length
        ? { label: doThisPathwayLabel("onm"), id: "onm" }
        : null,
    ),
  );

  // ONM bridge — advisory ②→③ signal (not a sixth scored SOS rung).
  const onmVal = String(s.sos_onm_bridge || "").trim();
  const onmNotes = String(s.sos_onm_notes || "").trim();
  let onmGuidance = "";
  /** @type {{ label: string, id: string }|null} */
  let onmPath = null;
  if (onmVal === "remind" || onmVal === "design" || onmVal === "draft") {
    onmGuidance = "Understand → ONM — author the Open Naming Matrix before compound STEP.";
    onmPath = { label: doThisPathwayLabel("onm"), id: "onm" };
  } else if (onmVal === "filled" && /compound=bound_ref/i.test(onmNotes)) {
    onmGuidance = "Publish so family STEP previews land (Versions), then place RCD².";
    onmPath = { label: doThisPathwayLabel("versions"), id: "versions" };
  } else if (onmVal === "filled" && /compound=bound(?!_ref)/i.test(onmNotes)) {
    onmGuidance = "Understand → RCD — place family STEP (RCD² site instances).";
    onmPath = { label: doThisPathwayLabel("rcd"), id: "rcd" };
  } else if (onmVal === "filled") {
    onmGuidance = "Understand → ONM — bind a compound STEP path (reuse published part STEPs).";
    onmPath = { label: doThisPathwayLabel("onm"), id: "onm" };
  }
  host.appendChild(
    _metricRow(
      "ONM bridge (②→③)",
      onmVal || "named",
      "ok",
      onmNotes
        ? onmNotes.slice(0, 160)
        : "Open Naming Matrix — design X×Y before compound STEP emit. Not a sixth SOS rung.",
      onmGuidance,
      onmPath,
    ),
  );

  // Top reused types — non-metric row, no severity colour.
  if (topTypes.length > 0) {
    const tt = document.createElement("div");
    tt.className = "ea-metrics-top-types";
    tt.setAttribute(
      "style",
      [
        "padding:6px 8px",
        "border:1px solid #2c2f36",
        "border-radius:var(--lux-r-ctl, 4px)",
        "margin-top:6px",
        "background:rgba(22,25,31,0.6)",
        "font-size:var(--lux-fs-xs, 0.8rem)",
        "color:#d2d6dc",
        "line-height:1.5",
      ].join(";"),
    );
    const head = document.createElement("div");
    head.textContent = "Top reused types";
    head.setAttribute(
      "style",
      "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem);text-transform:uppercase;letter-spacing:0.04em;margin-bottom:3px",
    );
    tt.appendChild(head);
    const body = document.createElement("div");
    body.textContent = topTypes.slice(0, 10).join(" · ");
    tt.appendChild(body);
    host.appendChild(tt);
  }
}
