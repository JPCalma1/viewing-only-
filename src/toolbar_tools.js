/**
 * Runtime toolbar tools (UAT: "Make 3d view easier — add a floating toolbar:
 * Home / Fit / Measure / Section Cut / Explode / Hide / Transparency /
 * Reset View").
 *
 * This module owns the interactive 3D tools appended to the runtime toolbar
 * (main.js `_mountRuntimeToolbar` keeps the view-mode dropdown + camera
 * presets; Fit lives there as a preset). Everything here is lazy: the
 * measurement / section-plane plugins are only constructed on first use, so
 * the landing path pays nothing.
 *
 * Tools:
 *   Home        — fly to the default overview (iso pose over the scene AABB)
 *   Measure     — click two points to measure a distance (toggle)
 *   Section cut — click the model to place a cut plane with a drag gizmo (toggle)
 *   Explode     — push objects apart from the model centre (toggle;
 *                 requires entityOffsetsEnabled on the loaded model)
 *   Hide        — click objects to hide them (toggle; Reset view restores)
 *   Transparency— see-through (x-ray) everything (toggle)
 *   Reset view  — clear every tool state, show everything, fly Home
 */

import { makeButton } from "./ui/buttons.js";
import { formatDecimal } from "./format.js";
import { CAMERA_PRESETS, cameraPoseIso, cameraPoseFit, applyCameraPose } from "./camera_presets.js";

const STYLE_ID = "lux-toolbar-tools-styles";
const CSS = `.lux-toolbar-tools{display:flex;gap:4px;align-items:center;border-left:1px solid #2c2f36;padding-left:10px;flex-wrap:wrap}.lux-toolbar-tools .lux-btn[aria-pressed="true"]{background:var(--lux-move-strong,#2c5fb8);border-color:var(--lux-focus,#4a90e2);color:#fff}.lux-toolbar-tools-more{position:relative}.lux-toolbar-tools-more>summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;min-height:var(--lux-min-tap,28px);padding:4px 10px;border-radius:var(--lux-r-ctl,6px);border:1px solid var(--lux-border,#2a2f3a);background:var(--lux-surface-raised,#22262e);color:var(--lux-text,#d7dae0);font:inherit;font-size:var(--lux-fs-xs,0.8rem);font-weight:600}.lux-toolbar-tools-more>summary::-webkit-details-marker{display:none}.lux-toolbar-tools-more[open]>summary{border-color:var(--lux-focus,#4a90e2);color:#fff}.lux-toolbar-tools-menu{position:absolute;left:0;top:calc(100% + 4px);z-index:30;display:flex;flex-direction:column;gap:4px;min-width:140px;padding:6px;border-radius:8px;border:1px solid #2c2f36;background:rgba(27,30,37,0.98);box-shadow:0 8px 24px rgba(0,0,0,0.45)}.lux-toolbar-tools-menu .lux-btn{width:100%;justify-content:flex-start}`;

function _ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const s = doc.createElement("style");
  s.id = STYLE_ID;
  s.textContent = CSS;
  (doc.head || doc.documentElement).appendChild(s);
}

const EXPLODE_FACTOR = 1.0;

export function formatMeasureLabel(val, unit = "m") {
  const n = Number(val);
  const u = String(unit || "m").trim() || "m";
  return Number.isFinite(n) ? `${formatDecimal(n, 2)} ${u}` : `${String(val || "0")} ${u}`;
}

