/**
 * Recursive runtime loop client — the thin impure shell around the gateway's
 * `POST /v1/runtime/next-step` (RL-1). It posts the current posture (readiness
 * rows) *or* a bid `key_prefix` (RL-1.b, server loads), plus the steps steered
 * this session, and returns the loop state: the current objective + the ranked
 * remaining next-best steps.
 *
 * Doctrine (mirrors `runtime_objective_client.js`):
 *   • ADVISORY + FAIL-OPEN. Any fetch/parse error resolves to `null` — the
 *     driver seat hides rather than breaking the viewer.
 *   • INJECTABLE `fetchImpl` so it unit-tests without a network.
 *   • STATELESS. The caller owns the `completedStepIds` history; posting again
 *     with the just-accepted step appended is the recursion.
 */
const NEXT_STEP_PATH = "/v1/runtime/next-step";

/**
 * Fetch one turn of the recursive loop.
 *
 * @param {object} opts
 * @param {string} [opts.baseUrl]              Gateway origin (default same-origin).
 * @param {string} [opts.token]                Bearer token.
 * @param {Array<object>} [opts.readinessRows] Posted posture; omit to use keyPrefix.
 * @param {string} [opts.keyPrefix]            Bid prefix for server-side load (RL-1.b).
 * @param {string[]} [opts.completedStepIds]   Steps already steered this session.
 * @param {number} [opts.reuseRatioTarget]
 * @param {typeof fetch} [opts.fetchImpl]      Injectable fetch — defaults to global.
 * @returns {Promise<object|null>}             loop_state_to_dict shape, or null.
 */
export async function fetchNextStep(opts = {}) {
  const doFetch =
    typeof opts.fetchImpl === "function"
      ? opts.fetchImpl
      : typeof fetch === "function"
        ? fetch
        : null;
  if (!doFetch) return null;

  const body = {
    completed_step_ids: Array.isArray(opts.completedStepIds)
      ? opts.completedStepIds.map(String)
      : [],
  };
  if (Array.isArray(opts.readinessRows)) body.readiness_rows = opts.readinessRows;
  if (opts.keyPrefix) body.key_prefix = String(opts.keyPrefix);
  if (opts.reuseRatioTarget != null) body.reuse_ratio_target = Number(opts.reuseRatioTarget);

  const headers = { "Content-Type": "application/json", Accept: "application/json" };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;

  try {
    const url = `${String(opts.baseUrl || "").replace(/\/$/, "")}${NEXT_STEP_PATH}`;
    const resp = await doFetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    if (!resp || (resp.ok !== undefined && !resp.ok)) return null;
    return await resp.json();
  } catch {
    return null; // fail-open
  }
}
