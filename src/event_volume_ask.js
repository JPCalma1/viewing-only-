/**
 * "What leftover on that volume" — zero-token recital of GET catch.volumes
 * (EVENT_VOLUME.md). Reads the last painted state; never a second fetch,
 * never an invented place, never a painted Fit.
 */
import { lastRuntimeState } from "./runtime_state_face.js";
import { matchVolumeRoomAsk, volumeRoomLine } from "./volume_ask.js";

function _faceLine(line, tr_ = (s) => s) {
  return String(line || "")
    .replace(/\bleftover unread\b/gi, tr_("Form not yet placed"))
    .replace(/\bleftover (Form|Formless|Fix) (\d+)\b/gi, (_, kind, n) =>
      tr_("{kind} {n} not yet placed").replace("{kind}", kind).replace("{n}", n),
    )
    .replace(/\bleftover\s+/gi, "")
    .replace(/\bwants\b/gi, tr_("still missing"))
    .replace(/\bdry\b/gi, tr_("read"));
}

export const VOLUME_ASKS = Object.freeze([
  "what volume",
  "which place",
  "anong volume",
]);

export const VOLUME_NOT_READ_YET =
  "No volume read yet — open Platform Command; it names the place and the Form · Formless · Fix not yet placed on it.";

/**
 * @param {string} text
 * @returns {boolean}
 */
export function matchVolumeAsk(text) {
  const t = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
  if (!t) return false;
  if (/\bwhat volume\b/.test(t) || /\bwhich (?:place|volume|room)\b/.test(t)) return true;
  if (/\bleftover (?:on|fff)\b/.test(t)) return true;
  if (/\bano(?:ng)? (?:ang )?volume\b/.test(t) || /\baling (?:kwarto|silid)\b/.test(t)) return true;
  if (matchVolumeRoomAsk(t)) return true;
  return false;
}

/**
 * The same `Volume:` line the Command board painted, or "" when unread.
 * A room ask recites the thread sentence from that GET — never the extras wall.
 * @param {(s: string) => string} [tr_]
 * @param {string} [ask]
 */
export function volumeRecital(tr_ = (s) => s, ask = "") {
  const state = lastRuntimeState();
  if (matchVolumeRoomAsk(ask)) {
    const thread = volumeRoomLine(state);
    return thread && !/%/.test(thread) ? thread : "";
  }
  const block = state && state.catch && typeof state.catch === "object" ? state.catch : null;
  const vol = block && block.volumes && typeof block.volumes === "object" ? block.volumes : null;
  const line = vol && String(vol.line || "").trim() ? String(vol.line) : "";
  if (!line || /%/.test(line)) return "";
  const said = _faceLine(line, tr_);
  const recited = `${tr_("Volume:")} ${said.replace(/^Volume:\s*/, "")}`;
  const named = (list) =>
    Array.isArray(list)
      ? list.map((n) => String(n || "").trim()).filter(Boolean)
      : [];
  const one = (value) => {
    const s = String(value || "").trim();
    return s && s !== "0" ? [s] : [];
  };
  const extras = [
    ...named(vol.floors),
    ...named(vol.walls),
    ...named(vol.ceilings),
    ...named(vol.heights),
    ...named(vol.affls),
    ...named(vol.keynotes),
    ...named(vol.legend),
    ...named(vol.schedules),
    ...named(vol.specs),
    ...named(vol.fires),
    ...named(vol.acoustics),
    ...named(vol.fixtures),
    ...named(vol.partitions),
    ...named(vol.doors),
    ...named(vol.thicknesses),
    ...one(vol.levels),
    ...one(vol.adjacency),
    ...named(vol.unread_spaces),
    ...named(vol.codes),
    ...named(vol.spaces),
    ...one(Number(vol.leans && vol.leans.formless) > 0 ? `Formless ${vol.leans.formless}` : ""),
    ...one(Array.isArray(vol.nodes) && vol.nodes[0] && vol.nodes[0].typed_as),
  ];
  if (!extras.length) return recited;
  return `${recited} · ${extras.join(" · ")}`;
}

export default { VOLUME_ASKS, VOLUME_NOT_READ_YET, matchVolumeAsk, volumeRecital };
