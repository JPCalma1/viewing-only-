/**
 * RCD² row readiness — mirrors cad_pipeline.intelligence.rcd_site_instances
 * so the viewer can show Ready X/Y without inventing grids.
 */

/**
 * @param {string} value
 * @param {string} notes
 * @returns {boolean}
 */
export function terminationOk(value, notes) {
  const v = String(value || "")
    .trim()
    .toLowerCase();
  if (!v) return false;
  if (v === "na" || v === "n/a" || v === "none" || v === "-") {
    return Boolean(String(notes || "").trim());
  }
  return true;
}

/**
 * Ready = family or layout + repetition > 0 + ceiling/wall/floor (or na+notes).
 * @param {Record<string, unknown>|null|undefined} row
 * @returns {boolean}
 */
export function isRcdSiteRowReady(row) {
  if (!row || typeof row !== "object") return false;
  const family = String(row.family_id || "").trim();
  const layout = String(row.layout_key || "").trim();
  if (!family && !layout) return false;
  const rep = String(row.repetition_count || "").trim();
  if (!rep) return false;
  const n = Number(rep);
  if (!Number.isFinite(n) || n <= 0) return false;
  const notes = String(row.notes || "");
  return (
    terminationOk(String(row.ceiling_rule || ""), notes) &&
    terminationOk(String(row.wall_rule || ""), notes) &&
    terminationOk(String(row.floor_rule || ""), notes)
  );
}

/**
 * @param {Array<Record<string, unknown>>|null|undefined} rows
 * @returns {{ count: number, readyCount: number, ready: boolean }}
 */
export function summarizeRcdSiteRows(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const readyCount = list.filter((r) => isRcdSiteRowReady(r)).length;
  return {
    count: list.length,
    readyCount,
    ready: list.length > 0 && readyCount === list.length,
  };
}
