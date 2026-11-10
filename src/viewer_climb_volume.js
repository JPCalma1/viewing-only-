/**
 * Canvas seek of the named event volume (EVENT_VOLUME.md).
 * Exact scene id / place name only. No place — no run.
 * Slack is leftover FFF on that hit. Fit is Approve, never a painted 0.
 * Exact hit flies + highlights via viewer_climb_steer (look-only, never a yank).
 * Loaded after Open, not on the entry graph.
 */

import { tr } from "./i18n.js";
import { applyCanvasChipGate } from "./viewer_climb_chip_gate.js";
// C8: scene_diagnostics is lazy — it must never enter the entry chunk
// (bundle-size gate: entry never rises). Fire-and-forget on paint.
function lazySceneDiagnostics(doc, el, unread) {
  import("./scene_diagnostics.js")
    .then((m) => {
      m.registerSceneChip(doc, el);
      if (unread) m.paintSceneUnread(doc, unread);
    })
    .catch(() => {});
}
import { steerSceneToMove } from "./viewer_climb_steer.js";
import { paintSeeForm } from "./viewer_climb_form.js";
import { volumeHitLine } from "./volume_hit.js";
import { volumeRequirementSeeLine } from "./volume_requirement_face.js";

export const CANVAS_VOLUME_REQUIREMENTS_ATTR = "data-see-volume-requirements";

export const CANVAS_VOLUME_ATTR = "data-see-volume";
export const CANVAS_VOLUME_PLACE_ATTR = "data-see-volume-place";
export const CANVAS_VOLUME_HIT_ATTR = "data-see-volume-hit";
export const CANVAS_VOLUME_STEERED_ATTR = "data-see-volume-steered";
export const CANVAS_VOLUME_SPACES_ATTR = "data-see-volume-spaces";
export const CANVAS_VOLUME_UNREAD_ATTR = "data-see-volume-unread";
export const CANVAS_VOLUME_ROOMS_ATTR = "data-see-volume-rooms";
export const CANVAS_VOLUME_LEAN_ATTR = "data-see-volume-lean";
export const CANVAS_VOLUME_UNDECIDED_ATTR = "data-see-volume-undecided";
export const CANVAS_VOLUME_TYPED_ATTR = "data-see-volume-typed";
export const CANVAS_VOLUME_CODES_ATTR = "data-see-volume-codes";
export const CANVAS_VOLUME_FLOORS_ATTR = "data-see-volume-floors";
export const CANVAS_VOLUME_WALLS_ATTR = "data-see-volume-walls";
export const CANVAS_VOLUME_CEILINGS_ATTR = "data-see-volume-ceilings";
export const CANVAS_VOLUME_HEIGHTS_ATTR = "data-see-volume-heights";
export const CANVAS_VOLUME_AFFLS_ATTR = "data-see-volume-affls";
export const CANVAS_VOLUME_KEYNOTES_ATTR = "data-see-volume-keynotes";
export const CANVAS_VOLUME_LEGEND_ATTR = "data-see-volume-legend";
export const CANVAS_VOLUME_SCHEDULES_ATTR = "data-see-volume-schedules";
export const CANVAS_VOLUME_SPECS_ATTR = "data-see-volume-specs";
export const CANVAS_VOLUME_FIRES_ATTR = "data-see-volume-fires";
export const CANVAS_VOLUME_ACOUSTICS_ATTR = "data-see-volume-acoustics";
export const CANVAS_VOLUME_FIXTURES_ATTR = "data-see-volume-fixtures";
export const CANVAS_VOLUME_PARTITIONS_ATTR = "data-see-volume-partitions";
export const CANVAS_VOLUME_DOORS_ATTR = "data-see-volume-doors";
export const CANVAS_VOLUME_THICKNESSES_ATTR = "data-see-volume-thicknesses";
export const CANVAS_VOLUME_LEVELS_ATTR = "data-see-volume-levels";
export const CANVAS_VOLUME_ADJACENCY_ATTR = "data-see-volume-adjacency";
export const CANVAS_VOLUME_ID = "luxon-scene-volume-hud";
export const CANVAS_VOLUME_STYLE_ID = "luxon-scene-volume-hud-styles";
export const SEEK_NO_PLACE = "seek: no place — no run";
export const SEEK_UNREAD = "seek: {name} unread — mesh has no that volume";
export const SEEK_KIND = "event.volume.seek.v1";
export const CANVAS_VOLUME_EXPLAIN =
  "Does: xeokit seeks the named volume by exact id. Next: Form · Formless · Fix not yet placed on that hit. Basis: no place — no run; never rooms from the mesh; Fit is Approve, not a painted 0.";

