/**
 * See names the Form the volume carries — exact id, never mesh.
 * import() / sibling of viewer_climb_volume. Form not on scene stays said.
 */
export const CANVAS_VOLUME_FORM_ATTR = "data-see-volume-form";
export const CANVAS_VOLUME_FORM_SCENE_ATTR = "data-see-volume-form-scene";
export const FORM_NOT_ON_SCENE = "Form not on scene";

function token(s) {
  return String(s || "").trim().toUpperCase();
}

export function formsOnVolumes(volumes) {
  const nodes = volumes && Array.isArray(volumes.nodes) ? volumes.nodes : [];
  const out = [];
  const seen = new Set();
  for (const node of nodes) {
    if (!node || typeof node !== "object") continue;
    for (const raw of Array.isArray(node.forms) ? node.forms : []) {
      if (!raw || typeof raw !== "object") continue;
      const name = String(raw.name || "").trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      out.push(name);
    }
  }
  return out;
}

export function formOnScene(volumes, sceneIds) {
  const ids = new Set((Array.isArray(sceneIds) ? sceneIds : []).map(token).filter(Boolean));
  const nodes = volumes && Array.isArray(volumes.nodes) ? volumes.nodes : [];
  for (const node of nodes) {
    for (const raw of Array.isArray(node?.forms) ? node.forms : []) {
      const name = String(raw?.name || "").trim();
      const nid = String(raw?.id || "").trim();
      if ((name && ids.has(token(name))) || (nid && ids.has(token(nid)))) return true;
    }
  }
  return false;
}

export function paintSeeForm(el, volumes, sceneIds) {
  if (!el) return el;
  const names = formsOnVolumes(volumes);
  if (names.length) el.setAttribute(CANVAS_VOLUME_FORM_ATTR, names.join(" · "));
  else el.removeAttribute(CANVAS_VOLUME_FORM_ATTR);
  if (names.length && !formOnScene(volumes, sceneIds)) {
    el.setAttribute(CANVAS_VOLUME_FORM_SCENE_ATTR, FORM_NOT_ON_SCENE);
  } else {
    el.removeAttribute(CANVAS_VOLUME_FORM_SCENE_ATTR);
  }
  return el;
}

export default { paintSeeForm, formsOnVolumes, formOnScene };
