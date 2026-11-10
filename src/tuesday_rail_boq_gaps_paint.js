/**
 * Stamp Command BOQ cost gaps from GET catch.volumes.boq_gaps.
 * import() via tuesday_rail_volume_paint — not on the entry graph.
 * Never a chart. Never a total. Lab stays lab.
 */

export const BOQ_GAPS_ATTR = "data-event-volume-boq-gaps";
export const BOQ_MOVE_ATTR = "data-event-volume-boq-move";
export const BOQ_LAB_ATTR = "data-event-volume-boq-lab";

const DROP = [BOQ_GAPS_ATTR, BOQ_MOVE_ATTR, BOQ_LAB_ATTR];

function _clear(el) {
  for (const attr of DROP) el.removeAttribute(attr);
  return el;
}

/**
 * @param {HTMLElement|null|undefined} el
 * @param {object|null|undefined} state
 */
export function stampVolumeBoqGaps(el, state) {
  if (!el) return el;
  const vol =
    state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
      ? state.catch.volumes
      : null;
  const rows = Array.isArray(vol && vol.boq_gaps) ? vol.boq_gaps : [];
  const says = rows.map((r) => String((r && r.say) || "").trim()).filter(Boolean);
  const moves = [];
  const seen = new Set();
  for (const row of rows) {
    const move = String((row && row.first_move) || "").trim();
    if (!move || seen.has(move)) continue;
    seen.add(move);
    moves.push(move);
  }
  if (!says.length) return _clear(el);
  el.setAttribute(BOQ_GAPS_ATTR, says.join(" · "));
  if (moves.length) el.setAttribute(BOQ_MOVE_ATTR, moves.join(" · "));
  else el.removeAttribute(BOQ_MOVE_ATTR);
  el.setAttribute(BOQ_LAB_ATTR, "1");
  return el;
}

export default { stampVolumeBoqGaps };
