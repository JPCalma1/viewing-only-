/**
 * Environment self-check — turn a SILENT failure into a legible one.
 *
 * The recurring "the platform is broken / I can't sign in / uploads don't work"
 * reports all share one root cause from the operator's seat: when something in
 * the path (gateway URL, token, Microsoft session, storage CORS) is wrong, the
 * UI just… does nothing. No verdict, no next step. This module answers one
 * question in one line — "can I actually reach the gateway and am I signed in?"
 * — so a stuck user (or their lead) learns the state instead of guessing.
 *
 * Pure + injectable: callers pass `resolveAuth` (defaults are wired by the call
 * sites, not here) and an optional `fetchImpl`/`account`, so the whole policy is
 * unit-testable in jsdom with no real network. It performs ONE side-effect-free
 * probe — GET /v1/me, the same call the identity header already makes — and
 * never creates uploads or mutates state.
 */

/** @typedef {{ name: string, status: "ok"|"warn"|"fail", detail: string }} SelfCheck */
/** @typedef {{ ok: boolean, level: "info"|"warning"|"error", summary: string, checks: SelfCheck[] }} SelfCheckResult */

const SIGN_IN = "Sign-in";
const GATEWAY = "Gateway";

/**
 * Run the connection self-check.
 *
 * @param {object} opts
 * @param {() => (Promise<{gatewayUrl?: string, authorization?: string, authMode?: string}>|object)} opts.resolveAuth
 *        Resolver for the gateway URL + Authorization header (e.g. resolveGatewayAuth).
 * @param {typeof fetch} [opts.fetchImpl] Injectable fetch — defaults to global.
 * @param {{username?: string}|null} [opts.account] Active Microsoft account, if any.
 * @returns {Promise<SelfCheckResult>}
 */
export async function runEnvSelfCheck({ resolveAuth, fetchImpl, account } = {}) {
  const fetcher =
    typeof fetchImpl === "function"
      ? fetchImpl
      : typeof fetch !== "undefined"
        ? fetch
        : null;

  /** @type {SelfCheck[]} */
  const checks = [];

  let auth = null;
  try {
    auth = typeof resolveAuth === "function" ? await resolveAuth() : null;
  } catch {
    auth = null;
  }

  const base = String(auth?.gatewayUrl || "").replace(/\/+$/, "");
  if (!base) {
    checks.push({
      name: GATEWAY,
      status: "fail",
      detail: "No service URL yet — open Chat \u2192 Settings and connect.",
    });
    return summarize(checks);
  }
  checks.push({ name: GATEWAY, status: "ok", detail: base });

  if (!auth?.authorization) {
    checks.push({
      name: SIGN_IN,
      status: "fail",
      detail: "Not signed in — paste an access key, or sign in with Microsoft.",
    });
    return summarize(checks);
  }

  if (!fetcher) {
    checks.push({ name: SIGN_IN, status: "warn", detail: "Can't run the live check here." });
    return summarize(checks);
  }

  let status = 0;
  let me = null;
  let threw = false;
  try {
    const r = await fetcher(`${base}/v1/me`, {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    });
    status = Number(r?.status || 0);
    if (r?.ok) {
      try {
        me = await r.json();
      } catch {
        me = {};
      }
    }
  } catch {
    threw = true;
  }

  if (threw) {
    checks.push({
      name: SIGN_IN,
      status: "fail",
      detail: "Gateway unreachable — network is down, or storage/CORS is blocking it.",
    });
  } else if (status === 200) {
    const who = String(me?.email || me?.subject || account?.username || "your account");
    const how = auth.authMode === "entra_sso" ? "Microsoft" : "access key";
    checks.push({ name: SIGN_IN, status: "ok", detail: `Signed in as ${who} (via ${how}).` });
  } else if (status === 401 || status === 403) {
    checks.push({
      name: SIGN_IN,
      status: "fail",
      detail: `Sign-in rejected (${status}) — reconnect, or clear a stale access key.`,
    });
  } else {
    checks.push({
      name: SIGN_IN,
      status: "warn",
      detail: `Gateway answered ${status || "?"} — give it a moment and retry.`,
    });
  }

  return summarize(checks);
}

/**
 * Collapse the per-check rows into a single verdict the UI can show in one line.
 * A fail dominates a warn dominates ok; the lead message is the most severe one.
 * @param {SelfCheck[]} checks
 * @returns {SelfCheckResult}
 */
function summarize(checks) {
  const fail = checks.find((c) => c.status === "fail");
  const warn = checks.find((c) => c.status === "warn");
  const level = fail ? "error" : warn ? "warning" : "info";
  const ok = !fail && !warn;
  const lead =
    fail?.detail ||
    warn?.detail ||
    checks.find((c) => c.name === SIGN_IN)?.detail ||
    "Connected — gateway reachable and signed in.";
  return { ok, level, summary: lead, checks };
}
