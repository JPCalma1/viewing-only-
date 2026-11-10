/**
 * Max-UX upstream strip — Baseline · Parts · Pattern.
 *
 * Absolute product rule: until pattern family is green, this is the highest
 * success path. Mid-ladder CTAs (ONM / Manufacturing / Aggregation) stay gated.
 * Pure helpers + a small mount; consumers wire glance / vacant-chrome pathways.
 */

import {
  SOS_UPSTREAM_ONE_LINER,
  isSosPatternGreen,
} from "./sos_doctrine.js";
import { tr } from "./i18n.js";
import * as eventBus from "./event_bus.js";

/** @typedef {"pass"|"warning"|"fail"|"na"|"unknown"} UpstreamStatus */

/**
 * @type {ReadonlyArray<{
 *   id: string,
 *   label: string,
 *   short: string,
 *   panelId: string,
 * }>}
 */
export const SOS_UPSTREAM_STEPS = Object.freeze([
  Object.freeze({
    id: "baseline",
    label: "Baseline",
    short: "RCD¹ project baseline (tabular + snapshots)",
    panelId: "rcd",
  }),
  Object.freeze({
    id: "parts",
    label: "Parts",
    short: "STEP-backed parts kit (Versions / STEP library)",
    panelId: "versions",
  }),
  Object.freeze({
    id: "pattern",
    label: "Pattern",
    short: "Pattern family (Loop Monitor)",
    panelId: "loop_monitor",
  }),
]);

/**
 * Full SOS after Pattern green — muted mid/downstream chips in the glance.
 * Pre-green glance stays Baseline · Parts · Pattern only.
 * @type {ReadonlyArray<{ id: string, label: string, short: string, panelId: string, rungKey?: string }>}
 */
export const SOS_FULL_LADDER_STEPS = Object.freeze([
  Object.freeze({
    id: "parts",
    label: "① Parts",
    short: "STEP-backed parts",
    panelId: "versions",
    rungKey: "parts",
  }),
  Object.freeze({
    id: "pattern",
    label: "② Pattern",
    short: "Pattern family",
    panelId: "loop_monitor",
    rungKey: "pattern_family",
  }),
  Object.freeze({
    id: "onm",
    label: "★ ONM",
    short: "Aggregation plan",
    panelId: "onm",
  }),
  Object.freeze({
    id: "compound",
    label: "③ Compound",
    short: "Compound STEP family",
    panelId: "onm",
    rungKey: "compound_step",
  }),
  Object.freeze({
    id: "sites",
    label: "④ Sites",
    short: "RCD² site instances",
    panelId: "rcd",
    rungKey: "rcd_site_instances",
  }),
  Object.freeze({
    id: "prod",
    label: "⑤ Prod",
    short: "Platform Command / STEP Decisions / POs",
    panelId: "manufacturing",
    rungKey: "production",
  }),
]);

const STYLE_ID = "luxon-sos-upstream-strip-styles";

/**
 * @param {{ status?: string, value?: string }|null|undefined} row
 * @returns {UpstreamStatus}
 */
export function statusFromSosRung(row) {
  if (!row || typeof row !== "object") return "na";
  const st = String(row.status || "").trim().toLowerCase();
  const val = String(row.value || "").trim().toLowerCase();
  if (!st || st === "unknown") return "unknown";
  if (st === "pass" && val === "na") return "na";
  if (st === "pass" || st === "warning" || st === "fail" || st === "na") {
    return /** @type {UpstreamStatus} */ (st);
  }
  return "unknown";
}

/**
 * Baseline from RCD descriptor (present / approval). Soft signal — missing
 * opts.rcd → unknown (chip still shown; does not invent a baseline).
 * @param {{ present?: boolean, approvalStatus?: string, status?: string, version?: string }|null|undefined} rcd
 * @returns {UpstreamStatus}
 */
export function statusFromRcdBaseline(rcd) {
  if (!rcd || typeof rcd !== "object") return "unknown";
  const present = Boolean(rcd.present);
  const st = String(rcd.approvalStatus || rcd.status || "")
    .trim()
    .toLowerCase();
  if (!present && !st && !String(rcd.version || "").trim()) return "na";
  if (st === "approved") return "pass";
  if (st === "superseded" || st === "rejected") return "fail";
  if (present || st === "draft") return "warning";
  return "unknown";
}

