/**
 * WELL 10 — sentence is the aria-label; machine chips stay hidden.
 * Pure. One announcement per line change. Never a %.
 */
export const VOLUME_ARIA_LIVE = "polite";
export const VOLUME_ARIA_ATTR = "data-volume-aria";
export const VOLUME_ARIA_N_ATTR = "data-volume-aria-n";

/**
 * @param {string} line
 * @param {string} [prev]
 * @returns {{ label: string, live: string, announce: boolean }}
 */
export function volumeAriaStamp(line, prev) {
  const said = String(line ?? "").trim();
  if (!said || /%/.test(said)) {
    return { label: "", live: VOLUME_ARIA_LIVE, announce: false };
  }
  const last = String(prev ?? "").trim();
  return {
    label: said,
    live: VOLUME_ARIA_LIVE,
    announce: said !== last,
  };
}

export default { volumeAriaStamp, VOLUME_ARIA_LIVE, VOLUME_ARIA_ATTR, VOLUME_ARIA_N_ATTR };
