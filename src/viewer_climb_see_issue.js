/**
 * See of a re-issue — stale before the dry; changed volume after.
 * import() via tuesday_rail_open_clock — not on the entry graph.
 * Exact place only. Never rooms from the mesh. Never a painted 0.
 */

export const SEE_STALE_ATTR = "data-see-volume-stale";
export const SEE_DELTA_ATTR = "data-see-volume-delta";
export const SEE_DELTA_PLACE_ATTR = "data-see-volume-delta-place";
export const SEE_STALE_LINE = "stale — Rev B arrived, dry pending";

export function seeStaleLine(graphAsOf, dryAsOf) {
  const graph = String(graphAsOf || "").trim();
  const dry = String(dryAsOf || "").trim();
  if (!graph || !dry || graph === dry || graph.includes("%")) return "";
  return graph === "Rev B" ? SEE_STALE_LINE : `stale — ${graph} arrived, dry pending`;
}

function _hud(doc) {
  return doc && doc.getElementById ? doc.getElementById("luxon-scene-volume-hud") : null;
}

/**
 * @param {HTMLElement|null|undefined} el
 * @param {string} line
 */
export function stampSeeStale(el, line) {
  if (!el) return el;
  const spoken = String(line || "").trim();
  if (!spoken || /%/.test(spoken)) {
    el.removeAttribute(SEE_STALE_ATTR);
    return el;
  }
  el.setAttribute(SEE_STALE_ATTR, spoken);
  el.removeAttribute(SEE_DELTA_ATTR);
  el.removeAttribute(SEE_DELTA_PLACE_ATTR);
  return el;
}

/**
 * @param {HTMLElement|null|undefined} el
 * @param {{ place?: string, count?: number }|null|undefined} delta
 */
export function stampSeeDelta(el, delta) {
  if (!el) return el;
  const place = String((delta && delta.place) || "").trim();
  const count = Number((delta && delta.count) || 0);
  if (!place || count < 1) {
    el.removeAttribute(SEE_DELTA_ATTR);
    el.removeAttribute(SEE_DELTA_PLACE_ATTR);
    return el;
  }
  el.setAttribute(SEE_DELTA_ATTR, String(count));
  el.setAttribute(SEE_DELTA_PLACE_ATTR, place);
  el.removeAttribute(SEE_STALE_ATTR);
  return el;
}

/**
 * Changed nodes first so See seeks the moved room. Exact names only.
 * @param {object|null|undefined} volumes
 */
export function volumesChangedFirst(volumes) {
  if (!volumes || !Array.isArray(volumes.nodes)) return volumes;
  const nodes = [...volumes.nodes];
  nodes.sort((a, b) => Number(Boolean(b && b.delta)) - Number(Boolean(a && a.delta)));
  return { ...volumes, nodes };
}

/**
 * @param {Document|null|undefined} doc
 * @param {{ catch?: { issue?: { as_of?: string }, volumes?: { issue?: { see?: object } } } }|null|undefined} state
 * @param {{ graphAsOf?: string }} [opts]
 */
export function paintSeeIssue(doc, state, opts = {}) {
  const el = _hud(doc);
  if (!el) return null;
  const dryAsOf = String((state && state.catch && state.catch.issue && state.catch.issue.as_of) || "").trim();
  const stale = seeStaleLine(opts.graphAsOf, dryAsOf);
  const see = state && state.catch && state.catch.volumes && state.catch.volumes.issue
    && state.catch.volumes.issue.see;
  const delta = see && see.delta && typeof see.delta === "object" ? see.delta : null;
  if (stale) return stampSeeStale(el, stale);
  return stampSeeDelta(el, delta);
}

export default { paintSeeIssue, seeStaleLine, stampSeeDelta, stampSeeStale, volumesChangedFirst };
