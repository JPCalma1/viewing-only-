/**
 * NS-249 (18 §5.6 · 20 §5.2, §9.2): Automated accessibility gate & canvas facts table.
 *
 * Nothing is canvas-only: every fact the canvas paints (`component_key`, `name`,
 * `fff` lens, `reading` state, `where_from` cite) is reachable via an accessible
 * DOM table with keyboard-operable row actions (`Tab` / `Enter`) and lens filters.
 * Also provides the ratcheted `@axe-core/playwright` violation gate (`0` serious
 * or critical violations at 390 px and 1280 px field walks).
 */

import { tr } from "../i18n.js";

export const A11Y_WALK_WIDTHS = Object.freeze([390, 1280]);
export const SERIOUS_AXE_CEILING = 0;

/**
 * Filter canvas facts rows using the same lenses as the 3D canvas (`fff` and `reading`).
 * @param {Array<object>} rows
 * @param {{ fff?: string, reading?: string }} [lens]
 * @returns {Array<object>}
 */
export function filterCanvasFactsRows(rows, lens = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const fffFilter = lens?.fff ? String(lens.fff).trim().toLowerCase() : "all";
  const readingFilter = lens?.reading ? String(lens.reading).trim().toLowerCase() : "all";

  return list.filter((row) => {
    if (!row || typeof row !== "object") return false;
    if (fffFilter && fffFilter !== "all") {
      const rowFff = String(row.fff || "form").trim().toLowerCase();
      if (rowFff !== fffFilter) return false;
    }
    if (readingFilter && readingFilter !== "all") {
      const rowReading = String(row.reading || row.state || "undecided").trim().toLowerCase();
      if (rowReading !== readingFilter) return false;
    }
    return true;
  });
}

/**
 * Render an accessible DOM table exposing every canvas-painted fact for keyboard and
 * screen-reader users (or no-3D fallback).
 *
 * @param {HTMLElement} container
 * @param {Array<object>} rows
 * @param {{ lens?: { fff?: string, reading?: string }, onSelect?: (row: object) => void }} [options]
 * @returns {HTMLTableElement|null}
 */
export function renderCanvasFactsTable(container, rows, options = {}) {
  if (!container || typeof document === "undefined") return null;
  const filtered = filterCanvasFactsRows(rows, options.lens);

  container.innerHTML = "";
  const table = document.createElement("table");
  table.className = "luxon-canvas-facts-table";
  table.dataset.canvasFactsTable = "1";
  table.setAttribute("aria-label", tr("Component"));

  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  const headers = [
    tr("Component"),
    tr("Name"),
    tr("Form"),
    tr("Status"),
    tr("Where from"),
    tr("Action"),
  ];
  for (const label of headers) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = label;
    headerRow.appendChild(th);
  }
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  for (const row of filtered) {
    const key = String(row.component_key || row.key || "").trim();
    if (!key) continue;
    const trEl = document.createElement("tr");
    trEl.dataset.componentKey = key;
    trEl.dataset.fff = String(row.fff || "Form");
    trEl.dataset.reading = String(row.reading || row.state || "undecided");

    const keyTh = document.createElement("th");
    keyTh.scope = "row";
    keyTh.textContent = key;
    trEl.appendChild(keyTh);

    const nameTd = document.createElement("td");
    nameTd.textContent = String(row.name || key);
    trEl.appendChild(nameTd);

    const fffTd = document.createElement("td");
    fffTd.textContent = String(row.fff || "Form");
    trEl.appendChild(fffTd);

    const stateTd = document.createElement("td");
    stateTd.textContent = String(row.reading || row.state || "undecided");
    trEl.appendChild(stateTd);

    const citeTd = document.createElement("td");
    citeTd.textContent = String(row.where_from || row.cite || "—");
    trEl.appendChild(citeTd);

    const actionTd = document.createElement("td");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "luxon-canvas-fact-btn";
    btn.dataset.canvasFactSelect = key;
    btn.textContent = tr("Open");
    btn.setAttribute("aria-label", `${tr("Open")} ${key}`);
    btn.addEventListener("click", () => {
      if (typeof options.onSelect === "function") {
        options.onSelect(row);
      }
    });
    actionTd.appendChild(btn);
    trEl.appendChild(actionTd);

    tbody.appendChild(trEl);
  }

  table.appendChild(tbody);
  container.appendChild(table);
  return table;
}

/**
 * Evaluate axe violations against the ratcheted serious/critical ceiling (0).
 * @param {Array<object>} violations
 * @param {{ ceiling?: number }} [options]
 */
export function evaluateAxeWalkViolations(violations, options = {}) {
  const ceiling = Number.isFinite(options.ceiling) ? Number(options.ceiling) : SERIOUS_AXE_CEILING;
  const list = Array.isArray(violations) ? violations : [];
  const serious = list
    .filter((row) => row && (row.impact === "serious" || row.impact === "critical"))
    .map((row) => ({
      id: String(row.id || "unknown"),
      impact: String(row.impact),
      nodes: Array.isArray(row.nodes) ? row.nodes.length : 0,
    }));
  return {
    ok: serious.length <= ceiling,
    count: serious.length,
    ceiling,
    serious,
  };
}

/**
 * Ratchet assertion helper for Playwright / Vitest walks: throws if any new serious or
 * critical axe violation is present above `ceiling` (default 0).
 *
 * @param {Array<object>} violations
 * @param {{ width?: number, view?: string, ceiling?: number }} [context]
 */
export function assertZeroSeriousAxeViolations(violations, context = {}) {
  const verdict = evaluateAxeWalkViolations(violations, { ceiling: context.ceiling });
  if (!verdict.ok) {
    const scope = [
      context.view ? `view=${context.view}` : "",
      context.width ? `width=${context.width}px` : "",
    ]
      .filter(Boolean)
      .join(" ");
    const ids = verdict.serious.map((v) => `${v.id}(${v.impact}:${v.nodes})`).join(", ");
    throw new Error(
      `NS-249 axe gate failed${scope ? ` [${scope}]` : ""}: ${verdict.count} serious/critical violation(s) > ceiling ${verdict.ceiling}: ${ids}`,
    );
  }
  return verdict;
}
