/**
 * FFF streams resolver — one honest source for painting the FFF stage.
 *
 * Field fix: Platform Command painted only the production-command payload and
 * overwrote OE's loop_context cache with zeroed streams, so the FFF stage
 * opened blank even though OE had already read Form · Formless counts from
 * OpenClaw. This leaf prefers the richest evidence available and never lets
 * a zeroed summary clobber a source that carries signal. It never invents —
 * when every source is empty, empty is the honest answer.
 */

import { summarizeFormedFormlessStreams } from "./formed_formless.js";
import { streamsFromLoopContext } from "./loop_context_client.js";
import { readFffWipStreams } from "./platform_fff_wip.js";

/**
 * True when the streams object carries any FFF evidence at all.
 * @param {object|null|undefined} streams  raw or summarized streams
 * @returns {boolean}
 */
export function streamsCarrySignal(streams) {
  if (streams == null || typeof streams !== "object") return false;
  const s = summarizeFormedFormlessStreams(streams);
  return (
    s.libraryPresent ||
    s.formedFamilies > 0 ||
    s.formlessKits > 0 ||
    s.unclassified > 0 ||
    s.fixingOnlyPresent ||
    s.osmPresent
  );
}

/**
 * Resolve the streams to paint: production-command when it carries signal,
 * else the loop_context pack OE already fetched, else the client cache.
 * Falls back to whatever exists (zeros are honest when everything is empty).
 *
 * @param {{ productionStreams?: object|null, loopContext?: object|null }} [opts]
 * @returns {object|null}
 */
export function resolveFffStreamsForPaint({ productionStreams = null, loopContext = null } = {}) {
  if (streamsCarrySignal(productionStreams)) return productionStreams;
  const fromPack = streamsFromLoopContext(loopContext);
  if (streamsCarrySignal(fromPack)) return fromPack;
  const cached = readFffWipStreams().streams;
  if (streamsCarrySignal(cached)) return cached;
  return productionStreams ?? fromPack ?? cached ?? null;
}

export default { resolveFffStreamsForPaint, streamsCarrySignal };