export function createRuntimeToolbarTools({
  viewer,
  loadSdk,
  notify = () => {},
  document: doc = typeof document !== "undefined" ? document : null,
} = {}) {
  if (!viewer || !doc) return null;
  _ensureStyles(doc);

  const el = doc.createElement("div");
  el.className = "lux-toolbar-tools";
  el.setAttribute("role", "group");
  el.setAttribute("aria-label", "3D tools");

  const more = doc.createElement("details");
  more.className = "lux-toolbar-tools-more";
  const moreSummary = doc.createElement("summary");
  moreSummary.textContent = "Tools";
  moreSummary.title = "Measure, section, explode, hide, transparency, reset";
  more.appendChild(moreSummary);
  const menu = doc.createElement("div");
  menu.className = "lux-toolbar-tools-menu";
  menu.setAttribute("role", "menu");
  more.appendChild(menu);

  const unitSpan = doc.createElement("span");
  unitSpan.dataset.measureUnit = "";
  unitSpan.style.display = "none";
  el.appendChild(unitSpan);

  let measurePlugin = null;
  let measureControl = null;
  let sectionPlugin = null;
  let sectionPlane = null;
  let sectionPickSub = null;
  let hidePickSub = null;
  let explodedIds = [];
  let activeToolMode = null;

  function _sceneUnit() {
    const s = viewer.scene || {};
    return String(s.unit || s.units || "m").trim() || "m";
  }

  function _setToolMode(mode) {
    activeToolMode = mode || null;
    viewer._luxActiveToolMode = activeToolMode;
  }

  async function _ensureMeasure() {
    const u = _sceneUnit();
    unitSpan.textContent = u;
    if (measureControl) return measureControl;
    const sdk = await loadSdk();
    measurePlugin = new sdk.DistanceMeasurementsPlugin(viewer);
    if (measurePlugin && typeof measurePlugin.on === "function") {
      measurePlugin.on("measurementCreated", (m) => {
        if (m) m.lengthLabel = formatMeasureLabel(m.length, _sceneUnit());
      });
    }
    measureControl = new sdk.DistanceMeasurementsMouseControl(measurePlugin, {});
    return measureControl;
  }

  async function _ensureSectionPlugin() {
    if (sectionPlugin) return sectionPlugin;
    const sdk = await loadSdk();
    sectionPlugin = new sdk.SectionPlanesPlugin(viewer, {});
    return sectionPlugin;
  }

  function _sceneObjects() {
    const objects = (viewer.scene && viewer.scene.objects) || {};
    return Object.keys(objects).map((id) => objects[id]).filter(Boolean);
  }

  function toolButton({ label, title, onToggle = null, onClick = null, host = el }) {
    const btn = makeButton({ label, title, variant: "secondary", document: doc });
    if (!btn) return null;
    if (onToggle) {
      btn.setAttribute("aria-pressed", "false");
      btn.addEventListener("click", () => {
        const next = btn.getAttribute("aria-pressed") !== "true";
        btn.setAttribute("aria-pressed", next ? "true" : "false");
        void onToggle(next, btn);
      });
    } else if (onClick) {
      btn.addEventListener("click", onClick);
    }
    host.appendChild(btn);
    return btn;
  }

  function flyHome() {
    const aabb = viewer.scene && viewer.scene.aabb;
    applyCameraPose(viewer, cameraPoseIso(aabb));
  }
  toolButton({ label: "Home", title: "Fly back to the default overview", onClick: flyHome });
  el.appendChild(more);

  function _clearSection() {
    if (sectionPickSub != null) {
      try { viewer.scene.input.off(sectionPickSub); } catch {}
      sectionPickSub = null;
    }
    if (sectionPlane) {
      try { sectionPlane.destroy(); } catch {}
      sectionPlane = null;
    }
    try { if (sectionPlugin && sectionPlugin.hideControl) sectionPlugin.hideControl(); } catch {}
  }

  function _disarmHide() {
    if (hidePickSub != null) {
      try { viewer.scene.input.off(hidePickSub); } catch {}
      hidePickSub = null;
    }
  }

  function _deactivateClickTools(exceptMode) {
    if (exceptMode !== "measure") {
      try { if (measureControl && measureControl.deactivate) measureControl.deactivate(); } catch {}
      if (measureBtn) measureBtn.setAttribute("aria-pressed", "false");
      unitSpan.style.display = "none";
    }
    if (exceptMode !== "section") {
      _clearSection();
      if (sectionBtn) sectionBtn.setAttribute("aria-pressed", "false");
    }
    if (exceptMode !== "hide") {
      _disarmHide();
      if (hideBtn) hideBtn.setAttribute("aria-pressed", "false");
    }
    _setToolMode(exceptMode || null);
  }

  const measureBtn = toolButton({
    label: "Measure",
    title: "Click two points on the model to measure the distance. Click again to stop.",
    host: menu,
    onToggle: async (on, btn) => {
      if (!on) {
        _deactivateClickTools(null);
        return;
      }
      _deactivateClickTools("measure");
      try {
        const control = await _ensureMeasure();
        unitSpan.style.display = "";
        control.activate();
        notify("info", `Measure is on (${_sceneUnit()}) — click two points on the model. Click Measure again to stop.`, { source: "toolbar" });
      } catch (e) {
        btn.setAttribute("aria-pressed", "false");
        _setToolMode(null);
        notify("warning", "Measuring isn't available right now.", { source: "toolbar", detail: String(e) });
      }
    },
  });

  const sectionBtn = toolButton({
    label: "Section cut",
    title: "Click the model to slice it open at that point (drag the arrow to move the cut). Click again to remove the cut.",
    host: menu,
    onToggle: async (on, btn) => {
      if (!on) {
        _deactivateClickTools(null);
        return;
      }
      _deactivateClickTools("section");
      try {
        const plugin = await _ensureSectionPlugin();
        notify("info", "Section cut is armed — click the model where you want to slice it.", { source: "toolbar" });
        sectionPickSub = viewer.scene.input.on("mouseclicked", (coords) => {
          const hit = viewer.scene.pick({ canvasPos: coords, pickSurface: true });
          if (!hit || !hit.worldPos || !hit.worldNormal) return;
          if (sectionPlane) {
            try { sectionPlane.destroy(); } catch {}
          }
          sectionPlane = plugin.createSectionPlane({
            pos: Array.from(hit.worldPos),
            dir: [-hit.worldNormal[0], -hit.worldNormal[1], -hit.worldNormal[2]],
          });
          try { plugin.showControl(sectionPlane.id); } catch {}
        });
      } catch (e) {
        btn.setAttribute("aria-pressed", "false");
        _setToolMode(null);
        notify("warning", "Section cuts aren't available right now.", { source: "toolbar", detail: String(e) });
      }
    },
  });

  function _setExplode(on) {
    const scene = viewer.scene;
    if (!scene) return;
    if (on) {
      const aabb = scene.aabb;
      if (!Array.isArray(aabb) && !(aabb instanceof Float64Array)) return;
      const cx = (aabb[0] + aabb[3]) / 2;
      const cy = (aabb[1] + aabb[4]) / 2;
      const cz = (aabb[2] + aabb[5]) / 2;
      explodedIds = [];
      for (const entity of _sceneObjects()) {
        const b = entity.aabb;
        if (!b) continue;
        try {
          entity.offset = [((b[0] + b[3]) / 2 - cx) * EXPLODE_FACTOR, ((b[1] + b[4]) / 2 - cy) * EXPLODE_FACTOR, ((b[2] + b[5]) / 2 - cz) * EXPLODE_FACTOR];
          explodedIds.push(entity.id);
        } catch {}
      }
      if (explodedIds.length === 0) {
        notify("warning", "This model can't be exploded (no objects, or offsets are disabled).", { source: "toolbar" });
      }
    } else {
      const objects = (viewer.scene && viewer.scene.objects) || {};
      for (const id of explodedIds) {
        const entity = objects[id];
        if (entity) {
          try { entity.offset = [0, 0, 0]; } catch {}
        }
      }
      explodedIds = [];
    }
  }
  const explodeBtn = toolButton({
    label: "Explode",
    title: "Push the parts apart so you can see inside. Click again to reassemble.",
    host: menu,
    onToggle: (on) => _setExplode(on),
  });

  const hideBtn = toolButton({
    label: "Hide",
    title: "Click objects to hide them. Reset view brings everything back.",
    host: menu,
    onToggle: (on) => {
      if (!on) {
        _deactivateClickTools(null);
        return;
      }
      _deactivateClickTools("hide");
      notify("info", "Hide is on — click objects to hide them. Use Reset view to bring everything back.", { source: "toolbar" });
      hidePickSub = viewer.scene.input.on("mouseclicked", (coords) => {
        const hit = viewer.scene.pick({ canvasPos: coords });
        if (hit && hit.entity) {
          try { hit.entity.visible = false; } catch {}
        }
      });
    },
  });

  const xrayBtn = toolButton({
    label: "Transparency",
    title: "Make everything see-through so you can look inside. Click again for solid.",
    host: menu,
    onToggle: (on) => {
      const scene = viewer.scene;
      if (scene) {
        try { scene.setObjectsXRayed(scene.objectIds, on); } catch {}
      }
    },
  });

  function resetAll() {
    _deactivateClickTools(null);
    try { if (measurePlugin && measurePlugin.clear) measurePlugin.clear(); } catch {}
    _setExplode(false);
    if (explodeBtn) explodeBtn.setAttribute("aria-pressed", "false");
    const scene = viewer.scene;
    if (scene) {
      try { scene.setObjectsVisible(scene.objectIds, true); } catch {}
      try { scene.setObjectsXRayed(scene.objectIds, false); } catch {}
    }
    if (xrayBtn) xrayBtn.setAttribute("aria-pressed", "false");
    flyHome();
  }
  toolButton({
    label: "Reset view",
    title: "Undo every view tool — show all objects, remove cuts and measurements, fly Home.",
    host: menu,
    onClick: resetAll,
  });

  doc.addEventListener("keydown", (e) => {
    const t = e && e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    if (e.key === "Escape") {
      if (activeToolMode) _deactivateClickTools(null);
      return;
    }
    if (e.key === "f" || e.key === "F") {
      applyCameraPose(viewer, cameraPoseFit());
      return;
    }
    const idx = "12345".indexOf(e.key);
    if (idx >= 0 && CAMERA_PRESETS[idx]) {
      applyCameraPose(viewer, CAMERA_PRESETS[idx].build(viewer.scene && viewer.scene.aabb));
    }
  });

  return { el, resetAll, getActiveToolMode: () => activeToolMode, formatMeasureLabel };
}
