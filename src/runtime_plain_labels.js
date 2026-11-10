/**
 * Plain-language labels for always-visible runtime / SOS chrome.
 * Keeps jargon (gate ids, band tokens) honest while making glance copy
 * readable for operators who are not DFMA-fluent. No scoring — labels only.
 */

import { COLD_GPS_LINE } from "./product_chrome.js";

/** @type {Readonly<Record<string, string>>} */
const GATE_PLAIN = Object.freeze({
  step: "STEP sign-off",
  boq: "BOQ scope",
  weld: "weld clearance",
  clash: "clash clearance",
  vendor: "vendor links",
  mapping: "component mapping",
  po: "purchase order",
  rcd: "RCD placement",
  onm: "ONM cells",
  parts: "parts bank",
  factory: "factory readiness",
});

/**
 * Map a machine band token to operator English.
 * Accepts both objective bands (pass/warning/fail) and loop colors (green/amber/red).
 * @param {string|null|undefined} band
 * @returns {string}
 */
export function plainBand(band) {
  switch (String(band || "").trim().toLowerCase()) {
    case "pass":
    case "go":
    case "green":
    case "ok":
      return "on track";
    case "warning":
    case "amber":
    case "hold":
      return "needs attention";
    case "fail":
    case "no-go":
    case "nogo":
    case "red":
      return "blocked";
    case "na":
    case "unknown":
    case "":
      return "no score yet";
    default:
      return String(band).trim();
  }
}

/**
 * Normalize loop Monitor color bands to the same tokens as the header Obj pill.
 * @param {string|null|undefined} band
 * @returns {"pass"|"warning"|"fail"|"na"}
 */
export function normalizeObjectiveBand(band) {
  switch (String(band || "").trim().toLowerCase()) {
    case "pass":
    case "go":
    case "green":
    case "ok":
      return "pass";
    case "warning":
    case "amber":
    case "hold":
      return "warning";
    case "fail":
    case "no-go":
    case "nogo":
    case "red":
      return "fail";
    default:
      return "na";
  }
}

/**
 * Expand a short gate id used in objective topDeltas.
 * Unknown gates stay literal (server is authority).
 * @param {string|null|undefined} gate
 * @returns {string}
 */
export function plainGateToken(gate) {
  const g = String(gate || "").trim();
  if (!g) return "";
  const key = g.toLowerCase();
  return GATE_PLAIN[key] || g;
}

/**
 * Human status word for SOS chip tooltips (never invents pass).
 * @param {string|null|undefined} status
 * @returns {string}
 */
export function plainSosStatus(status) {
  switch (String(status || "").trim().toLowerCase()) {
    case "pass":
      return "pass";
    case "warning":
      return "needs attention";
    case "fail":
      return "blocked";
    case "na":
      return "no evidence";
    default:
      return "unknown";
  }
}

/**
 * Reuse KPI glance hint — target ≥4.0 matches classifyReuseRatio / readiness.
 * @param {number|null|undefined} ratio
 * @returns {string}
 */
export function reuseTargetHint(ratio) {
  if (ratio == null || !Number.isFinite(Number(ratio))) return "reuse —";
  const n = Number(ratio);
  const base = `reuse ${n.toFixed(2)}`;
  if (n >= 4) return `${base} (at target)`;
  if (n >= 2) return `${base} (below 4.0 target)`;
  return `${base} (well below 4.0)`;
}

/**
 * Drawer pathway button label for a panel id.
 * @param {string|null|undefined} panelId
 * @returns {string}
 */
