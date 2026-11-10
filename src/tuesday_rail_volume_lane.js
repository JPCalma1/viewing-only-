/**
 * Stamp wrong-lane product hint on the Command volume line.
 * import() via tuesday_rail_volume_paint — not on the entry graph.
 */
export const VOLUME_LANE_HINT_ATTR = "data-event-volume-lane-hint";
export const VOLUME_INTENT_LANE_ATTR = "data-event-volume-intent-lane";

export function stampVolumeLaneHint(el, state) {
  if (!el) return el;
  const vol =
    state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
      ? state.catch.volumes
      : null;
  const hint = String((vol && vol.lane_hint) || "").trim();
  if (hint) el.setAttribute(VOLUME_LANE_HINT_ATTR, hint);
  else el.removeAttribute(VOLUME_LANE_HINT_ATTR);
  const intent = String((vol && vol.intent_lane_hint) || "").trim();
  if (intent) el.setAttribute(VOLUME_INTENT_LANE_ATTR, intent);
  else el.removeAttribute(VOLUME_INTENT_LANE_ATTR);
  return el;
}

export default { VOLUME_LANE_HINT_ATTR, VOLUME_INTENT_LANE_ATTR, stampVolumeLaneHint };
