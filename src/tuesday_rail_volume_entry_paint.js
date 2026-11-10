/**
 * Stamp WELL 16 — reader / GPS / explain stay import() leaves.
 * import() via tuesday_rail_volume_reader_paint — not on the entry graph.
 */
import { paintVolumeEntry } from "./volume_entry.js";

/**
 * @param {HTMLElement|null|undefined} el
 * @param {string} [mainSrc]
 */
export function stampVolumeEntry(el, mainSrc) {
  return paintVolumeEntry(el, mainSrc);
}

export default { stampVolumeEntry };
