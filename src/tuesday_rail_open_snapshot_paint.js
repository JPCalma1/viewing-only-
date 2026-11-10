/**
 * Stamp mill Open snapshot beside the Open cell.
 * import() via paintRailOpen — not on the entry graph.
 */
import { openSnapshotLine } from "./open_snapshot_face.js";

export const OPEN_SNAPSHOT_ROLE = "tuesday-open-snapshot";

function _bit(value) {
  return String(value ?? "").trim();
}

/**
 * Ready Open snapshot a first-week reader can say. Empty · 0 · % stay unread.
 * @param {unknown} step
 * @returns {string}
 */
export function openSnapshotVisible(step) {
  const blob = step && typeof step === "object" ? step : {};
  const mu = _bit(blob.as_of);
  if (!mu || mu === "0" || /%/.test(mu)) return "";
  const rich = blob.richness && typeof blob.richness === "object" ? blob.richness : {};
  const clock = _bit(rich.as_of);
  if (clock === "0" || /%/.test(clock)) return "";
  const line = openSnapshotLine(blob);
  if (!line || line === "0" || /%/.test(line)) return "";
  return line;
}

/**
 * @param {HTMLElement|null|undefined} el  Open rail cell
 * @param {object|null|undefined} step
 * @param {{ document?: Document }} [opts]
 */
export function stampOpenSnapshot(el, step, opts = {}) {
  const doc = opts.document || el?.ownerDocument;
  if (!el || !doc?.createElement) return null;
  const host = el.parentElement || el;
  const line = openSnapshotVisible(step);
  let note = host.querySelector(`[data-role='${OPEN_SNAPSHOT_ROLE}']`);
  if (!line) {
    note?.remove();
    return null;
  }
  if (!note) {
    note = doc.createElement("p");
    note.setAttribute("data-role", OPEN_SNAPSHOT_ROLE);
    if (el.insertAdjacentElement) el.insertAdjacentElement("afterend", note);
    else host.appendChild(note);
  }
  note.textContent = line;
  return note;
}

export default { OPEN_SNAPSHOT_ROLE, openSnapshotVisible, stampOpenSnapshot };
