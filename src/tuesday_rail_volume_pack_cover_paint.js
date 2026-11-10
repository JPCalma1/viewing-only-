/**
 * Stamp the L9 pack cover line first on Return.
 * import() via tuesday_rail_pack_paint — not on the entry graph.
 * CSV bytes stay the mill's.
 */
import { volumePackCoverLine } from "./volume_pack_cover.js";

export const VOLUME_PACK_COVER_ROLE = "tuesday-volume-pack-cover";

/**
 * @param {HTMLElement|null|undefined} host
 * @param {object|null|undefined} state
 * @param {{ document?: Document, before?: HTMLElement|null }} [opts]
 */
export function stampVolumePackCover(host, state, opts = {}) {
  const doc = opts.document || host?.ownerDocument;
  if (!host || !doc?.createElement) return null;
  const line = volumePackCoverLine(state);
  let said = host.querySelector(`[data-role='${VOLUME_PACK_COVER_ROLE}']`);
  if (!line || /%/.test(line)) {
    said?.remove();
    return null;
  }
  if (!said) {
    said = doc.createElement("p");
    said.setAttribute("data-role", VOLUME_PACK_COVER_ROLE);
    const pack = opts.before || host.querySelector("[data-pack-volume]");
    if (pack && pack.parentElement === host) host.insertBefore(said, pack);
    else host.appendChild(said);
  }
  said.textContent = line;
  said.setAttribute("aria-label", line);
  return said;
}

export default { VOLUME_PACK_COVER_ROLE, stampVolumePackCover };
