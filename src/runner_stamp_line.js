/**
 * Runner stamp line — is the publish droplet running the deployed code?
 *
 * The runner updates itself on the droplet after each main push (the
 * `/etc/cron.d/luxon-autopull` cron, 10 min, verified 2026-09-14 in
 * TARGET_STATE H2; `app/deploy/runner_autodeploy.sh` is the 2-min timer
 * alternative). This one muted line on Versions says BEFORE Process when the
 * runner disk sha still differs from the deployed viewer sha. Inside the
 * settle window after the deploy's build time it reads as the runner
 * updating and re-checks with a fresh read; past the window (any page load,
 * no per-load restart) it names IT at once. Fail-open: any unknown sha =
 * quiet unknown line, never invented staleness. This line cannot move the
 * runner — a runner stuck behind deploy is an ops step on the droplet.
 */

import { tr } from "./i18n.js";
import { buildStamp, fetchDeployedVersion, isStaleBuild } from "./build_stamp.js";
import { fetchIngestCapabilities } from "./ingest_capabilities.js";
import { paintPublishCapabilityLine } from "./publish_capability_face.js";
import { paintCadExtractFlags } from "./cad_extract_flags_face.js";

const RECHECK_MS = 30_000;
const MAX_RECHECKS = 20;
/** Autopull cron period (10 min) + restart + App Platform go-live after build. */
export const RUNNER_SETTLE_MS = 15 * 60_000;

/** Prefix-tolerant sha compare (short vs long) — both known required. */
function sameSha(x, y) {
  const a = String(x || "").trim().toLowerCase();
  const b = String(y || "").trim().toLowerCase();
  return Boolean(a && b && (a.startsWith(b) || b.startsWith(a)));
}

/**
 * Is the deploy older than the settle window? Time-based, so a reload never
 * restarts the "updating" claim. Unknown time → null (caller falls back to
 * the re-check count).
 * @param {string} deployTime  e.g. "2026-11-03T11:40Z" (build stamp / version.json)
 * @param {number} now
 * @param {number} [settleMs]
 * @returns {boolean|null}
 */
export function runnerSettled(deployTime, now, settleMs = RUNNER_SETTLE_MS) {
  const at = Date.parse(String(deployTime || "").trim());
  if (!Number.isFinite(at)) return null;
  return now - at > settleMs;
}

/**
 * @param {{ runnerSha?: string|null, deploySha?: string|null, settled?: boolean }} [input]
 *   settled = past the settle window after the deploy (or the re-checks ran out
 *   when the deploy time is unknown) and the runner still differs
 * @returns {{ text: string, stale: boolean }}
 */
export function runnerStampLine(input = {}) {
  const runner = String(input.runnerSha || "").trim();
  const deploy = String(input.deploySha || "").trim();
  if (!runner) {
    return {
      // Plain first, IT detail second (UX_UPGRADE_WALK_2026_09_07 P3b).
      text: tr("Publish runner version unknown — Process still runs. IT: the runner updates itself after each deploy; its /healthz names the version."),
      stale: false,
    };
  }
  const same = sameSha(runner, deploy);
  if (!deploy) {
    return { text: tr("Runner code {runner} — deploy sha unknown.").replace("{runner}", runner), stale: false };
  }
  if (same) {
    return { text: tr("Runner code {runner} — matches deploy.").replace("{runner}", runner), stale: false };
  }
  const text = input.settled
    ? tr("The runner ({runner}) has not reached {deploy} yet. Process still runs on the older code. IT: check the droplet's runner auto-update (luxon-autopull cron).")
    : tr("The runner is updating to {deploy} (now {runner}). Process after it matches.");
  return { text: text.replace("{runner}", runner).replace("{deploy}", deploy), stale: true };
}

/**
 * Paint one muted line into `host` (best-effort, async). Never amber —
 * stale gets a warn tint only; the fix is named in the line itself.
 * A mismatch also reads version.json (the live deploy, not this tab's bundle)
 * so an open tab older than the runner never says "updating to <older sha>".
 * Inside the settle window a mismatch re-reads capabilities (force, past the
 * 60 s cache) every `recheckMs` while `host` stays in the page, so the line
 * clears itself once the runner lands; once settled it names IT and stops.
 * @param {HTMLElement|null|undefined} host
 * @param {{ document?: Document, fetchCaps?: typeof fetchIngestCapabilities, fetchVersion?: typeof fetchDeployedVersion, stamp?: { sha?: string, time?: string }, now?: () => number, recheckMs?: number, maxRechecks?: number, recheck?: number }} [opts]
 * @returns {Promise<void>}
 */
export async function mountRunnerStampLine(host, opts = {}) {
  if (!host) return;
  const doc = opts.document || host.ownerDocument || document;
  const recheck = Number(opts.recheck) || 0;
  const maxRechecks = opts.maxRechecks ?? MAX_RECHECKS;
  try {
    const caps = await (opts.fetchCaps || fetchIngestCapabilities)(recheck ? { force: true } : undefined);
    const runnerSha = caps?.runnerGitSha || "";
    // Local build stamp first (baked at build). version.json when dev/blank,
    // or on a mismatch — the live deploy may differ from this tab's bundle.
    const stamp = opts.stamp || buildStamp();
    let deploySha = String(stamp?.sha || "");
    let deployTime = String(stamp?.time || "");
    if (!deploySha || (runnerSha && !sameSha(runnerSha, deploySha))) {
      const deployed = await (opts.fetchVersion || fetchDeployedVersion)();
      if (deployed?.sha) {
        deploySha = deployed.sha;
        deployTime = deployed.time || "";
      }
    }
    const byTime = runnerSettled(deployTime, (opts.now || Date.now)());
    const settled = byTime ?? recheck >= maxRechecks;
    const line = runnerStampLine({ runnerSha, deploySha, settled });
    // Only speak up when something is known — silent when fully unknown and
    // the gateway is not even configured (caps fallback returns null sha).
    const el = doc.createElement("div");
    el.dataset.runnerStampLine = "1";
    if (line.stale) el.dataset.runnerStale = "1";
    el.style.cssText = line.stale
      ? "font-size:var(--lux-fs-xs, 0.8rem);color:#f5c97c;margin:4px 0 0"
      : "font-size:var(--lux-fs-xs, 0.8rem);color:#9aa1ad;margin:4px 0 0";
    el.textContent = line.text;
    const prev = host.querySelector?.("[data-runner-stamp-line]");
    if (prev) prev.replaceWith(el);
    else host.appendChild(el);
    paintPublishCapabilityLine(host, caps, { document: doc, tr });
    paintCadExtractFlags(host, caps, { document: doc });
    if (line.stale && !settled && recheck < maxRechecks) {
      setTimeout(() => {
        if (host.isConnected) void mountRunnerStampLine(host, { ...opts, recheck: recheck + 1 });
      }, opts.recheckMs ?? RECHECK_MS);
    }
  } catch {
    /* honesty line is best-effort — never blocks Versions */
  }
}

// isStaleBuild re-exported for spec symmetry with build_stamp semantics.
export { isStaleBuild };
