/**
 * WELL 21 — Form id the scene lacks stays on the volume chip.
 * Exact id only. Never a guessed object. Never a yank.
 * import() from viewer_climb_volume — not on the entry graph.
 */

export const FORM_SEEK_UNREAD = "Form id not on scene — chip only";
export const FORM_SEEK_ATTR = "data-see-volume-form-seek";
export const FORM_SEEK_YANK_ATTR = "data-see-volume-form-yank";
export const FORM_HIT_ATTR = "data-see-volume-hit";
export const FORM_STEERED_ATTR = "data-see-volume-steered";

function token(s) {
  return String(s || "").trim().toUpperCase();
}

export function formIdsOnVolumes(volumes) {
  const nodes = volumes && Array.isArray(volumes.nodes) ? volumes.nodes : [];
  const out = [];
  for (const node of nodes) {
    for (const raw of Array.isArray(node?.forms) ? node.forms : []) {
      const nid = String(raw?.id || "").trim();
      if (nid) out.push(nid);
    }
  }
  return out;
}

export function seekFormIdOnScene(formId, sceneIds) {
  const want = token(formId);
  if (!want) return { hit: "", yanked: false };
  const hit = (Array.isArray(sceneIds) ? sceneIds : [])
    .map((id) => String(id || "").trim())
    .find((id) => token(id) === want);
  return { hit: hit || "", yanked: false };
}

export function paintSeeFormSeek(el, volumes, sceneIds) {
  if (!el) return el;
  const ids = formIdsOnVolumes(volumes);
  const wanted = ids[0] || "";
  if (!wanted) {
    el.removeAttribute(FORM_SEEK_ATTR);
    el.removeAttribute(FORM_SEEK_YANK_ATTR);
    return el;
  }
  const found = seekFormIdOnScene(wanted, sceneIds);
  el.setAttribute(FORM_SEEK_YANK_ATTR, "0");
  if (found.hit) {
    el.removeAttribute(FORM_SEEK_ATTR);
    return el;
  }
  el.setAttribute(FORM_SEEK_ATTR, FORM_SEEK_UNREAD);
  const hit = String(el.getAttribute(FORM_HIT_ATTR) || "").trim();
  if (hit && token(hit) !== token(wanted)) el.removeAttribute(FORM_HIT_ATTR);
  el.removeAttribute(FORM_STEERED_ATTR);
  return el;
}

export default { paintSeeFormSeek, seekFormIdOnScene, formIdsOnVolumes };
