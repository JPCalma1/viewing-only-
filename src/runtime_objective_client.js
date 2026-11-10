/**
 * Runtime-objective client — the thin impure shell around `objective.js`.
 *
 * Fetches the published `transformer_readiness_report.json` for the current bid
 * and fuses it into the runtime objective (CER-P0 shape) so the chat envelope
 * can carry a *live* objective the in-app director reasons about (CER-P2/P4).
 *
 * Kept deliberately small and separate from the pure fuser:
 *   • FAIL-OPEN. Any fetch/parse error resolves to `null` — chat never breaks.
 *   • CACHED by URL. The readiness artifact only changes on publish, so we
 *     memoise per URL to avoid refetching on every chat turn; pass
 *     `{ force: true }` to bypass.
 *   • INJECTABLE `fetchImpl` so it unit-tests without a network.
 */
import { computeRuntimeObjective, readinessRowsFromJson } from "./objective.js";
import { hydrateSosFromReadinessRows } from "./sos_hydrate.js";

/** @type {Map<string, object|null>} url -> last fused objective (or null). */
const _cache = new Map();
/** @type {Map<string, Array<object>>} url -> readiness rows (for SOS re-hydrate on cache hit). */
const _rowCache = new Map();

/**
 * Fetch + fuse the runtime objective for a readiness-report JSON URL.
 * Also hydrates the DFMA SOS ladder (ASG) so Next/Gate see rungs without
 * opening Governance → Metrics.
 *
 * @param {string} url                      `transformer_readiness_report.json` URL.
 * @param {object} [opts]
 * @param {typeof fetch} [opts.fetchImpl]   Injectable fetch — defaults to global.
 * @param {boolean} [opts.force]            Skip the per-URL cache.
 * @param {Record<string, number>} [opts.weights]
 * @returns {Promise<object|null>}          runtime_objective_json shape, or null.
 */
export async function fetchRuntimeObjective(url, opts = {}) {
  const key = String(url || "").trim();
  if (!key) return null;
  if (!opts.force && _cache.has(key)) {
    const cachedRows = _rowCache.get(key);
    if (cachedRows?.length) hydrateSosFromReadinessRows(cachedRows);
    return _cache.get(key);
  }

  const doFetch =
    typeof opts.fetchImpl === "function"
      ? opts.fetchImpl
      : typeof fetch === "function"
        ? fetch
        : null;
  if (!doFetch) return null;

  let objective = null;
  try {
    const resp = await doFetch(key, { headers: { Accept: "application/json" } });
    if (resp && (resp.ok === undefined || resp.ok)) {
      const payload = await resp.json();
      const rows = readinessRowsFromJson(payload);
      if (rows.length) {
        objective = computeRuntimeObjective(rows, { weights: opts.weights });
        _rowCache.set(key, rows);
        hydrateSosFromReadinessRows(rows);
      }
    }
  } catch {
    objective = null; // fail-open
  }

  _cache.set(key, objective);
  return objective;
}

/** Clear the per-URL cache (test/teardown hook, and on bid switch). */
export function resetRuntimeObjectiveCache() {
  _cache.clear();
  _rowCache.clear();
}
