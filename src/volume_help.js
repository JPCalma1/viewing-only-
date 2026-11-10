/**
 * WELL 14 — thread help is the BASIS (file · rev · door). Pure.
 * Never a definition. Never a glossary. Never a % or a sum.
 */
import { tr } from "./i18n.js";
import { VOLUME_AS_OF, VOLUME_AS_OF_UNREAD } from "./volume_reader.js";

export const VOLUME_HELP = "from {file} · {when} · {door}";
export const VOLUME_HELP_FILE_UNREAD = "file not read";
export const VOLUME_HELP_DOOR_UNREAD = "door not read";

function _bit(value) {
  return String(value ?? "").trim();
}

function _fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => _bit(vars[key]));
}

function _volumes(state) {
  if (!state || typeof state !== "object") return null;
  const catchBlock = state.catch && typeof state.catch === "object" ? state.catch : null;
  if (catchBlock && catchBlock.volumes && typeof catchBlock.volumes === "object") {
    return catchBlock.volumes;
  }
  if (state.volumes && typeof state.volumes === "object") return state.volumes;
  return null;
}

function _file(vol) {
  const form = vol && vol.form && typeof vol.form === "object" ? vol.form : {};
  const boq = vol && vol.boq && typeof vol.boq === "object" ? vol.boq : {};
  const named = _bit(form.source || vol.boq_source || boq.source);
  if (/%/.test(named)) return null;
  return named;
}

function _rev(state, vol) {
  const catchBlock = state && state.catch && typeof state.catch === "object" ? state.catch : null;
  const issue = catchBlock && catchBlock.issue && typeof catchBlock.issue === "object"
    ? catchBlock.issue
    : vol && vol.issue && typeof vol.issue === "object"
      ? vol.issue
      : null;
  const rev = _bit(issue && issue.as_of);
  if (/%/.test(rev)) return null;
  return rev;
}

function _door(vol) {
  const form = vol && vol.form && typeof vol.form === "object" ? vol.form : {};
  const lane = _bit(form.lane || vol.lane).toLowerCase();
  if (lane === "feed") return "Feed";
  if (lane === "catalog") return "Catalog";
  if (lane === "rcd") return "intent";
  if (lane === "return") return "Return";
  return "";
}

/**
 * @param {object|null|undefined} state
 * @param {(s: string) => string} [tr_]
 */
export function volumeHelpLine(state, tr_ = tr) {
  const vol = _volumes(state);
  if (!vol) return "";
  const fileNamed = _file(vol);
  const rev = _rev(state, vol);
  if (fileNamed === null || rev === null) return "";
  const file = fileNamed || tr_(VOLUME_HELP_FILE_UNREAD);
  const when = rev ? _fill(tr_(VOLUME_AS_OF), { rev }) : tr_(VOLUME_AS_OF_UNREAD);
  const door = _door(vol) || tr_(VOLUME_HELP_DOOR_UNREAD);
  const line = _fill(tr_(VOLUME_HELP), { file, when, door });
  return line && !/%/.test(line) ? line : "";
}

export default { VOLUME_HELP, volumeHelpLine };