/**
 * @param {{
 *   sosLadder?: { rungs?: Record<string, {status?: string, value?: string}> }|null,
 *   rcd?: { present?: boolean, approvalStatus?: string, status?: string, version?: string }|null,
 * }} [opts]
 * @returns {{
 *   steps: Array<{ id: string, label: string, short: string, panelId: string, status: UpstreamStatus }>,
 *   complete: boolean,
 *   current: { id: string, label: string, short: string, panelId: string, status: UpstreamStatus }|null,
 *   line: string,
 *   oneLiner: string,
 * }}
 */
export function deriveSosUpstreamProgress(opts = {}) {
  const rungs =
    opts.sosLadder && typeof opts.sosLadder === "object"
      ? opts.sosLadder.rungs
      : null;
  const byId = {
    baseline: statusFromRcdBaseline(opts.rcd),
    parts: statusFromSosRung(rungs?.parts),
    pattern: statusFromSosRung(rungs?.pattern_family),
  };
  const steps = SOS_UPSTREAM_STEPS.map((s) => ({
    ...s,
    status: byId[s.id] || "unknown",
  }));
  const complete = isSosPatternGreen(opts.sosLadder);
  const current =
    steps.find((s) => s.status !== "pass" && s.status !== "unknown") ||
    steps.find((s) => s.status !== "pass") ||
    null;
  const done = steps.filter((s) => s.status === "pass").length;
  return {
    steps,
    complete,
    current,
    line: `Upstream ${done}/3 · Baseline · Parts · Pattern`,
    oneLiner: SOS_UPSTREAM_ONE_LINER,
  };
}

/**
 * Mid-ladder panel ids that must not be primary CTAs until pattern green.
 * @param {string} panelId
 * @returns {boolean}
 */
export function isMidLadderPanel(panelId) {
  return ["onm", "manufacturing", "step_decisions", "procurement", "outputs"].includes(
    String(panelId || "").trim(),
  );
}

/**
 * Resolve a pathway for empty states: mid-ladder → Loop Monitor until green.
 * @param {string} panelId
 * @param {boolean} patternGreen
 * @returns {{ id: string, gated: boolean }}
 */
export function resolveUpstreamPathway(panelId, patternGreen) {
  const id = String(panelId || "").trim();
  if (!patternGreen && isMidLadderPanel(id)) {
    return { id: "loop_monitor", gated: true };
  }
  return { id, gated: false };
}

function ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `.sos-upstream-strip,.sos-full-ladder{display:flex;flex-wrap:wrap;gap:6px;align-items:center;flex:1 1 100%;margin:0 0 4px}.sos-full-ladder{gap:5px;margin:2px 0 0}.sos-upstream-strip__title,.sos-full-ladder__title{font-size:var(--lux-fs-xs,0.8rem);text-transform:uppercase;letter-spacing:.05em;color:#7a818c;margin-right:2px}.sos-upstream-hint{flex:1 1 100%;font-size:var(--lux-fs-xs,0.8rem);color:#7a818c;margin:0}`;
  doc.head.appendChild(style);
}

function openPanel(id) {
  try {
    eventBus.publish?.("request:open_panel", { id });
  } catch {
    /* best-effort */
  }
}

/**
 * Mount the 3-step max-UX strip into `parent` (usually the metrics glance).
 * @param {HTMLElement} parent
 * @param {{
 *   sosLadder?: object|null,
 *   rcd?: object|null,
 *   document?: Document,
 *   showHint?: boolean,
 * }} [opts]
 * @returns {HTMLElement|null}
 */
