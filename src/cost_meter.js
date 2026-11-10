/**
 * LLM cost meter — reads Prometheus text from GET /metrics on each identity-header read
 * (the bid's events and the stream's fallback tick). Visible only when exec_mode === "llm".
 */

import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { formatDecimal, formatInteger } from "./format.js";

/** Default pricing ($5/M tokens); overridden by GET /v1/cost-meter/config. */
export const DEFAULT_TOKENS_PER_USD = 200_000;

/** Back-compat alias for tests and callers expecting the old export name. */
export const TOKENS_PER_USD = DEFAULT_TOKENS_PER_USD;


/** Counters tried in order; first match wins for the token total display. */
export const PREFERRED_TOKEN_COUNTERS = [
  "openclaw_llm_tokens_total",
  "openclaw_llm_prompt_tokens_total",
  "openclaw_llm_completion_tokens_total",
];

/**
 * @typedef {object} MeterConfig
 * @property {number} tokens_per_usd
 * @property {number} day_spend_usd
 * @property {number} day_soft_cap_usd
 * @property {number} project_monthly_budget_usd
 * @property {number} project_month_spend_usd
 * @property {boolean} downgrade_active
 * @property {string} downgrade_target_profile
 * @property {boolean} day_spend_from_api
 * @property {boolean} [unread]  true when GET /v1/cost-meter/config did not answer
 */

/**
 * Parse Prometheus exposition text into counter name → numeric value.
 * Sums samples that share the same metric name (ignores label sets).
 *
 * @param {string} text
 * @returns {Record<string, number>}
 */
export function parsePrometheusCounters(text) {
  const totals = /** @type {Record<string, number>} */ ({});
  const lines = String(text || "").split(/\r?\n/);
  const sampleRe = /^([a-zA-Z_:][a-zA-Z0-9_:]*)(\{[^}]*\})?\s+([0-9.eE+-]+)$/;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = sampleRe.exec(line);
    if (!m) continue;
    const name = m[1];
    const value = Number(m[3]);
    if (!Number.isFinite(value)) continue;
    totals[name] = (totals[name] || 0) + value;
  }
  return totals;
}

/**
 * Sum labeled samples for one metric, keyed by the Prometheus ``lane`` label.
 *
 * @param {string} text
 * @param {string} [metricName]
 * @returns {Record<string, number>}
 */
export function parsePrometheusLaneCounters(
  text,
  metricName = "openclaw_llm_tokens_total",
) {
  const lanes = /** @type {Record<string, number>} */ ({});
  const lines = String(text || "").split(/\r?\n/);
  const sampleRe = /^([a-zA-Z_:][a-zA-Z0-9_:]*)\{([^}]*)\}\s+([0-9.eE+-]+)$/;
  const laneRe = /(?:^|,)\s*lane\s*=\s*"([^"]*)"/;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = sampleRe.exec(line);
    if (!m || m[1] !== metricName) continue;
    const laneMatch = laneRe.exec(m[2]);
    if (!laneMatch) continue;
    const lane = laneMatch[1];
    const value = Number(m[3]);
    if (!Number.isFinite(value)) continue;
    lanes[lane] = (lanes[lane] || 0) + value;
  }
  return lanes;
}

/**
 * @param {Record<string, number>} lanes
 * @param {number} [limit]
 * @returns {Array<[string, number]>}
 */