let _lastVolumes = null;
let _lastSteerHit = "";

/** Last GET catch.volumes painted on See — Open remembers so paintSeeLeaves is not silent. */
export function lastSeeVolumes() {
  return _lastVolumes;
}

export function clearSeeVolumes() {
  _lastVolumes = null;
  _lastSteerHit = "";
}

/**
 * @param {object|null|undefined} volumes
 */
export function rememberSeeVolumes(volumes) {
  _lastVolumes = volumes && typeof volumes === "object" ? volumes : null;
  return _lastVolumes;
}

const PANE_W =
  "min(560px, calc(100vw - var(--luxon-shell-rail-w, 380px) - 48px))";

const CSS = `
  #${CANVAS_VOLUME_ID} {
    position: fixed;
    left: calc(var(--luxon-shell-gutter, 12px) + ${PANE_W} + 8px);
    bottom: calc(var(--luxon-shell-bottom-h, 48px) + 140px);
    z-index: 4;
    max-width: min(420px, calc(100vw - ${PANE_W} - var(--luxon-shell-rail-w, 380px) - 56px));
    font-size: var(--lux-fs-sm, 0.875rem);
    color: var(--lux-text-2, #b9c1cc);
    background: rgba(22, 25, 31, 0.85);
    padding: 3px 8px;
    border-radius: 6px;
    border: 1px solid #3a4250;
    pointer-events: none;
  }
  body:not(.has-spine) #${CANVAS_VOLUME_ID} { left: 12px; }
  body:has(#luxon_legacy_panels > [id$="_panel"].visible:not(.spine-rehosted)) #${CANVAS_VOLUME_ID},
  body.luxon-work-panel-open #${CANVAS_VOLUME_ID} {
    display: none !important;
  }
`;

