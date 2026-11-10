import { S } from "./viewer_main_state.js";
import { hooks } from "./viewer_main_hooks.js";
import { highlightBoqRowsForPickedIfc } from "./boq_highlight.js";
import { CANVAS_PICK_EVENT } from "./viewer_climb_pick.js";
import { ifcPropertiesOf } from "./pick_ifc_properties.js";
import { getOpenManifest } from "./open_manifest_bridge.js";
import { pickBindingEnabled } from "./state/address.js";

function publishPick(viewer, detail) {
  const canvas = viewer.scene.canvas?.canvas || document.getElementById("xeokit_canvas");
  if (canvas) canvas.dispatchEvent(new CustomEvent(CANVAS_PICK_EVENT, { detail }));
}

/** NS-11 round 1 (11-09 audit B5): with the opt-in on, the pick carries the open
 *  snapshot's manifest and scene object ids so the inspector can bind the pick to
 *  its component; the entity index for showInScene primes lazily (entry never grows). */
function pickBindingPayload(viewer) {
  if (!pickBindingEnabled()) return {};
  const manifest = getOpenManifest();
  const sceneObjectIds = Object.keys(viewer?.scene?.objects || {});
  void import("./scene/pick_entity_index.js")
    .then((m) => m.primePickEntityIndex(viewer, manifest, sceneObjectIds))
    .catch(() => {});
  return manifest?.component_identity ? { manifest, sceneObjectIds } : {};
}

/** Existing pick trace/highlights and the inspector share the same actual hit. */
export function applyViewerPick(viewer, hit) {
  if (!hit || !hit.entity) {
    hooks.setPick("—");
    S.pickedEntity.id = "";
    S.pickedEntity.name = "";
    S.pickedEntity.globalId = "";
    S.pickedEntity.controllingDrawing = "";
    publishPick(viewer, {});
    return;
  }
  const id = hit.entity.id;
  const ms = viewer.metaScene.metaObjects[id];
  const name = ms?.name || ms?.type || "";
  const globalId =
    S._globalIdLookup?.entityToGid?.get(String(id)) ||
    hooks._extractGlobalIdFromMetaObject(ms, id) ||
    (S._IFC_GLOBAL_ID_RE.test(String(id)) ? String(id) : "");
  S.pickedEntity.id = String(id ?? "");
  S.pickedEntity.name = String(name ?? "");
  S.pickedEntity.globalId = globalId;
  if (globalId) {
    hooks.highlightMatchingTableRows(S.boqTable, "ifc_global_id", globalId);
    hooks.highlightMatchingTableRows(S.scopeTable, "ifc_global_id", globalId);
    // G3 (AE-S2 reverse): raw BOQ rows usually lack an ifc_global_id column,
    // so reverse-link the picked entity to its BOQ line(s) via the scope matrix.
    highlightBoqRowsForPickedIfc(S.boqTable, globalId, S._scopePreviewRows);
    // Render this element's STEP-derived glTF when one is published;
    // silent no-op otherwise (index empty until the OCC converter runs).
    if (S._stepPreview) {
      S._stepPreview.previewByGlobalId(globalId, { silent: true }).catch(() => {});
    }
  }
  const traceLine = hooks.formatPickTraceability(viewer, String(id), globalId);
  hooks.setPick(
    traceLine ||
      `${S._activeScene?.sceneId ? `scene=${S._activeScene.sceneId} · ` : ""}entity=${id}${name ? ` · name=${name}` : ""}`,
  );
  const ifcProperties = ifcPropertiesOf(ms); // J10: the picked object's IFC property sets, bounded
  publishPick(viewer, {
    entityId: String(id),
    globalId,
    ...(ifcProperties ? { ifcProperties } : {}),
    ...pickBindingPayload(viewer),
  });
}
