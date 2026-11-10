/**
 * After dry, catch join recites leftover FFF on the named volume.
 * No place — no run. paintCatchJoinOn calls this so Command / files
 * are not I-01-evaluate-only. Off the entry graph.
 */

export const JOIN_VOLUME_ATTR = "data-join-volume";
export const JOIN_VOLUME_EMPTY_ATTR = "data-join-volume-empty";
export const JOIN_VOLUME_PLACE_ATTR = "data-join-volume-place";
export const JOIN_VOLUME_CODES_ATTR = "data-join-volume-codes";

/**
 * @param {{ catch?: { volumes?: { line?: string, present?: boolean, nodes?: object[] } } }|null|undefined} state
 */
export function joinVolumeLine(state) {
  const catchBlock = state && state.catch && typeof state.catch === "object" ? state.catch : null;
  const vol = catchBlock && catchBlock.volumes && typeof catchBlock.volumes === "object"
    ? catchBlock.volumes
    : null;
  const issue = vol && vol.issue && typeof vol.issue === "object" ? vol.issue : null;
  const pack = issue && issue.pack && typeof issue.pack === "object" ? issue.pack : null;
  const issueLine = String((pack && pack.line) || (issue && issue.line) || "").trim();
  if (issueLine && !/%/.test(issueLine)) return issueLine;
  const line = vol && String(vol.line || "").trim() ? String(vol.line) : "";
  return line && !/%/.test(line) ? line : "";
}

/**
 * Recite leftover FFF on the named volume next to catch join.
 * Never Form 0. Never a painted Fit.
 * @param {HTMLElement|null|undefined} host
 * @param {object|null|undefined} state
 * @param {{ document?: Document }} [opts]
 */
export function paintJoinVolume(host, state, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument;
  if (!doc?.createElement) return null;
  const line = joinVolumeLine(state);
  let el = host.querySelector(`[${JOIN_VOLUME_ATTR}]`);
  if (!line) {
    el?.remove();
    return null;
  }
  if (!el) {
    el = doc.createElement("p");
    el.setAttribute(JOIN_VOLUME_ATTR, "1");
    host.appendChild(el);
  }
  const vol = state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
    ? state.catch.volumes
    : null;
  const issue = vol && vol.issue && typeof vol.issue === "object" ? vol.issue : null;
  const quotingIssue = Boolean(issue && String((issue.pack && issue.pack.line) || issue.line || "").trim() === line);
  if (quotingIssue) {
    const place = String(line.split("·")[0] || "").trim();
    el.setAttribute(JOIN_VOLUME_EMPTY_ATTR, "0");
    if (place) el.setAttribute(JOIN_VOLUME_PLACE_ATTR, place);
    else el.removeAttribute(JOIN_VOLUME_PLACE_ATTR);
    el.removeAttribute(JOIN_VOLUME_CODES_ATTR);
    el.textContent = line;
    return el;
  }
  const first = vol && Array.isArray(vol.nodes) ? vol.nodes[0] : null;
  const present = Boolean(vol && vol.present && first);
  el.setAttribute(JOIN_VOLUME_EMPTY_ATTR, present ? "0" : "1");
  if (present) el.setAttribute(JOIN_VOLUME_PLACE_ATTR, String(first.name || ""));
  else el.removeAttribute(JOIN_VOLUME_PLACE_ATTR);
  const codes = present && Array.isArray(vol.codes)
    ? vol.codes.map((n) => String(n || "").trim()).filter(Boolean)
    : [];
  if (codes.length) el.setAttribute(JOIN_VOLUME_CODES_ATTR, codes.join(" · "));
  else el.removeAttribute(JOIN_VOLUME_CODES_ATTR);
  el.textContent = line;
  return el;
}
