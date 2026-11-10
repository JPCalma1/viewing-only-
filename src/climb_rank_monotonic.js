/**
 * Monotonic climb ranking — unknown / na upstream must not outrank a
 * completed downstream. Not a linear lock: fail/warning still fire.
 */

const PASS = new Set(["pass", "ok", "go"]);
const HARD = new Set(["fail", "warning"]);

/**
 * Read command SOS (`state`) or DFMA ladder (`status`).
 * value "na" is an honestly unstarted face — unknown, not pass.
 * @param {object|null|undefined} row
 * @returns {"pass"|"warning"|"fail"|"unknown"}
 */
export function sosRungTone(row) {
  if (!row || typeof row !== "object") return "unknown";
  const st = String(row.state || row.status || "")
    .trim()
    .toLowerCase();
  const val = String(row.value || "")
    .trim()
    .toLowerCase();
  if (st === "unknown" || val === "na") return "unknown";
  if (HARD.has(st) || PASS.has(st)) return HARD.has(st) ? st : "pass";
  return "unknown";
}

/**
 * ONM tables green + RCD² family groups formed.
 * @param {object|null|undefined} sos
 */
export function downstreamOnmRcdSatisfied(sos) {
  const rungs = sos && typeof sos === "object" ? sos.rungs : null;
  if (!rungs || typeof rungs !== "object") return false;
  return (
    sosRungTone(rungs.compound_step) === "pass" &&
    sosRungTone(rungs.rcd_site_instances) === "pass"
  );
}

/**
 * Genuine parts regression — still suggest STEP library.
 * Downstream-complete unknown/na parts is not a regression.
 * @param {object|null|undefined} sos
 * @param {unknown} [partTypes]
 */
export function partsRungRegressed(sos, partTypes) {
  const tone = sosRungTone(sos?.rungs?.parts);
  if (tone === "fail" || tone === "warning") return true;
  if (downstreamOnmRcdSatisfied(sos)) return false;
  if (partTypes != null && Number.isFinite(Number(partTypes))) {
    return Number(partTypes) === 0;
  }
  return tone === "unknown";
}

/**
 * Whether Production Command first_blocker should become Do this #1.
 * Unknown/na must not beat a green ONM → RCD² climb.
 * @param {object|null|undefined} blocker
 * @param {object|null|undefined} sos
 */
export function honorSosFirstBlocker(blocker, sos) {
  if (!blocker || typeof blocker !== "object") return false;
  const state = String(blocker.state || "").trim().toLowerCase();
  if (state === "fail" || state === "warning") return true;
  if (downstreamOnmRcdSatisfied(sos)) return false;
  return true;
}

/**
 * Climb holds at the BOQ / Withdraw ending.
 * @param {{
 *   sos?: object|null,
 *   partTypes?: unknown,
 *   boqLinesPresent?: boolean,
 * }} [input]
 */
export function climbHoldsAtBoqEnding(input = {}) {
  if (!downstreamOnmRcdSatisfied(input.sos)) return false;
  if (partsRungRegressed(input.sos, input.partTypes)) return false;
  if (input.boqLinesPresent === false) return false;
  return true;
}
