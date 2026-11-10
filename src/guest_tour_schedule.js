/**
 * Guest demo tour scheduler — Start / Skip, never auto-play.
 *
 * ``?demo=1`` is read-only landing, not consent for a 36s hijack.
 * This module owns script resolve + the arm so ``main.js`` (frozen)
 * does not grow. Host side-effects stay in ``main.js``.
 */

import { armGuestTour } from "./guest_tour_arm.js";

let _scheduled = false;

/** Test-only: allow the next ``scheduleGuestTour`` call. */
export function resetGuestTourSchedule() {
  _scheduled = false;
}

/**
 * Arm Start / Skip for the guest demo tour. Never auto-plays.
 * Idempotent for the module lifetime (one arm).
 *
 * @param {HTMLElement|null} host
 * @param {() => unknown} run
 * @returns {boolean} true when the arm was scheduled
 */
export function scheduleGuestTour(host, run) {
  if (_scheduled) return false;
  if (typeof run !== "function") return false;
  _scheduled = true;
  armGuestTour({ host, start: run });
  return true;
}

/**
 * Resolve ``VITE_DEMO_TOUR_JSON`` override or the default script.
 * Invalid / empty override falls back to ``defaultTour``.
 *
 * @param {{
 *   env?: { VITE_DEMO_TOUR_JSON?: string },
 *   parseTourScript?: (raw: unknown) => { steps: object[] },
 *   defaultTour?: object[],
 *   warn?: (...args: unknown[]) => void,
 * }} [opts]
 * @returns {object[]}
 */
export function resolveGuestTourScript({
  env = {},
  parseTourScript,
  defaultTour = [],
  warn = (...args) => console.warn(...args),
} = {}) {
  const overrideRaw = String(env?.VITE_DEMO_TOUR_JSON || "").trim();
  if (overrideRaw && typeof parseTourScript === "function") {
    try {
      const parsed = JSON.parse(overrideRaw);
      const r = parseTourScript(parsed);
      if (r.steps.length) return r.steps;
    } catch (e) {
      warn("[luxon-tour] VITE_DEMO_TOUR_JSON parse failed:", e);
    }
  }
  return Array.isArray(defaultTour) ? [...defaultTour] : [];
}

/**
 * Run the resolved guest script on the injected host. Best-effort:
 * a throwing runner is logged and does not throw to the caller.
 *
 * @param {{
 *   env?: { VITE_DEMO_TOUR_JSON?: string },
 *   parseTourScript?: Function,
 *   defaultTour?: object[],
 *   runTour?: Function,
 *   buildHost?: Function,
 *   perStepDelayMs?: number,
 *   warn?: (...args: unknown[]) => void,
 * }} [opts]
 */
export async function runGuestTour({
  env = {},
  parseTourScript,
  defaultTour,
  runTour,
  buildHost,
  perStepDelayMs = 4500,
  warn = (...args) => console.warn(...args),
} = {}) {
  const script = resolveGuestTourScript({ env, parseTourScript, defaultTour, warn });
  const host = typeof buildHost === "function" ? buildHost() : {};
  if (typeof runTour !== "function") return [];
  try {
    return await runTour(script, host, { perStepDelayMs });
  } catch (e) {
    warn("[luxon-tour] tour failed:", e);
    return [];
  }
}

export default { scheduleGuestTour, resolveGuestTourScript, runGuestTour };
