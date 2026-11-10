/**
 * Stamp STEP OCC unread on the Command volume line.
 * import() via tuesday_rail_volume_paint — not on the entry graph.
 */
export const VOLUME_STEP_UNREAD_ATTR = "data-event-volume-step-unread";

export function stampVolumeStepUnread(el, state) {
  if (!el) return el;
  const vol =
    state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
      ? state.catch.volumes
      : null;
  const line = String((vol && vol.step_unread_line) || "").trim();
  if (line) el.setAttribute(VOLUME_STEP_UNREAD_ATTR, line);
  else el.removeAttribute(VOLUME_STEP_UNREAD_ATTR);
  return el;
}

export default { VOLUME_STEP_UNREAD_ATTR, stampVolumeStepUnread };
