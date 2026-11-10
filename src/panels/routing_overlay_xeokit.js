/**
 * S7-2b — xeokit primitive adapters for the routing overlay.
 *
 * Two responsibilities:
 *
 *   1. ``makeViewerEntityCentroidResolver(viewer, getLookup)``
 *      Pure helper: given the live xeokit ``Viewer`` and a thunk that
 *      returns the current global-id lookup, returns a function
 *      ``(globalId) -> {x,y,z}|null`` suitable for the
 *      ``getEntityCentroid`` slot expected by ``buildOverlayPlan``.
 *      No xeokit primitives created; safe to call without DOM.
 *
 *   2. ``createXeokitPinRenderer(viewer, opts)``
 *      Imperative side: lazily instantiates one ``AnnotationsPlugin``
 *      against the viewer and renders one ``Annotation`` per pin in
 *      the plan. Exposes ``{ apply(plan), clear(), dispose() }``.
 *      Default-off: callers gate this behind a feature flag
 *      (``?routing_overlay=1`` URL parameter) so the default viewer
 *      bundle has no behavior change.
 *
 * Lines (``LineSet``) are intentionally NOT shipped in this slice.
 * Pins are the higher-value primitive (operators want to see "where
 * is this connection point in 3D"); lines can land as a follow-up
 * once the pin path has soak time. See ``ENTERPRISE_SPRINT_PLAN.md``
 * §11 S7-2b.
 */

/**
 * Pure helper. Returns a function that maps an IFC GlobalId to the
 * centroid of the entity in the live xeokit scene, or ``null`` when
 * the entity is not loaded or has no resolvable AABB.
 *
 * Two layers of defensiveness:
 *   - Missing viewer / missing lookup -> always returns ``null``.
 *   - Any exception during ``getAABB`` is swallowed and treated as
 *     "centroid unknown". The plan-builder already treats ``null`` as
 *     a missing anchor, so a single bad entity never poisons the run.
 *
 * @param {{ scene?: { getAABB?: (ids: string[]) => number[] | null } } | null} viewer
 * @param {() => ({ gidToEntity: Map<string, string> } | null)} getLookup
 * @returns {(globalId: string) => ({x:number,y:number,z:number} | null)}
 */
export function makeViewerEntityCentroidResolver(viewer, getLookup) {
  return function resolve(globalId) {
    if (!viewer || !viewer.scene || typeof viewer.scene.getAABB !== "function") {
      return null;
    }
    const lookup = typeof getLookup === "function" ? getLookup() : null;
    if (!lookup || !lookup.gidToEntity || typeof lookup.gidToEntity.get !== "function") {
      return null;
    }
    const key = String(globalId || "").trim();
    if (!key) return null;
    const entityId =
      lookup.gidToEntity.get(key) || lookup.gidToEntity.get(key.toUpperCase()) || "";
    if (!entityId) return null;
    let aabb;
    try {
      aabb = viewer.scene.getAABB([entityId]);
    } catch {
      return null;
    }
    if (!aabb || !Array.isArray(aabb) || aabb.length < 6) return null;
    const xmin = Number(aabb[0]);
    const ymin = Number(aabb[1]);
    const zmin = Number(aabb[2]);
    const xmax = Number(aabb[3]);
    const ymax = Number(aabb[4]);
    const zmax = Number(aabb[5]);
    if (
      !Number.isFinite(xmin) ||
      !Number.isFinite(ymin) ||
      !Number.isFinite(zmin) ||
      !Number.isFinite(xmax) ||
      !Number.isFinite(ymax) ||
      !Number.isFinite(zmax)
    ) {
      return null;
    }
    return {
      x: (xmin + xmax) / 2,
      y: (ymin + ymax) / 2,
      z: (zmin + zmax) / 2,
    };
  };
}

/**
 * Build the per-pin annotation config consumed by xeokit's
 * ``AnnotationsPlugin.createAnnotation``. Pure; safe to unit-test
 * without instantiating xeokit.
 *
 * @param {{ id:string, position:{x:number,y:number,z:number}, color:string, label?:string, discipline?:string, ifcGlobalId?:string }} pin
 * @returns {{ id:string, worldPos:number[], occludable:boolean, markerShown:boolean, labelShown:boolean, values:Record<string,string> }}
 */
export function pinToAnnotationConfig(pin) {
  const id = String(pin?.id || "").trim() || `cp-${Math.random().toString(36).slice(2)}`;
  const pos = pin?.position || { x: 0, y: 0, z: 0 };
  const color = String(pin?.color || "#9aa1ad");
  return {
    id,
    worldPos: [Number(pos.x) || 0, Number(pos.y) || 0, Number(pos.z) || 0],
    occludable: true,
    markerShown: true,
    labelShown: false,
    values: {
      glyph: String(pin?.discipline || "?").slice(0, 4).toUpperCase(),
      color,
      label: String(pin?.label || id),
      ifcGlobalId: String(pin?.ifcGlobalId || ""),
    },
  };
}

