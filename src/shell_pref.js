/**
 * Shell choice resolution for the DFMA decide-loop spine's *gradual* rollout.
 *
 * Wave 4 of the Decide-Loop Spine plan promotes the spine. Rather than a hard
 * one-shot default flip (high blast radius on a production bid platform), this
 * module is the rail to flip it gradually: a deterministic, cohort-bucketed
 * rollout percentage plus a sticky per-user preference and an explicit escape
 * hatch. Ramp `SPINE_ROLLOUT_PERCENT` (0 → 10 → 25 → 50 → 100) to widen the
 * audience; a given user stays in a stable cohort as the percent climbs, and
 * can always pin their choice with `?shell=spine` / `?shell=classic`.
 *
 * Pure + framework-free so it unit-tests without a browser; the thin
 * localStorage/URL plumbing lives at the main.js call site.
 */

export const SHELL_SPINE = "spine";
export const SHELL_CLASSIC = "classic";

/** localStorage keys for the sticky choice + the stable cohort id. */
export const SHELL_STORAGE_KEY = "luxon.shell";
export const SHELL_COHORT_KEY = "luxon.shell.cohort";

/**
 * Three-pane layout of the spine shell (THREE_PANE_LAYOUT.md §1, §15 phase 5).
 * The default on spine since the founder's rollout (2026-10-19; >=1280px via PANES_CSS). Its own key:
 * `panes` is never written into SHELL_STORAGE_KEY, so a tab running older code keeps its saved shell.
 * `?shell=spine` or "Use the standard layout" saves `spine` here, so the way back sticks (P8).
 */
export const SHELL_LAYOUT_KEY = "luxon.shell.layout";
export const LAYOUT_PANES = "panes";

/**
 * Percentage (0..100) of cohort-bucketed sessions that default to the spine
 * when there is no explicit URL choice or stored preference.
 *
 *   0   → opt-in only (the original dark launch)
 *   10  → ~1 in 10 new sessions land on the spine
 *   100 → spine is the default for everyone (SHIPPED) — the classic dock
 *         stays reachable via ?shell=classic (aliases legacy/dock) and the
 *         in-spine "Classic layout" button until it is formally retired.
 *
 * This is the single knob for the rollout: dial it back down (e.g. to 0) to
 * instantly revert the default to classic without a code revert.
 */
export const SPINE_ROLLOUT_PERCENT = 100;

/**
 * Stable 0..99 bucket from a cohort key (FNV-1a hash; pure, no crypto, no
 * platform deps). Deterministic so a user does not flip-flop between shells
 * on each load and only ever *gains* the spine as the percent ramps.
 * @param {unknown} key
 * @returns {number} 0..99
 */
export function cohortBucket(key) {
  const s = String(key == null ? "" : key);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h % 100;
}

/**
 * Coerce arbitrary input to a known shell id, or null if unrecognized.
 * `legacy` / `dock` are accepted aliases for classic; `panes` is a layout of spine.
 * @param {unknown} v
 * @returns {("spine"|"classic")|null}
 */
export function normalizeShell(v) {
  const s = String(v == null ? "" : v)
    .toLowerCase()
    .trim();
  if (s === SHELL_SPINE || s === LAYOUT_PANES) return SHELL_SPINE;
  if (s === SHELL_CLASSIC || s === "legacy" || s === "dock") return SHELL_CLASSIC;
  return null;
}

/**
 * @typedef {object} ShellChoice
 * @property {"spine"|"classic"} shell The resolved shell to mount.
 * @property {"url"|"stored"|"rollout"} source Where the decision came from.
 * @property {boolean} persist Whether the caller should persist this choice
 *           (true only for explicit URL choices, so a deep-link sticks).
 */

/**
 * Resolve which shell to mount. Priority:
 *   1. explicit URL choice (`?shell=`) — wins and should be persisted
 *   2. previously stored preference
 *   3. cohort-bucketed rollout percentage (deterministic per cohort key)
 *
 * @param {object} [opts]
 * @param {string|null} [opts.urlShell] raw `?shell=` value
 * @param {string|null} [opts.stored] persisted preference
 * @param {string|null} [opts.cohortKey] stable per-user/session key
 * @param {number} [opts.rolloutPercent] 0..100 (defaults to SPINE_ROLLOUT_PERCENT)
 * @returns {ShellChoice}
 */
export function resolveShellChoice({
  urlShell = null,
  stored = null,
  cohortKey = null,
  rolloutPercent = SPINE_ROLLOUT_PERCENT,
} = {}) {
  const fromUrl = normalizeShell(urlShell);
  if (fromUrl) return { shell: fromUrl, source: "url", persist: true };

  const fromStored = normalizeShell(stored);
  if (fromStored) return { shell: fromStored, source: "stored", persist: false };

  const pct = Math.max(0, Math.min(100, Number(rolloutPercent) || 0));
  const inRollout = pct > 0 && cohortBucket(cohortKey) < pct;
  return {
    shell: inRollout ? SHELL_SPINE : SHELL_CLASSIC,
    source: "rollout",
    persist: false,
  };
}

/**
 * Which spine layout to apply. `?shell=panes` saves panes; `?shell=spine` saves spine, so the way back
 * sticks on the next visit (P8); `?shell=classic` clears it. With no saved choice, panes is the
 * default (founder's rollout, 2026-10-19).
 * @param {{ urlShell?: string|null, storedLayout?: string|null }} [opts]
 * @returns {{ layout: ""|"panes"|"spine", persist: "set"|"clear"|null }}
 */
export function resolveLayoutChoice({ urlShell = null, storedLayout = null } = {}) {
  const raw = String(urlShell == null ? "" : urlShell)
    .toLowerCase()
    .trim();
  if (raw === LAYOUT_PANES) return { layout: LAYOUT_PANES, persist: "set" };
  if (raw === SHELL_SPINE) return { layout: SHELL_SPINE, persist: "set" };
  if (normalizeShell(raw)) return { layout: "", persist: "clear" };
  const optedOut = String(storedLayout == null ? "" : storedLayout).trim() === SHELL_SPINE;
  return { layout: optedOut ? "" : LAYOUT_PANES, persist: null };
}
