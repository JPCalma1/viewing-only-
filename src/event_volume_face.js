/**
 * Event volume — leftover FFF on a named place (EVENT_VOLUME.md).
 * Not on the production graph — I-01 import()s this leaf from /src/.
 */

export const VOLUME_ATTR = "data-event-volume";
export const VOLUME_EMPTY_ATTR = "data-event-volume-empty";
export const VOLUME_PLACE_ATTR = "data-event-volume-place";
export const VOLUME_ENVELOPE_ATTR = "data-event-volume-envelope";
export const VOLUME_ROOMS_ATTR = "data-event-volume-rooms";
export const VOLUME_TYPED_ATTR = "data-event-volume-typed";

/**
 * @param {{ volumes?: { present?: boolean, line?: string, nodes?: object[] } }|null|undefined} catchBlock
 */
export function volumeLine(catchBlock) {
  const vol = catchBlock && catchBlock.volumes && typeof catchBlock.volumes === "object"
    ? catchBlock.volumes
    : null;
  return vol && String(vol.line || "").trim() ? String(vol.line) : "";
}

function volumeRooms(vol) {
  if (vol && Array.isArray(vol.rooms)) {
    return vol.rooms.map((n) => String(n || "").trim()).filter(Boolean);
  }
  const nodes = vol && Array.isArray(vol.nodes) ? vol.nodes : [];
  return nodes
    .filter((n) => n && n.kind === "room")
    .map((n) => String(n.name || "").trim())
    .filter(Boolean);
}

/**
 * @param {HTMLElement|null|undefined} host
 * @param {{ catch?: object }|null|undefined} state
 * @param {{ document?: Document }} [opts]
 */
export function paintEventVolumeOn(host, state, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument;
  const block = state && state.catch && typeof state.catch === "object" ? state.catch : null;
  const line = volumeLine(block);
  const vol = block && block.volumes && typeof block.volumes === "object" ? block.volumes : null;
  const first = vol && Array.isArray(vol.nodes) ? vol.nodes[0] : null;
  let el = host.querySelector(`[${VOLUME_ATTR}]`);
  if (!el) {
    el = doc.createElement("p");
    el.setAttribute(VOLUME_ATTR, "1");
    el.className = "event-volume-line";
    host.appendChild(el);
  }
  const present = Boolean(vol && vol.present && first);
  el.setAttribute(VOLUME_EMPTY_ATTR, present ? "0" : "1");
  if (present) {
    el.setAttribute(VOLUME_PLACE_ATTR, String(first.name || ""));
    const env = first.envelope && typeof first.envelope === "object" ? first.envelope : null;
    const kind = env && env.present ? String(env.kind || "").trim() : "";
    el.setAttribute(
      VOLUME_ENVELOPE_ATTR,
      kind === "typical" || kind === "authored" ? kind : "unread",
    );
    const rooms = volumeRooms(vol);
    if (rooms.length) el.setAttribute(VOLUME_ROOMS_ATTR, rooms.join(" · "));
    else el.removeAttribute(VOLUME_ROOMS_ATTR);
    const typed = String(first.typed_as || "").trim();
    if (typed) el.setAttribute(VOLUME_TYPED_ATTR, typed);
    else el.removeAttribute(VOLUME_TYPED_ATTR);
  } else {
    el.removeAttribute(VOLUME_PLACE_ATTR);
    el.removeAttribute(VOLUME_ENVELOPE_ATTR);
    el.removeAttribute(VOLUME_ROOMS_ATTR);
    el.removeAttribute(VOLUME_TYPED_ATTR);
  }
  el.textContent = line;
  return el;
}
