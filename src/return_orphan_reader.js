/**
 * A-RET-dead — Return names a Graph file with no Return line.
 * Pure. Filename is the mill's orphan. Never a % or a ready cell.
 */
import { tr } from "./i18n.js";

export const RETURN_ORPHAN_REASON = "graph_without_line";
export const RETURN_ORPHAN_LINE =
  "Return waits — Graph has {file} with no Return line — a named human Returns or removes it";
export const RETURN_ORPHAN_LINE_UNNAMED =
  "Return waits — Graph has a file with no Return line — a named human Returns or removes it";

function _bit(value) {
  return String(value ?? "").trim();
}

function _fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => _bit(vars[key]));
}

/**
 * @param {unknown} step Tuesday Return step
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function returnOrphanLine(step, tr_ = tr) {
  const blob = step && typeof step === "object" ? step : {};
  if (_bit(blob.reason) !== RETURN_ORPHAN_REASON) return "";
  const file = _bit(blob.orphan);
  if (/%/.test(file)) return "";
  if (file) {
    const line = _fill(tr_(RETURN_ORPHAN_LINE), { file });
    return /%/.test(line) ? "" : line;
  }
  return tr_(RETURN_ORPHAN_LINE_UNNAMED);
}

export default { RETURN_ORPHAN_REASON, RETURN_ORPHAN_LINE, RETURN_ORPHAN_LINE_UNNAMED, returnOrphanLine };
