/**
 * EA-panel gateway calls — TARGET_STATE P11 T2.
 * Split so the frozen panel does not grow.
 */

import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";

export async function _postPromoteToFabrication(keyPrefix, notes = "") {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) throw new Error("Gateway not configured.");
  const clean = String(keyPrefix || "").replace(/^\/+|\/+$/g, "");
  const url =
    auth.gatewayUrl.replace(/\/+$/, "") +
    `/v1/bids/${encodeURIComponent(clean)}/promote-to-fabrication`;
  const r = await fetchWithDeadline(url, {
    method: "POST",
    mode: "cors",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: auth.authorization,
    },
    body: JSON.stringify({ notes: String(notes || "").slice(0, 2000), dry_run: false }),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

export async function _postProposalsApplyDryRun(project, bid) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) throw new Error("Gateway not configured.");
  const p = String(project || "").trim();
  const b = String(bid || "").trim();
  if (!p || !b) throw new Error("Open a published bid before dry-run apply.");
  const url =
    auth.gatewayUrl.replace(/\/+$/, "") +
    `/v1/projects/${encodeURIComponent(p)}/bids/${encodeURIComponent(b)}/proposals/apply`;
  const r = await fetchWithDeadline(url, {
    method: "POST",
    mode: "cors",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: auth.authorization,
    },
    body: JSON.stringify({ dry_run: true }),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

/**
 * S11-5 — load the last 50 decisions for ``(project, bid)``.
 *
 * Returns ``{decisions: [], error: <message>}`` on failure so the
 * History lane can render an unobtrusive error state. The gateway
 * endpoint returns up to 50 rows merged from proposals_audit.jsonl,
 * step_review_queue.csv, deliverables_audit.jsonl, and
 * decision_events.jsonl.
 */
export async function _getRecentDecisions(project, bid, limit = 50) {
  const p = String(project || "").trim();
  const b = String(bid || "").trim();
  if (!p || !b) return { decisions: [], error: "" };
  try {
    const auth = await resolveGatewayAuth();
    if (!auth.configured) return { decisions: [], error: "" };
    const url =
      auth.gatewayUrl.replace(/\/+$/, "") +
      `/v1/projects/${encodeURIComponent(p)}/bids/${encodeURIComponent(b)}/decisions/recent` +
      `?limit=${encodeURIComponent(String(Math.max(1, Math.min(50, limit | 0 || 50))))}`;
    const r = await fetchWithDeadline(url, {
      method: "GET",
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!r.ok) {
      return { decisions: [], error: `HTTP ${r.status}` };
    }
    const j = await r.json();
    return {
      decisions: Array.isArray(j?.decisions) ? j.decisions : [],
      error: "",
    };
  } catch (e) {
    return { decisions: [], error: String(e?.message || e || "fetch failed") };
  }
}

/**
 * S11-6 — load the Governance panel's live (crystallization) metrics snapshot.
 *
 * Returns ``{ snapshot: null, error: "..." }`` on any failure so the
 * Metrics lane can render an error row without an extra code path.
 * The gateway endpoint itself is fail-open, so a 2xx with the
 * default-zero snapshot is the normal "no decisions yet" signal.
 */
export async function _getCrystallizationMetrics(keyPrefix) {
  const prefix = String(keyPrefix || "").trim();
  if (!prefix) return { snapshot: null, error: "" };
  try {
    const auth = await resolveGatewayAuth();
    if (!auth.configured) return { snapshot: null, error: "" };
    const params = new URLSearchParams({ prefix });
    const url =
      auth.gatewayUrl.replace(/\/+$/, "") +
      "/v1/proposals/metrics?" +
      params.toString();
    const r = await fetchWithDeadline(url, {
      method: "GET",
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!r.ok) {
      return { snapshot: null, error: `HTTP ${r.status}` };
    }
    const j = await r.json();
    return { snapshot: j && typeof j === "object" ? j : null, error: "" };
  } catch (e) {
    return { snapshot: null, error: String(e?.message || e || "fetch failed") };
  }
}

/**
 * S11-4 — load vendor + pgvector-recall context for one proposal.
 *
 * Returns ``{vendor: null, recall: []}`` on any error (gateway not
 * configured, network failure, non-2xx response) so the caller can
 * safely render the result without an extra error path. The gateway
 * endpoint itself is fail-open, so a 2xx with empty data is the
 * normal "no context yet" signal.
 */
export async function _getProposalContext({
  keyPrefix,
  ruleId,
  targetCsv,
  targetColumn,
  targetRowKey,
  newValue,
  topK = 3,
}) {
  try {
    const auth = await resolveGatewayAuth();
    if (!auth.configured) return { vendor: null, recall: [] };
    const params = new URLSearchParams({
      prefix: String(keyPrefix || ""),
      target_csv: String(targetCsv || ""),
      target_row_key: String(targetRowKey || ""),
      rule_id: String(ruleId || ""),
      target_column: String(targetColumn || ""),
      new_value: String(newValue || ""),
      top_k: String(topK | 0 || 3),
    });
    const url =
      auth.gatewayUrl.replace(/\/+$/, "") +
      "/v1/proposals/context?" +
      params.toString();
    const r = await fetchWithDeadline(url, {
      method: "GET",
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    if (!r.ok) return { vendor: null, recall: [] };
    const j = await r.json();
    return {
      vendor: j && typeof j === "object" ? j.vendor ?? null : null,
      recall: j && Array.isArray(j.recall) ? j.recall : [],
    };
  } catch {
    return { vendor: null, recall: [] };
  }
}

export async function _postProposalDecision(payload) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) throw new Error("Gateway not configured.");
  const url = auth.gatewayUrl.replace(/\/+$/, "") + "/v1/proposals/decision";
  const r = await fetchWithDeadline(url, {
    method: "POST",
    mode: "cors",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: auth.authorization,
    },
    body: JSON.stringify(payload),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}
