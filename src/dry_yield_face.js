/**
 * Authored rows-with-values, or the sum of authored by_engine counts.
 * #203 reports omit the top-level total. Never vacuum.
 */

export function rowsWithValues(yld) {
  const body = yld && typeof yld === "object" ? yld : {};
  const raw = body.rows_with_values;
  if (raw !== true && raw !== false) {
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  const by = body.rows_with_values_by_engine;
  if (!by || typeof by !== "object") return null;
  let total = 0;
  let seen = false;
  for (const v of Object.values(by)) {
    const x = Number(v);
    if (!Number.isFinite(x)) continue;
    total += x;
    seen = true;
  }
  return seen ? total : null;
}

export default { rowsWithValues };