export function pathwayLabelForPanelId(panelId) {
  switch (String(panelId || "").trim()) {
    case "versions":
      return "Open Versions →";
    case "onm":
      return "Open ONM →";
    case "rcd":
      return "Open RCD →";
    case "components":
      return "Open STEP library →";
    case "decision_space":
      return "Open Decision Space →";
    case "loop_monitor":
      return "Open Loop Monitor →";
    case "ea":
      return "Release sign-off (founder) →";
    case "chat":
      return "Open Chat →";
    case "help":
      return "Open Help →";
    case "bid_upload":
      return "Add files →";
    case "outputs":
      return "Open Outputs →";
    case "procurement":
      return "Open Purchase Orders →";
    case "vendor_catalog":
      return "Open Vendors →";
    case "vendor_self_register":
      return "Register as vendor →";
    case "vendor_links":
      return "Open Vendor Links →";
    case "deliverables":
      return "Open Deliverables →";
    case "withdraw":
      return "Open Withdraw — Approve →";
    case "manufacturing":
      return "Clear FFF WIP on Platform Command →";
    case "live_board":
      return "Open Live board →";
    case "factories":
      return "Open Factories →";
    // FE-014: Docs fell through to "Open Bid Review →", so Platform Command
    // said "Do this: Open Bid Review" while pointing at an empty Docs.
    case "docs":
      return "Open Document Control →";
    case "files":
      return "Open Files →";
    case "platform_command":
      return "Open Platform Command →";
    default:
      return "Open the next panel →";
  }
}

/**
 * Primary blocker CTA — same wording on Loop Monitor, Metrics, Issue readiness.
 * @param {string|null|undefined} panelId
 * @returns {string}
 */
export function doThisPathwayLabel(panelId) {
  return `Do this: ${pathwayLabelForPanelId(panelId)}`;
}

/** Visible tag on the yellow GPS button. */
export const WHATS_NEXT_TAG = "What's next";

/**
 * Operator action line for the GPS (no board jargon, no twin prefix).
 * @param {{
 *   state?: string,
 *   label?: string,
 *   shortLine?: string,
 *   pathway?: { id?: string }|null,
 * }|null|undefined} waiting
 * @returns {string}
 */
export function whatsNextActionLine(waiting) {
  if (!waiting || waiting.state === "quiet") return "";
  if (waiting.signal === "open_bid") {
    return String(waiting.label || COLD_GPS_LINE).trim();
  }
  if (
    waiting.signal === "formations_ask" ||
    waiting.signal === "climb_focus" ||
    /^Ask:/i.test(String(waiting.label || ""))
  ) {
    return String(waiting.label || "").trim();
  }
  const path = waiting.pathway?.id
    ? pathwayLabelForPanelId(waiting.pathway.id)
    : "";
  const pathCore = path.replace(/\s*→\s*$/, "").trim();
  const label = String(waiting.label || "").trim();
  let raw = String(waiting.shortLine || label || "").trim();
  raw = raw
    .replace(/^Step 3 · Platform Command\s*[—–-]\s*/i, "")
    .replace(/^Clear Do this #1:\s*/i, "")
    .replace(/^Next\s*\(SOS\):\s*/i, "")
    .replace(/^Next:\s*/i, "")
    .replace(/^Suggested next:\s*/i, "");
  const action =
    label && !/^step 3/i.test(label) && !/^clear do this #1/i.test(label)
      ? label
      : raw;
  if (!action) return path;
  if (pathCore && !action.toLowerCase().includes(pathCore.toLowerCase())) {
    return `${action} — ${path}`;
  }
  return action;
}

/**
 * Soften SOS planner titles for the waiting chip (keep rung meaning).
 * @param {string} title
 * @returns {string}
 */
export function plainSosTitle(title) {
  const t = String(title || "").trim();
  if (!t) return "";
  // Climb progress line → keep the "next …" clause for waiting chrome.
  const climbNext = t.match(/^SOS\s+climb\s+\d+\/\d+\s*[·•-]\s*next\s+(.+)$/i);
  if (climbNext) return climbNext[1].trim();
  // "Review SOS ③ Compound STEP" → keep; strip redundant "Review SOS" noise only when duplicated.
  return t.replace(/^Review\s+SOS\s+/i, "SOS ").replace(/^SOS\s+SOS\s+/i, "SOS ");
}