/** Build the HTML templates the AnnotationsPlugin uses for marker
 *  + label. Kept pure so the markup can be diff-reviewed; xeokit
 *  performs the actual ``{{glyph}}`` / ``{{color}}`` substitution
 *  at annotation-create time. */
export function annotationMarkerHtml() {
  return [
    '<div class="luxon-routing-pin" style="',
    "background:{{color}};color:#1b1e25;font-weight:600;",
    "padding:2px 6px;border-radius:10px;font-size:var(--lux-fs-xs, 0.8rem);",
    "box-shadow:0 1px 3px rgba(0,0,0,0.6);pointer-events:none;",
    "border:1px solid rgba(0,0,0,0.4);",
    '">{{glyph}}</div>',
  ].join("");
}

export function annotationLabelHtml() {
  return [
    '<div class="luxon-routing-pin-label" style="',
    "background:#1b1e25;color:#d2d6dc;",
    "padding:4px 8px;border-radius:6px;font-size:var(--lux-fs-xs, 0.8rem);",
    "border:1px solid #2c2f36;max-width:240px;",
    '">{{label}}</div>',
  ].join("");
}

/**
 * Imperative pin renderer. Lazily constructs one ``AnnotationsPlugin``
 * on the viewer (idempotent) and synchronises annotations against the
 * plan supplied to ``apply``. Calling ``apply`` again is safe: stale
 * annotations are destroyed before new ones land.
 *
 * ``opts.AnnotationsPlugin`` is REQUIRED. The caller (main.js or test)
 * imports the constructor from ``@xeokit/xeokit-sdk`` and passes it in.
 * We do not import it dynamically because Vite's ESM bundle has no
 * ``require``; passing it explicitly also makes the renderer trivial
 * to unit-test with a stub.
 *
 * @param {import("@xeokit/xeokit-sdk").Viewer | null} viewer
 * @param {{
 *   AnnotationsPlugin?: any,
 *   onError?: (err: unknown) => void,
 * }} [opts]
 */
export function createXeokitPinRenderer(viewer, opts = {}) {
  if (!viewer) {
    return { apply: () => {}, clear: () => {}, dispose: () => {} };
  }
  const onError = typeof opts.onError === "function" ? opts.onError : () => {};
  const pluginCtor = opts.AnnotationsPlugin || null;
  let plugin = null;
  /** @type {Map<string, any>} */
  const live = new Map();

  function ensurePlugin() {
    if (plugin) return plugin;
    if (!pluginCtor) {
      onError(new Error("AnnotationsPlugin constructor not provided to createXeokitPinRenderer"));
      return null;
    }
    try {
      plugin = new pluginCtor(viewer, {
        markerHTML: annotationMarkerHtml(),
        labelHTML: annotationLabelHtml(),
        values: { glyph: "?", color: "#9aa1ad", label: "" },
      });
    } catch (e) {
      onError(e);
      plugin = null;
    }
    return plugin;
  }

  function destroyOne(id) {
    const ann = live.get(id);
    if (!ann) return;
    try {
      if (typeof ann.destroy === "function") ann.destroy();
    } catch (e) {
      onError(e);
    }
    live.delete(id);
  }

  return {
    apply(plan) {
      const pl = ensurePlugin();
      if (!pl || !plan || !Array.isArray(plan.pins)) return;
      const wanted = new Set(plan.pins.map((p) => p.id));
      for (const id of Array.from(live.keys())) {
        if (!wanted.has(id)) destroyOne(id);
      }
      for (const pin of plan.pins) {
        if (live.has(pin.id)) continue;
        try {
          const ann = pl.createAnnotation(pinToAnnotationConfig(pin));
          if (ann) live.set(pin.id, ann);
        } catch (e) {
          onError(e);
        }
      }
    },
    clear() {
      for (const id of Array.from(live.keys())) destroyOne(id);
    },
    dispose() {
      this.clear();
      if (plugin) {
        try {
          if (typeof plugin.destroy === "function") plugin.destroy();
        } catch (e) {
          onError(e);
        }
        plugin = null;
      }
    },
  };
}

/** Read the opt-in URL flag. Default false so the viewer bundle has
 *  zero behavior change for existing users. Operators enable with
 *  ``?routing_overlay=1`` on the manifest URL. */
export function routingOverlayEnabledFromUrl(href) {
  try {
    const url = new URL(String(href || ""));
    const v = url.searchParams.get("routing_overlay");
    return v === "1" || v === "true";
  } catch {
    return false;
  }
}