function ensureStyles(doc) {
  if (!doc?.head || doc.getElementById(CANVAS_VOLUME_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = CANVAS_VOLUME_STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}

function token(s) {
  return String(s || "").trim().toUpperCase();
}

function windowFromDoc(doc) {
  return (doc && doc.defaultView) || (typeof window !== "undefined" ? window : null);
}

/** Scene object keys on the live viewer — never a name guess. */
export function sceneIdsFromDoc(doc) {
  try {
    const win = windowFromDoc(doc);
    const objects = win && win.__luxon_viewer__ && win.__luxon_viewer__.scene
      ? win.__luxon_viewer__.scene.objects
      : null;
    return objects ? Object.keys(objects) : [];
  } catch {
    return [];
  }
}

/** Live xeokit viewer on the See canvas — never invented. */
export function viewerFromDoc(doc) {
  try {
    const win = windowFromDoc(doc);
    return (win && win.__luxon_viewer__) || null;
  } catch {
    return null;
  }
}

/**
 * Exact-id fly + highlight. No place / unread — never a yank.
 * Same hit on a later paint does not re-fly.
 * @param {object|null} viewer
 * @param {{ hit?: string }|null|undefined} sought
 */
export function steerVolumeOnScene(viewer, sought) {
  const none = { steered: false, kind: "none", targets: [] };
  const hit = sought && sought.hit ? String(sought.hit) : "";
  if (!hit) {
    _lastSteerHit = "";
    return none;
  }
  if (hit === _lastSteerHit) {
    return { steered: true, kind: "objects", targets: [hit] };
  }
  const out = steerSceneToMove(viewer, { objectId: hit });
  if (out.steered) _lastSteerHit = hit;
  return out;
}

function stampList(el, attr, list) {
  const bits = Array.isArray(list)
    ? list.map((n) => String(n || "").trim()).filter(Boolean)
    : [];
  if (bits.length) el.setAttribute(attr, bits.join(" · "));
  else el.removeAttribute(attr);
}

function stampScalar(el, attr, value) {
  const s = String(value || "").trim();
  if (s && s !== "0") el.setAttribute(attr, s);
  else el.removeAttribute(attr);
}

function leftoverBits(leftover) {
  const rec = leftover && typeof leftover === "object" ? leftover : {};
  return ["form", "formless", "fix"]
    .filter((k) => rec[k])
    .map((k) => `${k.charAt(0).toUpperCase()}${k.slice(1)} ${rec[k]}`);
}

/**
 * Exact-match seek: place name or id equals a scene id. Never a substring.
 * @param {{ present?: boolean, nodes?: object[] }|null|undefined} volumes
 * @param {string[]|null|undefined} sceneIds
 */
export function seekVolumeOnScene(volumes, sceneIds) {
  const vol = volumes && typeof volumes === "object" ? volumes : null;
  const named = (vol && Array.isArray(vol.nodes) ? vol.nodes : []).filter(
    (n) => n && typeof n === "object" && String(n.name || "").trim(),
  );
  if (!vol || !vol.present || !named.length) {
    return {
      kind: SEEK_KIND,
      present: false,
      hit: "",
      place: "",
      leftover: {},
      line: SEEK_NO_PLACE,
    };
  }
  const ids = [
    ...new Set((Array.isArray(sceneIds) ? sceneIds : []).map(String).filter(Boolean)),
  ];
  // Every named place can be the one the mesh carries — not only the first.
  let node = named[0];
  let hit = "";
  for (const candidate of named) {
    const forms = Array.isArray(candidate.forms) ? candidate.forms : [];
    const formIds = forms.flatMap((f) =>
      f && typeof f === "object" ? [String(f.name || "").trim(), String(f.id || "").trim()] : [],
    );
    const want = [String(candidate.name || "").trim(), String(candidate.id || "").trim(), ...formIds]
      .map(token)
      .filter(Boolean);
    const found = ids.find((id) => want.includes(token(id)));
    if (found) {
      node = candidate;
      hit = found;
      break;
    }
  }
  const name = String(node.name || "").trim();
  const leftover = node.leftover && typeof node.leftover === "object" ? node.leftover : {};
  const slack = leftoverBits(leftover);
  const undecided = Number(node.undecided) > 0 ? Number(node.undecided) : 0;
  if (!hit) {
    return {
      kind: SEEK_KIND,
      present: true,
      hit: "",
      place: name,
      leftover,
      undecided,
      line: SEEK_UNREAD.replace("{name}", name),
    };
  }
  const bits = [slack.length ? `${slack.join(" · ")} not yet placed` : "Form not yet placed"];
  if (undecided) bits.push(`${undecided} undecided`);
  return {
    kind: SEEK_KIND,
    present: true,
    hit,
    place: name,
    leftover,
    undecided,
    line: `seek: ${name} on ${hit} · ${bits.join(" · ")} — authored kind wins`,
  };
}

/**
 * @param {Document|null} doc
 * @param {{ volumes?: object, sceneIds?: string[] }} [reading]
 */
export function paintSeeVolumeChip(doc, reading = {}) {
  if (!doc?.createElement) return null;
  if (reading.volumes && typeof reading.volumes === "object") {
    rememberSeeVolumes(reading.volumes);
  }
  ensureStyles(doc);
  let el = doc.getElementById(CANVAS_VOLUME_ID);
  if (!el) {
    el = doc.createElement("div");
    el.id = CANVAS_VOLUME_ID;
    const canvas = doc.getElementById("xeokit_canvas");
    const parent = (canvas && canvas.parentElement) || doc.body;
    parent.appendChild(el);
  }
  const sought = seekVolumeOnScene(reading.volumes, reading.sceneIds);
  const empty = !sought.present;
  const unread = sought.present && !sought.hit;
  el.setAttribute(CANVAS_VOLUME_ATTR, empty ? "empty" : unread ? "unread" : "1");
  if (sought.place) el.setAttribute(CANVAS_VOLUME_PLACE_ATTR, sought.place);
  else el.removeAttribute(CANVAS_VOLUME_PLACE_ATTR);
  if (sought.hit) el.setAttribute(CANVAS_VOLUME_HIT_ATTR, sought.hit);
  else el.removeAttribute(CANVAS_VOLUME_HIT_ATTR);
  const steered = steerVolumeOnScene(reading.viewer || viewerFromDoc(doc), sought);
  if (steered.steered) el.setAttribute(CANVAS_VOLUME_STEERED_ATTR, "1");
  else el.removeAttribute(CANVAS_VOLUME_STEERED_ATTR);
  const vol = reading.volumes && typeof reading.volumes === "object" ? reading.volumes : {};
  stampList(el, CANVAS_VOLUME_SPACES_ATTR, vol.spaces);
  stampList(el, CANVAS_VOLUME_UNREAD_ATTR, vol.unread_spaces);
  stampList(el, CANVAS_VOLUME_ROOMS_ATTR, vol.rooms);
  stampList(el, CANVAS_VOLUME_LEAN_ATTR, leftoverBits(vol.leans));
  stampScalar(el, CANVAS_VOLUME_UNDECIDED_ATTR, vol.undecided);
  stampScalar(el, CANVAS_VOLUME_TYPED_ATTR, Array.isArray(vol.nodes) && vol.nodes[0] && vol.nodes[0].typed_as);
  stampList(el, CANVAS_VOLUME_CODES_ATTR, vol.codes);
  stampList(el, CANVAS_VOLUME_FLOORS_ATTR, vol.floors);
  stampList(el, CANVAS_VOLUME_WALLS_ATTR, vol.walls);
  stampList(el, CANVAS_VOLUME_CEILINGS_ATTR, vol.ceilings);
  stampList(el, CANVAS_VOLUME_HEIGHTS_ATTR, vol.heights);
  stampList(el, CANVAS_VOLUME_AFFLS_ATTR, vol.affls);
  stampList(el, CANVAS_VOLUME_KEYNOTES_ATTR, vol.keynotes);
  stampList(el, CANVAS_VOLUME_LEGEND_ATTR, vol.legend);
  stampList(el, CANVAS_VOLUME_SCHEDULES_ATTR, vol.schedules);
  stampList(el, CANVAS_VOLUME_SPECS_ATTR, vol.specs);
  stampList(el, CANVAS_VOLUME_FIRES_ATTR, vol.fires);
  stampList(el, CANVAS_VOLUME_ACOUSTICS_ATTR, vol.acoustics);
  stampList(el, CANVAS_VOLUME_FIXTURES_ATTR, vol.fixtures);
  stampList(el, CANVAS_VOLUME_PARTITIONS_ATTR, vol.partitions);
  stampList(el, CANVAS_VOLUME_DOORS_ATTR, vol.doors);
  stampList(el, CANVAS_VOLUME_THICKNESSES_ATTR, vol.thicknesses);
  stampScalar(el, CANVAS_VOLUME_LEVELS_ATTR, vol.levels);
  stampScalar(el, CANVAS_VOLUME_ADJACENCY_ATTR, vol.adjacency);
  paintSeeForm(el, vol, reading.sceneIds);
  void import("./viewer_climb_vendor.js")
    .then((m) => m.paintSeeVendor(el, vol))
    .catch(() => {});
  void import("./viewer_climb_form_seek.js")
    .then((m) => m.paintSeeFormSeek(el, vol, reading.sceneIds))
    .catch(() => {});
  el.setAttribute("data-see-explain", tr(CANVAS_VOLUME_EXPLAIN));
  let said = sought.present && sought.hit
    ? volumeHitLine(reading.volumes) || sought.line
    : !sought.present
      ? tr(SEEK_NO_PLACE)
      : tr(SEEK_UNREAD).replace("{name}", String(sought.place || "").trim());
  const reqLine = volumeRequirementSeeLine(vol);
  if (reqLine) {
    el.setAttribute(CANVAS_VOLUME_REQUIREMENTS_ATTR, reqLine);
    said = `${said} · ${reqLine}`;
  } else {
    el.removeAttribute(CANVAS_VOLUME_REQUIREMENTS_ATTR);
  }
  el.textContent = said;
  el.setAttribute("aria-label", said);
  // C8: the `seek:` line is an internals token — it lives behind the
  // Diagnostics pill; an unread read keeps a plain sentence + its fix.
  lazySceneDiagnostics(doc, el, {
    key: "volume",
    sentence:
      sought.present && !sought.hit
        ? tr("{name} is not on this scene — the volume could not be read.").replace(
            "{name}",
            String(sought.place || "").trim(),
          )
        : "",
    door: "versions",
    label: tr("Open Versions →"),
  });
  applyCanvasChipGate(doc);
  return el;
}

export default {
  CANVAS_VOLUME_ATTR,
  CANVAS_VOLUME_EXPLAIN,
  CANVAS_VOLUME_HIT_ATTR,
  CANVAS_VOLUME_ID,
  CANVAS_VOLUME_PLACE_ATTR,
  CANVAS_VOLUME_STEERED_ATTR,
  CANVAS_VOLUME_SPACES_ATTR,
  CANVAS_VOLUME_UNREAD_ATTR,
  CANVAS_VOLUME_ROOMS_ATTR,
  CANVAS_VOLUME_LEAN_ATTR,
  CANVAS_VOLUME_UNDECIDED_ATTR,
  CANVAS_VOLUME_TYPED_ATTR,
  CANVAS_VOLUME_CODES_ATTR,
  CANVAS_VOLUME_FLOORS_ATTR,
  CANVAS_VOLUME_WALLS_ATTR,
  CANVAS_VOLUME_CEILINGS_ATTR,
  CANVAS_VOLUME_HEIGHTS_ATTR,
  CANVAS_VOLUME_AFFLS_ATTR,
  CANVAS_VOLUME_KEYNOTES_ATTR,
  CANVAS_VOLUME_LEGEND_ATTR,
  CANVAS_VOLUME_SCHEDULES_ATTR,
  CANVAS_VOLUME_SPECS_ATTR,
  CANVAS_VOLUME_FIRES_ATTR,
  CANVAS_VOLUME_ACOUSTICS_ATTR,
  CANVAS_VOLUME_FIXTURES_ATTR,
  CANVAS_VOLUME_PARTITIONS_ATTR,
  CANVAS_VOLUME_DOORS_ATTR,
  CANVAS_VOLUME_THICKNESSES_ATTR,
  CANVAS_VOLUME_LEVELS_ATTR,
  CANVAS_VOLUME_ADJACENCY_ATTR,
  SEEK_NO_PLACE,
  clearSeeVolumes,
  lastSeeVolumes,
  paintSeeVolumeChip,
  rememberSeeVolumes,
  sceneIdsFromDoc,
  seekVolumeOnScene,
  steerVolumeOnScene,
  viewerFromDoc,
};
