/**
 * SOS climb — autocomplete walks ①→⑤ (first fail, then warning).
 * Shared by waiting-on chrome, SOS strip, planner tests, and ops doctrine.
 */

import { SOS_LADDER } from "./sos_doctrine.js";
import { SOS_ASG_PATHWAY } from "./sos_menu_map.js";
import { pathwayLabelForPanelId } from "./runtime_plain_labels.js";

/**
 * First failing / warning rung (fail wins over later warning).
 * @param {Record<string, {status?: string, notes?: string}>|null|undefined} rungs
 * @returns {{ id: string, label: string, status: string }|null}
 */
export function firstActionableSosRung(rungs) {
  if (!rungs || typeof rungs !== "object") return null;
  for (const want of ["fail", "warning"]) {
    for (let i = 0; i < SOS_LADDER.length; i++) {
      const step = SOS_LADDER[i];
      const row = rungs[step.id];
      if (!row) continue;
      const st = String(row.status || row.state || "").trim().toLowerCase();
      if (st === want) {
        return {
          id: step.id,
          label: `${i + 1}· ${step.label}`,
          status: st,
        };
      }
    }
  }
  return null;
}

/**
 * Drawer pathway for an SOS rung id (matches next_action SOS_RUNG_ROUTING).
 * After Open, SOS ① Parts is STEP library — Versions is only Process/Open.
 * @param {string} rungId
 * @param {{ bidOpened?: boolean }} [opts]
 * @returns {{ id: string, label: string }}
 */
export function pathwayForSosRungId(rungId, opts = {}) {
  const key = String(rungId || "").trim();
  // Unknown rung stays upstream (Loop Monitor) — never default to ONM.
  let id = SOS_ASG_PATHWAY[key] || "loop_monitor";
  if (key === "parts" && opts.bidOpened) id = "components";
  return { id, label: pathwayLabelForPanelId(id) };
}

/**
 * @param {object|null|undefined} sosLadder
 * @param {{ bidOpened?: boolean }} [opts]
 * @returns {{
 *   pass: number,
 *   total: number,
 *   complete: boolean,
 *   blocked: boolean,
 *   current: { id: string, label: string, status: string }|null,
 *   pathway: { id: string, label: string }|null,
 *   climbLine: string,
 *   suggestedTitle: string,
 * }}
 */
export function sosClimbProgress(sosLadder, opts = {}) {
  const total = SOS_LADDER.length;
  const rungs =
    sosLadder &&
    typeof sosLadder === "object" &&
    sosLadder.rungs &&
    typeof sosLadder.rungs === "object"
      ? sosLadder.rungs
      : {};
  let pass = 0;
  for (const step of SOS_LADDER) {
    const st = String(rungs[step.id]?.status || rungs[step.id]?.state || "")
      .trim()
      .toLowerCase();
    if (st === "pass") pass += 1;
  }
  const status = String(sosLadder?.status || "")
    .trim()
    .toLowerCase();
  const current = firstActionableSosRung(rungs);
  const blocked = Boolean(current) || status === "fail" || status === "warning";
  const complete =
    !blocked &&
    pass === total &&
    (status === "pass" || status === "go" || !status || status === "unknown");
  const pathway = current ? pathwayForSosRungId(current.id, opts) : null;
  const climbLine = complete
    ? `SOS climb ${pass}/${total} · complete`
    : current
      ? `SOS climb ${pass}/${total} · next ${current.label}`
      : blocked
        ? `SOS climb ${pass}/${total} · needs attention`
        : Object.keys(rungs).length
          ? `SOS climb ${pass}/${total}`
          : "SOS climb — no evidence yet";
  const suggestedTitle = current
    ? `SOS ${current.label}`
    : blocked
      ? `SOS ladder (${status || "blocked"})`
      : "";
  return {
    pass,
    total,
    complete,
    blocked,
    current,
    pathway,
    climbLine,
    suggestedTitle,
  };
}

/**
 * Ordered climb targets for each SOS rung (panel autocomplete targets).
 * @returns {ReadonlyArray<{ id: string, index: number, label: string, panelId: string }>}
 */
export function sosClimbTargets() {
  return SOS_LADDER.map((step, i) => ({
    id: step.id,
    index: i + 1,
    label: step.label,
    panelId: pathwayForSosRungId(step.id).id,
  }));
}
