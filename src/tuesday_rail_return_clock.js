/**
 * E8 — Return pack names this walk's dry / ticket.
 * After Approve, the pack recites leftover FFF on the named volume.
 * Not on the entry graph — I-01 and tests import this leaf.
 */

export const PACK_VOLUME_ATTR = "data-pack-volume";
export const PACK_VOLUME_EMPTY_ATTR = "data-pack-volume-empty";
export const PACK_VOLUME_PLACE_ATTR = "data-pack-volume-place";
export const PACK_VOLUME_LEFTOVER_ATTR = "data-pack-volume-leftover";
export const PACK_VOLUME_CODES_ATTR = "data-pack-volume-codes";

/**
 * @param {{ catch?: { volumes?: { line?: string, present?: boolean, nodes?: object[], issue?: { pack?: { line?: string }, line?: string } } } }|null|undefined} state
 */
export function packVolumeLine(state) {
  const catchBlock = state && state.catch && typeof state.catch === "object" ? state.catch : null;
  const vol = catchBlock && catchBlock.volumes && typeof catchBlock.volumes === "object"
    ? catchBlock.volumes
    : null;
  const issue = vol && vol.issue && typeof vol.issue === "object" ? vol.issue : null;
  const pack = issue && issue.pack && typeof issue.pack === "object" ? issue.pack : null;
  const issueLine = String((pack && pack.line) || "").trim();
  if (issueLine && !/%/.test(issueLine)) return issueLine;
  const line = vol && String(vol.line || "").trim() ? String(vol.line) : "";
  return line && !/%/.test(line) ? line : "";
}

/**
 * Pack quotes leftover FFF on the named volume. No place — no run. Never Fit 0.
 * @param {HTMLElement|null|undefined} host
 * @param {object|null|undefined} state
 * @param {{ document?: Document }} [opts]
 */
export function paintPackVolume(host, state, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument;
  if (!doc?.createElement) return null;
  const line = packVolumeLine(state);
  const all = [...doc.querySelectorAll(`[${PACK_VOLUME_ATTR}]`)];
  let el = all[0] || null;
  for (const extra of all.slice(1)) extra.remove();
  if (!line) {
    el?.remove();
    return null;
  }
  if (!el) {
    el = doc.createElement("p");
    el.setAttribute(PACK_VOLUME_ATTR, "1");
    host.appendChild(el);
  } else if (el.parentElement !== host) {
    host.appendChild(el);
  }
  const vol = state && state.catch && state.catch.volumes && typeof state.catch.volumes === "object"
    ? state.catch.volumes
    : null;
  const issue = vol && vol.issue && typeof vol.issue === "object" ? vol.issue : null;
  const pack = issue && issue.pack && typeof issue.pack === "object" ? issue.pack : null;
  const quotingIssue = Boolean(pack && String(pack.line || "").trim() === line);
  if (quotingIssue) {
    const place = String(line.split("·")[0] || "").trim();
    el.setAttribute(PACK_VOLUME_EMPTY_ATTR, "0");
    if (place) el.setAttribute(PACK_VOLUME_PLACE_ATTR, place);
    else el.removeAttribute(PACK_VOLUME_PLACE_ATTR);
    el.removeAttribute(PACK_VOLUME_LEFTOVER_ATTR);
    el.removeAttribute(PACK_VOLUME_CODES_ATTR);
    el.textContent = line;
    return el;
  }
  const first = vol && Array.isArray(vol.nodes) ? vol.nodes[0] : null;
  const present = Boolean(vol && vol.present && first);
  el.setAttribute(PACK_VOLUME_EMPTY_ATTR, present ? "0" : "1");
  if (present) el.setAttribute(PACK_VOLUME_PLACE_ATTR, String(first.name || ""));
  else el.removeAttribute(PACK_VOLUME_PLACE_ATTR);
  const leftover = present && first.leftover && typeof first.leftover === "object"
    ? first.leftover
    : {};
  const bits = ["form", "formless", "fix"].filter((k) => leftover[k]).map((k) => {
    const label = `${k.charAt(0).toUpperCase()}${k.slice(1)}`;
    return `${label} ${leftover[k]}`;
  });
  if (bits.length) el.setAttribute(PACK_VOLUME_LEFTOVER_ATTR, bits.join(" · "));
  else el.removeAttribute(PACK_VOLUME_LEFTOVER_ATTR);
  const codes = present && Array.isArray(vol.codes)
    ? vol.codes.map((n) => String(n || "").trim()).filter(Boolean)
    : [];
  if (codes.length) el.setAttribute(PACK_VOLUME_CODES_ATTR, codes.join(" · "));
  else el.removeAttribute(PACK_VOLUME_CODES_ATTR);
  el.textContent = line;
  return el;
}

export function attachReturnClock(el, step) {
  if (!el || !step || step.id !== "return") return el;
  const dry = String(step.dry_run_id || (step.pack && step.pack.dry_run_id) || "").trim();
  const ticket = String(step.ticket_id || (step.pack && step.pack.ticket_id) || "").trim();
  if (dry.startsWith("dry-")) el.setAttribute("data-dry-run-id", dry);
  if (ticket.startsWith("rpt-")) el.setAttribute("data-ticket-id", ticket);
  return el;
}
