/**
 * Stamp finish-schedule rooms + typed_as on the Command volume line.
 * import() via tuesday_rail_volume_paint — not on the entry graph.
 */

const P = "data-event-volume-";
export const VOLUME_ROOMS_ATTR = `${P}rooms`;
export const VOLUME_TYPED_ATTR = `${P}typed`;
export const VOLUME_UNDECIDED_ATTR = `${P}undecided`;
export const VOLUME_LEAN_ATTR = `${P}lean`;
export const VOLUME_FLOORS_ATTR = `${P}floors`;
export const VOLUME_WALLS_ATTR = `${P}walls`;
export const VOLUME_CEILINGS_ATTR = `${P}ceilings`;
export const VOLUME_HEIGHTS_ATTR = `${P}heights`;
export const VOLUME_AFFLS_ATTR = `${P}affls`;
export const VOLUME_CODES_ATTR = `${P}codes`;
export const VOLUME_KEYNOTES_ATTR = `${P}keynotes`;
export const VOLUME_SPECS_ATTR = `${P}specs`;
export const VOLUME_FIRES_ATTR = `${P}fires`;
export const VOLUME_ACOUSTICS_ATTR = `${P}acoustics`;
export const VOLUME_FIXTURES_ATTR = `${P}fixtures`;
export const VOLUME_PARTITIONS_ATTR = `${P}partitions`;
export const VOLUME_DOORS_ATTR = `${P}doors`;
export const VOLUME_THICKNESSES_ATTR = `${P}thicknesses`;
export const VOLUME_ADJACENCY_ATTR = `${P}adjacency`;
export const VOLUME_LEVELS_ATTR = `${P}levels`;
export const VOLUME_LEGEND_ATTR = `${P}legend`;
export const VOLUME_SCHEDULES_ATTR = `${P}schedules`;

const DROP = [
  VOLUME_ROOMS_ATTR,
  VOLUME_TYPED_ATTR,
  VOLUME_UNDECIDED_ATTR,
  VOLUME_LEAN_ATTR,
  VOLUME_FLOORS_ATTR,
  VOLUME_WALLS_ATTR,
  VOLUME_CEILINGS_ATTR,
  VOLUME_HEIGHTS_ATTR,
  VOLUME_AFFLS_ATTR,
  VOLUME_CODES_ATTR,
  VOLUME_KEYNOTES_ATTR,
  VOLUME_SPECS_ATTR,
  VOLUME_FIRES_ATTR,
  VOLUME_ACOUSTICS_ATTR,
  VOLUME_FIXTURES_ATTR,
  VOLUME_PARTITIONS_ATTR,
  VOLUME_DOORS_ATTR,
  VOLUME_THICKNESSES_ATTR,
  VOLUME_ADJACENCY_ATTR,
  VOLUME_LEVELS_ATTR,
  VOLUME_LEGEND_ATTR,
  VOLUME_SCHEDULES_ATTR,
];

const LISTS = [
  [VOLUME_FLOORS_ATTR, "floors"],
  [VOLUME_WALLS_ATTR, "walls"],
  [VOLUME_CEILINGS_ATTR, "ceilings"],
  [VOLUME_HEIGHTS_ATTR, "heights"],
  [VOLUME_AFFLS_ATTR, "affls"],
  [VOLUME_CODES_ATTR, "codes"],
  [VOLUME_KEYNOTES_ATTR, "keynotes"],
  [VOLUME_SPECS_ATTR, "specs"],
  [VOLUME_FIRES_ATTR, "fires"],
  [VOLUME_ACOUSTICS_ATTR, "acoustics"],
  [VOLUME_FIXTURES_ATTR, "fixtures"],
  [VOLUME_PARTITIONS_ATTR, "partitions"],
  [VOLUME_DOORS_ATTR, "doors"],
  [VOLUME_THICKNESSES_ATTR, "thicknesses"],
  [VOLUME_LEGEND_ATTR, "legend"],
  [VOLUME_SCHEDULES_ATTR, "schedules"],
];

function volumeRooms(vol) {
  const dropped = new Set(
    (vol && vol.gaps && Array.isArray(vol.gaps.rooms_removed) ? vol.gaps.rooms_removed : [])
      .map((n) => String(n || "").trim())
      .filter(Boolean),
  );
  let rooms;
  if (vol && Array.isArray(vol.rooms)) {
    rooms = vol.rooms.map((n) => String(n || "").trim()).filter(Boolean);
  } else {
    const nodes = vol && Array.isArray(vol.nodes) ? vol.nodes : [];
    rooms = nodes
      .filter((n) => n && n.kind === "room")
      .map((n) => String(n.name || "").trim())
      .filter(Boolean);
  }
  return rooms.filter((n) => !dropped.has(n));
}

function stampList(el, attr, list) {
  const bits = Array.isArray(list)
    ? list.map((n) => String(n || "").trim()).filter(Boolean)
    : [];
  if (bits.length) el.setAttribute(attr, bits.join(" · "));
  else el.removeAttribute(attr);
}

/**
 * @param {HTMLElement|null|undefined} el
 * @param {object|null|undefined} state
 */
export function stampVolumeRooms(el, state) {
  if (!el) return el;
  const vol = state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
    ? state.catch.volumes
    : null;
  const first = vol && Array.isArray(vol.nodes) ? vol.nodes[0] : null;
  const present = Boolean(vol && vol.present && first);
  if (!present) {
    for (const attr of DROP) el.removeAttribute(attr);
    return el;
  }
  stampList(el, VOLUME_ROOMS_ATTR, volumeRooms(vol));
  const typed = String(first.typed_as || "").trim();
  if (typed) el.setAttribute(VOLUME_TYPED_ATTR, typed);
  else el.removeAttribute(VOLUME_TYPED_ATTR);
  const undecided = Number(vol.undecided || 0);
  if (undecided > 0) el.setAttribute(VOLUME_UNDECIDED_ATTR, String(undecided));
  else el.removeAttribute(VOLUME_UNDECIDED_ATTR);
  const leans = vol.leans && typeof vol.leans === "object" ? vol.leans : {};
  stampList(
    el,
    VOLUME_LEAN_ATTR,
    ["form", "formless", "fix"].filter((k) => leans[k]).map((k) => `${k.charAt(0).toUpperCase()}${k.slice(1)} ${leans[k]}`),
  );
  for (const [attr, key] of LISTS) stampList(el, attr, vol[key]);
  const adjacency = String(vol.adjacency || "").trim();
  if (adjacency && adjacency !== "0") el.setAttribute(VOLUME_ADJACENCY_ATTR, adjacency);
  else el.removeAttribute(VOLUME_ADJACENCY_ATTR);
  const levels = String(vol.levels || "").trim();
  if (levels && levels !== "0") el.setAttribute(VOLUME_LEVELS_ATTR, levels);
  else el.removeAttribute(VOLUME_LEVELS_ATTR);
  return el;
}
