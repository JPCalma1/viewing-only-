/**
 * Staging colour cadence — one hue language for spine tabs and
 * Feed · Formations · Detail. Already on the stage tabs / Start here.
 * Depth rail, Help cards, and readiness must use these — not a second
 * Blue / Amber / Purple map. §5.1 go / check / act stays for gates.
 *
 * Teal = Feed / Bring in · Blue = Formations / Understand ·
 * Orange = Detail / Issue · Purple = Decide (human gate — not a depth).
 */

export const STAGE_COLORS = Object.freeze({
  bring_in: Object.freeze({
    accent: "#3fb6b6",
    tint: "rgba(63,182,182,0.14)",
    ink: "#06201f",
  }),
  understand: Object.freeze({
    accent: "#4a90e2",
    tint: "rgba(74,144,226,0.14)",
    ink: "#06182b",
  }),
  decide: Object.freeze({
    accent: "#a06cd5",
    tint: "rgba(160,108,213,0.16)",
    ink: "#1a0c2b",
  }),
  issue: Object.freeze({
    accent: "#e0883a",
    tint: "rgba(224,136,58,0.14)",
    ink: "#2b1606",
  }),
});

/** Depth id → spine tab that already carries the hue. */
export const DEPTH_TO_STAGE = Object.freeze({
  feed: "bring_in",
  formations: "understand",
  detail: "issue",
});

export const STAGING_COLOR_FACE =
  "Teal = Feed / Bring in · Blue = Formations / Understand · Orange = Detail / Issue. Purple = Decide (human gate — not a depth). Green = cleared on evidence — we never invent it. Grey = waiting on upstream.";

/**
 * @param {string} id
 * @returns {{ accent: string, tint: string, ink: string }}
 */
export function stageColor(id) {
  return STAGE_COLORS[String(id || "").trim()] || STAGE_COLORS.understand;
}

/**
 * @param {string} depthId
 * @returns {{ accent: string, tint: string, ink: string }|null}
 */
export function depthColor(depthId) {
  const stage = DEPTH_TO_STAGE[String(depthId || "").trim()];
  return stage ? STAGE_COLORS[stage] : null;
}
