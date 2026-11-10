/**
 * Hydrate DFMA kernel SOS ladder from readiness rows — ASG signal without
 * waiting for Governance → Metrics to open.
 */

import { extractSosFromReadinessRows } from "./sos_doctrine.js";

/**
 * @param {Array<object>|null|undefined} rows
 * @param {{ patchSosLadder?: (sos: object) => unknown }|null|undefined} [kernel]
 * @returns {ReturnType<typeof extractSosFromReadinessRows>|null}
 */
export function hydrateSosFromReadinessRows(rows, kernel) {
  if (!Array.isArray(rows) || !rows.length) return null;
  const sos = extractSosFromReadinessRows(rows);
  const k =
    kernel ||
    (typeof window !== "undefined" ? window.dfmaKernel : null) ||
    null;
  try {
    k?.patchSosLadder?.(sos);
  } catch {
    /* kernel optional */
  }
  return sos;
}
