/**
 * Compact Pattern from readiness already in memory.
 *
 * Chat / drive must not skip Pattern because a stale dfma store still
 * says green. The FFF WIP cache (noted on Platform Command / Open) wins
 * when it has a reading. Unknown cache fails open to the sosLadder.
 * Never a second S3 walk. Never invent green.
 */

import { isSosPatternGreen } from "./sos_doctrine.js";
import { readFffWipStreams } from "./platform_fff_wip.js";

/**
 * @param {{
 *   sosLadder?: object|null,
 *   cachedPatternGreen?: boolean|null,
 * }} [opts]
 * @returns {boolean}
 */
export function compactPatternFromMemory(opts = {}) {
  const cached =
    opts.cachedPatternGreen !== undefined
      ? opts.cachedPatternGreen
      : readFffWipStreams().patternGreen;
  if (cached !== undefined && cached !== null) return Boolean(cached);
  return isSosPatternGreen(opts.sosLadder);
}

export default { compactPatternFromMemory };
