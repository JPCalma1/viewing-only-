/**
 * RCD² terminations as interface contracts.
 *
 * `rcd_site_readiness.js` answers "is this row ready?". This module answers the
 * next engineering question: do the authored rows AGREE with each other? Two
 * site instances of the same family × layout that terminate differently are an
 * interface conflict — the register's Linked-To promise is broken even though
 * every row can be individually "ready".
 *
 * Reads only authored rows. Never invents a rule, a room grid, or a default.
 * PURE: no DOM, no fetch, no bus.
 */

import { isRcdSiteRowReady, terminationOk } from "./rcd_site_readiness.js";

/** Termination fields that form the ceiling/wall/floor interface. */
export const TERMINATION_FIELDS = Object.freeze([
  Object.freeze({ key: "ceiling_rule", label: "ceiling" }),
  Object.freeze({ key: "wall_rule", label: "wall" }),
  Object.freeze({ key: "floor_rule", label: "floor" }),
]);

function txt(v) {
  return String(v == null ? "" : v).trim();
}

function rowKey(row, idx) {
  const family = txt(row?.family_id);
  const layout = txt(row?.layout_key);
  if (family || layout) return `${family || "—"} · ${layout || "—"}`;
  return `row ${idx + 1}`;
}

/**
 * @typedef {object} TerminationIssue
 * @property {"missing"|"na_without_reason"|"no_repetition"|"conflict"} code
 * @property {string} row    Human row key (family · layout).
 * @property {string} field  Termination field label, or "" for row-level issues.
 * @property {string} message Operator-readable statement of the breach.
 */

/**
 * @param {Array<Record<string, unknown>>|null|undefined} rows
 * @returns {{
 *   count: number,
 *   readyCount: number,
 *   issues: TerminationIssue[],
 *   conflictCount: number,
 *   contractsClean: boolean,
 * }}
 */
export function checkTerminationContracts(rows) {
  const list = Array.isArray(rows) ? rows : [];
  /** @type {TerminationIssue[]} */
  const issues = [];

  list.forEach((row, idx) => {
    const key = rowKey(row, idx);
    const notes = txt(row?.notes);
    const rep = Number(txt(row?.repetition_count));
    if (!Number.isFinite(rep) || rep <= 0) {
      issues.push({
        code: "no_repetition",
        row: key,
        field: "",
        message: `${key}: repetition count missing — how many instances take this termination?`,
      });
    }
    for (const field of TERMINATION_FIELDS) {
      const value = txt(row?.[field.key]);
      if (!value) {
        issues.push({
          code: "missing",
          row: key,
          field: field.label,
          message: `${key}: ${field.label} rule missing (or mark na with a reason).`,
        });
      } else if (!terminationOk(value, notes)) {
        issues.push({
          code: "na_without_reason",
          row: key,
          field: field.label,
          message: `${key}: ${field.label} is "${value}" — write the reason in notes.`,
        });
      }
    }
  });

  // Interface agreement: same family × layout must terminate the same way.
  /** @type {Map<string, Map<string, Set<string>>>} */
  const byPair = new Map();
  for (const row of list) {
    const family = txt(row?.family_id);
    const layout = txt(row?.layout_key);
    if (!family || !layout) continue;
    const pair = `${family} · ${layout}`;
    if (!byPair.has(pair)) byPair.set(pair, new Map());
    const fields = byPair.get(pair);
    for (const field of TERMINATION_FIELDS) {
      const value = txt(row?.[field.key]).toLowerCase();
      if (!value) continue;
      if (!fields.has(field.label)) fields.set(field.label, new Set());
      fields.get(field.label).add(value);
    }
  }
  let conflictCount = 0;
  for (const [pair, fields] of byPair) {
    for (const [label, values] of fields) {
      if (values.size > 1) {
        conflictCount += 1;
        issues.push({
          code: "conflict",
          row: pair,
          field: label,
          message: `${pair}: ${label} terminates two ways (${[...values].join(" vs ")}) — one family × layout, one interface.`,
        });
      }
    }
  }

  const readyCount = list.filter((r) => isRcdSiteRowReady(r)).length;
  return {
    count: list.length,
    readyCount,
    issues,
    conflictCount,
    contractsClean: list.length > 0 && issues.length === 0,
  };
}

/**
 * One honest headline for the panel. Empty rows are not a failure — they are
 * "nothing authored yet".
 * @param {ReturnType<typeof checkTerminationContracts>} result
 * @returns {string}
 */
export function formatTerminationContractLine(result) {
  if (!result || !result.count) return "No site-instance rows authored yet — nothing to check.";
  if (result.contractsClean) {
    return `Termination contracts clean — ${result.readyCount}/${result.count} row(s) ready, no conflicts.`;
  }
  const parts = [];
  const gaps = result.issues.length - result.conflictCount;
  if (gaps > 0) parts.push(`${gaps} incomplete rule(s)`);
  if (result.conflictCount > 0) parts.push(`${result.conflictCount} interface conflict(s)`);
  return `Termination contracts: ${parts.join(" · ")} across ${result.count} row(s).`;
}