export function mountSosUpstreamStrip(parent, opts = {}) {
  if (!parent) return null;
  const doc = opts.document || parent.ownerDocument || document;
  ensureStyles(doc);
  const progress = deriveSosUpstreamProgress({
    sosLadder: opts.sosLadder,
    rcd: opts.rcd,
  });

  const strip = doc.createElement("div");
  strip.className = "sos-upstream-strip";
  strip.dataset.sosUpstreamStrip = "1";
  strip.setAttribute("aria-label", tr("Upstream path — Baseline · Parts · Pattern"));

  const title = doc.createElement("span");
  title.className = "sos-upstream-strip__title";
  title.textContent = tr("First path");
  strip.appendChild(title);

  for (const step of progress.steps) {
    const chip = doc.createElement("button");
    chip.type = "button";
    chip.setAttribute("class", "luxon-pill");
    chip.dataset.status = step.status;
    chip.dataset.upstream = step.id;
    if (progress.current?.id === step.id) chip.dataset.current = "1";
    chip.textContent = step.label;
    chip.title = `${tr(step.label)} — ${tr(step.short)}\n${tr("Open")}: ${step.panelId}`;
    chip.addEventListener("click", () => openPanel(step.panelId));
    strip.appendChild(chip);
  }

  if (opts.showHint !== false && !progress.complete) {
    const hint = doc.createElement("p");
    hint.className = "sos-upstream-hint";
    hint.dataset.sosUpstreamHint = "1";
    hint.textContent = tr(progress.oneLiner);
    strip.appendChild(hint);
  }

  parent.appendChild(strip);
  return strip;
}

/**
 * Append a pathway button that hard-gates mid-ladder until pattern green.
 * When gated, routes to Loop Monitor and labels the finish-pattern next.
 * @param {HTMLElement} parent
 * @param {{
 *   panelId: string,
 *   label: string,
 *   patternGreen: boolean,
 *   pathwayButton: (label: string, path: {id: string}, opts?: object) => HTMLElement,
 *   gatedLabel?: string,
 *   next?: boolean,
 *   primary?: boolean,
 * }} opts
 * @returns {boolean} true when a button was appended
 */
export function appendUpstreamSafePathway(parent, opts) {
  if (!parent || typeof opts.pathwayButton !== "function") return false;
  const resolved = resolveUpstreamPathway(opts.panelId, Boolean(opts.patternGreen));
  const label =
    resolved.gated
      ? opts.gatedLabel || tr("Finish pattern first → Loop Monitor")
      : opts.label;
  const btnOpts = {};
  if (opts.next) btnOpts.next = true;
  if (opts.primary) btnOpts.primary = true;
  parent.appendChild(opts.pathwayButton(label, { id: resolved.id }, btnOpts));
  return true;
}

/**
 * Full SOS chip row after Pattern green — every rung visible; mid chips muted.
 * @param {HTMLElement} parent
 * @param {{
 *   document?: Document,
 *   sosLadder?: { rungs?: Record<string, {status?: string, value?: string}> }|null,
 *   currentId?: string|null,
 * }} [opts]
 * @returns {HTMLElement|null}
 */
export function mountSosFullLadderStrip(parent, opts = {}) {
  if (!parent) return null;
  const doc = opts.document || parent.ownerDocument || document;
  ensureStyles(doc);
  const rungs =
    opts.sosLadder && typeof opts.sosLadder === "object" ? opts.sosLadder.rungs : null;
  const currentId = String(opts.currentId || "").trim();

  const strip = doc.createElement("div");
  strip.className = "sos-full-ladder";
  strip.dataset.sosFullLadder = "1";
  const title = doc.createElement("span");
  title.className = "sos-full-ladder__title";
  title.textContent = tr("Full SOS");
  strip.appendChild(title);

  for (const step of SOS_FULL_LADDER_STEPS) {
    const chip = doc.createElement("button");
    chip.type = "button";
    chip.setAttribute("class", "luxon-pill");
    chip.dataset.sosFullChip = step.id;
    const status = step.rungKey
      ? statusFromSosRung(rungs?.[step.rungKey])
      : "unknown";
    chip.dataset.status = status;
    if (["onm", "compound", "sites", "prod"].includes(step.id)) {
      chip.dataset.mid = "1";
    }
    if (currentId && (currentId === step.rungKey || currentId === step.id)) {
      chip.dataset.current = "1";
    }
    chip.textContent = step.label;
    chip.title = tr(step.short);
    chip.addEventListener("click", () => {
      try {
        eventBus.publish("request:open_panel", {
          id: step.panelId,
          source: "sos_full_ladder",
        });
      } catch {
        /* best-effort */
      }
    });
    strip.appendChild(chip);
  }
  parent.appendChild(strip);
  return strip;
}
