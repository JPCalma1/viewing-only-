/**
 * LLM context summaries — best-effort one-line aggregates fetched from a
 * publish run's CSV/JSON artifacts and folded into the chat system prompt.
 *
 * Extracted verbatim from llm_panel.js (which is frozen at its line budget)
 * so the chat panel can grow an operating-layer without breaching the
 * god-file ceiling. Pure functions: each takes a URL, returns a short string,
 * and never throws — a failed fetch yields "" and the model is simply told
 * the summary is missing. No DOM, so they unit-test trivially.
 */

import { fetchWithDeadline } from "./fetch_deadline.js";

/**
 * Try to fetch and summarise the transformer readiness JSON for the prompt
 * context. Returns a short string or "" on failure (graceful).
 * @param {string} url
 */
export async function fetchReadinessSummary(url) {
  try {
    const r = await fetchWithDeadline(url, { mode: "cors", cache: "no-store" });
    if (!r.ok) return "";
    const data = await r.json();
    const tier = data?.run_status || data?.run?.status || "unknown";
    const failing = Array.isArray(data?.gates_failing) ? data.gates_failing.length : 0;
    const warnings = Array.isArray(data?.gates_warning) ? data.gates_warning.length : 0;
    return `tier=${tier}, failing=${failing}, warnings=${warnings}`;
  } catch {
    return "";
  }
}

/**
 * Try to fetch pdf_boq_proposals.csv and return a one-line aggregate.
 * @param {string} url
 */
export async function fetchProposalSummary(url) {
  try {
    const r = await fetchWithDeadline(url, { mode: "cors", cache: "no-store" });
    if (!r.ok) return "";
    const text = await r.text();
    const lines = text.split(/\r?\n/).filter(Boolean);
    if (lines.length <= 1) return "0 proposals";
    const header = lines[0].split(",").map((s) => s.trim().replace(/^"|"$/g, ""));
    const idxStatus = header.indexOf("review_status");
    const idxMatch = header.indexOf("matches_existing_boq");
    let total = 0;
    let matched = 0;
    let unmatched = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",");
      total += 1;
      if (idxMatch >= 0 && (cols[idxMatch] || "").trim().toLowerCase() === "true") {
        matched += 1;
      } else if (idxStatus >= 0 && (cols[idxStatus] || "").trim() === "needs_human") {
        unmatched += 1;
      }
    }
    return `${total} proposals (matched=${matched}, needs_human=${unmatched})`;
  } catch {
    return "";
  }
}

/**
 * Aggregate scope_review_queue.csv for LLM context (L3 triage).
 * @param {string} url
 */
export async function fetchScopeReviewSummary(url) {
  try {
    const r = await fetchWithDeadline(url, { mode: "cors", cache: "no-store" });
    if (!r.ok) return "";
    const text = await r.text();
    const lines = text.split(/\r?\n/).filter(Boolean);
    if (lines.length <= 1) return "0 primary candidates";
    const header = lines[0].split(",").map((s) => s.trim().replace(/^"|"$/g, ""));
    const idxFlags = header.indexOf("review_flags");
    let total = 0;
    let unmatched = 0;
    let lowConf = 0;
    for (let i = 1; i < lines.length; i++) {
      total += 1;
      const cols = lines[i].split(",");
      const flags = idxFlags >= 0 ? (cols[idxFlags] || "") : "";
      if (flags.includes("unmatched") || flags.includes("missing_ifc_element")) unmatched += 1;
      if (flags.includes("low_confidence")) lowConf += 1;
    }
    return `${total} primary rows (unmatched=${unmatched}, low_confidence=${lowConf})`;
  } catch {
    return "";
  }
}