export function topLanesByTokens(lanes, limit = 3) {
  return Object.entries(lanes || {})
    .filter(([, tokens]) => tokens > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
}

/**
 * Pick the best token counter from parsed metrics.
 *
 * @param {Record<string, number>} counters
 * @returns {{ metric: string, tokens: number } | null}
 */
export function pickTokenCounter(counters) {
  for (const name of PREFERRED_TOKEN_COUNTERS) {
    const v = counters[name];
    if (typeof v === "number" && v >= 0) {
      return { metric: name, tokens: v };
    }
  }
  return null;
}

/**
 * @param {number} tokens
 * @param {number} [tokensPerUsd]
 * @returns {number}
 */
export function estimateUsdCost(tokens, tokensPerUsd = DEFAULT_TOKENS_PER_USD) {
  if (!Number.isFinite(tokens) || tokens <= 0) return 0;
  const rate =
    Number.isFinite(tokensPerUsd) && tokensPerUsd > 0
      ? tokensPerUsd
      : DEFAULT_TOKENS_PER_USD;
  return tokens / rate;
}

/**
 * @param {number} usd
 * @param {number} softCapUsd
 * @returns {"near cap" | "over cap" | null}
 */
export function resolveCapChip(usd, softCapUsd) {
  if (!Number.isFinite(softCapUsd) || softCapUsd <= 0) return null;
  if (!Number.isFinite(usd) || usd < 0) return null;
  if (usd >= softCapUsd) return "over cap";
  if (usd >= softCapUsd * 0.75) return "near cap";
  return null;
}

/**
 * @param {number} spendUsd
 * @param {number} capUsd
 * @param {{ amberPct?: number, redPct?: number }} [opts]
 * @returns {"ok" | "amber" | "red" | null}
 */
export function resolveBudgetBarLevel(
  spendUsd,
  capUsd,
  { amberPct = 0.75, redPct = 1.0 } = {},
) {
  if (!Number.isFinite(capUsd) || capUsd <= 0) return null;
  const spend = Number.isFinite(spendUsd) && spendUsd >= 0 ? spendUsd : 0;
  const ratio = spend / capUsd;
  if (ratio >= redPct) return "red";
  if (ratio >= amberPct) return "amber";
  return "ok";
}

/**
 * @param {number} spendUsd
 * @param {number} capUsd
 * @returns {string}
 */
export function formatBudgetBarLabel(spendUsd, capUsd) {
  const spend = Number.isFinite(spendUsd) && spendUsd >= 0 ? spendUsd : 0;
  const cap = Number.isFinite(capUsd) && capUsd > 0 ? capUsd : 0;
  const pct = cap > 0 ? Math.round((spend / cap) * 100) : 0;
  return `$${formatDecimal(spend, 2)} / $${formatDecimal(cap, 2)} (${pct}%)`;
}

/**
 * @param {unknown} value
 * @returns {number}
 */
function parseNonNegativeUsd(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/**
 * Normalize full org-v1 config or legacy `{ tokens_per_usd, soft_cap_usd }`.
 *
 * @param {Record<string, unknown>} body
 * @returns {MeterConfig}
 */
export function parseMeterConfig(body) {
  const tokensPerUsd = Number(body.tokens_per_usd);
  const daySoftCap =
    body.day_soft_cap_usd != null
      ? parseNonNegativeUsd(body.day_soft_cap_usd)
      : parseNonNegativeUsd(body.soft_cap_usd);
  return {
    tokens_per_usd:
      Number.isFinite(tokensPerUsd) && tokensPerUsd > 0
        ? tokensPerUsd
        : DEFAULT_TOKENS_PER_USD,
    day_spend_usd: parseNonNegativeUsd(body.day_spend_usd),
    day_soft_cap_usd: daySoftCap,
    project_monthly_budget_usd: parseNonNegativeUsd(
      body.project_monthly_budget_usd,
    ),
    project_month_spend_usd: parseNonNegativeUsd(body.project_month_spend_usd),
    downgrade_active: Boolean(body.downgrade_active),
    downgrade_target_profile: String(body.downgrade_target_profile || ""),
    day_spend_from_api: body.day_spend_usd != null,
  };
}

/**
 * @param {MeterConfig} config
 * @returns {boolean}
 */
export function isBudgetsDisabled(config) {
  return (
    (!config.day_soft_cap_usd || config.day_soft_cap_usd <= 0) &&
    (!config.project_monthly_budget_usd ||
      config.project_monthly_budget_usd <= 0)
  );
}

const BAR_BASE_STYLE = {
  fontSize: "0.6rem",
  padding: "0.05rem 0.35rem",
  borderRadius: "0.25rem",
  border: "1px solid",
  display: "block",
  whiteSpace: "nowrap",
};

const BAR_LEVEL_STYLE = {
  ok: {
    color: "#b9c1cc",
    background: "#252830",
    borderColor: "#444",
  },
  amber: {
    color: "#f6c177",
    background: "#4a3a1f",
    borderColor: "#5a4524",
  },
  red: {
    color: "#ff9a9a",
    background: "#4a1f1f",
    borderColor: "#5a2f2f",
  },
};

/**
 * @param {HTMLElement} el
 * @param {"ok" | "amber" | "red"} level
 */
function applyBarLevelStyle(el, level) {
  const style = BAR_LEVEL_STYLE[level] || BAR_LEVEL_STYLE.ok;
  el.style.color = style.color;
  el.style.background = style.background;
  el.style.borderColor = style.borderColor;
}

/**
 * @param {string} prefix
 * @returns {HTMLElement}
 */
function createBudgetBarEl(prefix) {
  const el = document.createElement("span");
  el.className = `id-header-cost-meter-bar id-header-cost-meter-bar-${prefix}`;
  Object.assign(el.style, BAR_BASE_STYLE);
  el.hidden = true;
  return el;
}

/**
 * @returns {{ el: HTMLElement, refresh: () => Promise<void>, setVisible: (on: boolean) => void, dispose: () => void }}
 */
export function buildCostMeter() {
  const root = document.createElement("span");
  root.className = "id-header-cost-meter";
  root.hidden = true;
  root.setAttribute("aria-live", "polite");
  root.style.display = "inline-flex";
  root.style.flexDirection = "column";
  root.style.alignItems = "flex-start";
  root.style.gap = "0.15rem";

  const summaryEl = document.createElement("span");
  summaryEl.className = "id-header-cost-meter-summary";

  const disabledPillEl = document.createElement("span");
  disabledPillEl.className = "id-header-cost-meter-disabled";
  disabledPillEl.hidden = true;
  Object.assign(disabledPillEl.style, BAR_BASE_STYLE, BAR_LEVEL_STYLE.ok);
  disabledPillEl.textContent = "Budgets disabled";

  const dayBarEl = createBudgetBarEl("day");
  const monthBarEl = createBudgetBarEl("month");

  const downgradeEl = document.createElement("span");
  downgradeEl.className = "id-header-cost-meter-downgrade";
  downgradeEl.hidden = true;
  Object.assign(downgradeEl.style, BAR_BASE_STYLE, BAR_LEVEL_STYLE.amber);

  const lanesEl = document.createElement("span");
  lanesEl.className = "id-header-cost-meter-lanes";
  lanesEl.hidden = true;
  lanesEl.style.fontSize = "var(--lux-fs-xs, 0.8rem)";
  lanesEl.style.color = "#8a939e";
  lanesEl.style.lineHeight = "1.2";

  root.append(
    summaryEl,
    disabledPillEl,
    dayBarEl,
    monthBarEl,
    downgradeEl,
    lanesEl,
  );

  let disposed = false;

  /**
   * @param {{ gatewayUrl: string, authorization?: string }} auth
   * @returns {Promise<MeterConfig>}
   */
  async function fetchMeterConfig(auth) {
    // `unread`: the deployment's pricing never answered — no $ figure or budget
    // bars from default pricing (AGENTS.md rule 3).
    const fallback = { ...parseMeterConfig({}), unread: true };
    const base = String(auth.gatewayUrl || "").replace(/\/+$/, "");
    if (!base) return fallback;
    try {
      const headers = auth.authorization
        ? { Authorization: auth.authorization }
        : {};
      const r = await fetchWithDeadline(`${base}/v1/cost-meter/config`, {
        mode: "cors",
        cache: "no-store",
        headers,
      });
      if (!r.ok) return fallback;
      const body = await r.json();
      return parseMeterConfig(body);
    } catch {
      return fallback;
    }
  }

  /**
   * @param {HTMLElement} barEl
   * @param {string} prefix
   * @param {number} spendUsd
   * @param {number} capUsd
   * @param {{ amberPct: number, redPct: number }} thresholds
   */
  function renderBudgetBar(barEl, prefix, spendUsd, capUsd, thresholds) {
    if (!Number.isFinite(capUsd) || capUsd <= 0) {
      barEl.hidden = true;
      barEl.textContent = "";
      return;
    }
    const level = resolveBudgetBarLevel(spendUsd, capUsd, thresholds) || "ok";
    barEl.hidden = false;
    barEl.textContent = `${prefix}: ${formatBudgetBarLabel(spendUsd, capUsd)}`;
    applyBarLevelStyle(barEl, level);
  }

  /**
   * @param {MeterConfig} config
   * @param {number} [metricsDaySpendUsd]
   */
  function renderBudgetSection(config, metricsDaySpendUsd) {
    if (config.unread) {
      disabledPillEl.hidden = true;
      dayBarEl.hidden = true;
      monthBarEl.hidden = true;
      return;
    }
    const disabled = isBudgetsDisabled(config);
    if (disabled) {
      disabledPillEl.hidden = false;
      dayBarEl.hidden = true;
      monthBarEl.hidden = true;
      return;
    }
    disabledPillEl.hidden = true;

    const daySpend = config.day_spend_from_api
      ? config.day_spend_usd
      : (metricsDaySpendUsd ?? 0);
    renderBudgetBar(dayBarEl, "Day", daySpend, config.day_soft_cap_usd, {
      amberPct: 0.75,
      redPct: 1.0,
    });
    renderBudgetBar(
      monthBarEl,
      "Project",
      config.project_month_spend_usd,
      config.project_monthly_budget_usd,
      { amberPct: 0.75, redPct: 0.95 },
    );
  }

  /**
   * @param {MeterConfig} config
   */
  function renderDowngradeChip(config) {
    if (config.unread || !config.downgrade_active) {
      downgradeEl.hidden = true;
      downgradeEl.textContent = "";
      downgradeEl.title = "";
      return;
    }
    const target = config.downgrade_target_profile || "—";
    downgradeEl.hidden = false;
    downgradeEl.textContent = `Downgraded: power→${target}`;
    downgradeEl.title = "Tier downgrade resets at UTC midnight";
  }

  function renderLaneBreakdown(text, metric) {
    if (metric !== "openclaw_llm_tokens_total") {
      lanesEl.hidden = true;
      lanesEl.textContent = "";
      return;
    }
    const top = topLanesByTokens(parsePrometheusLaneCounters(text, metric), 3);
    if (!top.length) {
      lanesEl.hidden = true;
      lanesEl.textContent = "";
      return;
    }
    lanesEl.hidden = false;
    lanesEl.replaceChildren(
      ...top.map(([lane, tokens]) => {
        const line = document.createElement("span");
        line.textContent = `${lane}: ${formatTokens(tokens)}`;
        line.style.display = "block";
        return line;
      }),
    );
  }

  async function refresh() {
    if (disposed || root.hidden) return;
    const auth = await resolveGatewayAuth();
    if (!auth.configured) {
      summaryEl.textContent = "Cost: —";
      disabledPillEl.hidden = true;
      dayBarEl.hidden = true;
      monthBarEl.hidden = true;
      downgradeEl.hidden = true;
      lanesEl.hidden = true;
      return;
    }
    const config = await fetchMeterConfig(auth);
    const url = auth.gatewayUrl.replace(/\/+$/, "") + "/metrics";
    try {
      // /metrics is bearer-gated by default (G13); without the header the
      // meter read "Cost: —" forever on production.
      const r = await fetchWithDeadline(url, {
        mode: "cors",
        cache: "no-store",
        headers: auth.authorization ? { Authorization: auth.authorization } : {},
      });
      if (!r.ok) {
        summaryEl.textContent = "Cost: —";
        disabledPillEl.hidden = true;
        dayBarEl.hidden = true;
        monthBarEl.hidden = true;
        downgradeEl.hidden = true;
        lanesEl.hidden = true;
        return;
      }
      const text = await r.text();
      const counters = parsePrometheusCounters(text);
      const picked = pickTokenCounter(counters);
      if (!picked) {
        summaryEl.textContent = "Cost: 0 tok";
        renderBudgetSection(config, 0);
        renderDowngradeChip(config);
        lanesEl.hidden = true;
        return;
      }
      const metricsUsd = estimateUsdCost(picked.tokens, config.tokens_per_usd);
      summaryEl.textContent = config.unread
        ? `Cost: ${formatTokens(picked.tokens)} tok · pricing unread`
        : `Cost: ${formatTokens(picked.tokens)} tok · ~$${formatDecimal(metricsUsd, 2)}`;
      root.title = config.unread
        ? "Pricing config unread — no $ estimate until it answers."
        : `Prometheus ${picked.metric}; ${formatInteger(config.tokens_per_usd)} tok/USD`;
      renderBudgetSection(config, metricsUsd);
      renderDowngradeChip(config);
      renderLaneBreakdown(text, picked.metric);
    } catch {
      summaryEl.textContent = "Cost: —";
      disabledPillEl.hidden = true;
      dayBarEl.hidden = true;
      monthBarEl.hidden = true;
      downgradeEl.hidden = true;
      lanesEl.hidden = true;
    }
  }

  function setVisible(on) {
    root.hidden = !on;
    if (on) {
      // N9: no timer — the identity header calls this on every read (bid:event · fallback tick).
      void refresh();
    }
  }

  function dispose() {
    disposed = true;
  }

  return { el: root, refresh, setVisible, dispose };
}

/**
 * @param {number} n
 * @returns {string}
 */
function formatTokens(n) {
  if (n >= 1_000_000) return `${formatDecimal(n / 1_000_000, 2)}M`;
  if (n >= 1_000) return `${formatDecimal(n / 1_000, 1)}k`;
  return String(Math.round(n));
}
