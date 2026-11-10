/**
 * S8-A1 — View modes registry (runtime construction-OS surface).
 *
 * A view mode is a saved combination of "what should be visible right
 * now and how should it be highlighted" for a single discipline:
 *
 *   - architecture   default coordination view, everything visible
 *   - structure      load-bearing skeleton + slabs, finishes hidden
 *   - manufacturing  L2-panellized off-site components highlighted,
 *                    coloured by build_layers status
 *   - installation   L1 base build + L3 finishes, with MEPF routing
 *                    pins toggled on
 *
 * The registry is **pure data + pure helpers**. The imperative side
 * (``applyViewModeToScene``) accepts injected callbacks so the file
 * can be unit-tested with no xeokit dependency, matching the pattern
 * used by ``routing_overlay.js`` / ``routing_overlay_xeokit.js``.
 *
 * Extending: add a new entry to ``VIEW_MODE_REGISTRY``. No code change
 * in main.js / drawer.js / ea_panel.js required. A future S10 ticket
 * loads modes from manifest config so curators can ship project-specific
 * modes without redeploying the viewer.
 *
 * Doctrine: a view mode never mutates APO. It only changes what the
 * viewer renders. Switching modes is a Plane 5 projection, not a
 * Plane 3 write. See LUXOS_ENTERPRISE_ARCHITECTURE.md §1.1.
 */

const _IFC_TYPE_KEYS = Object.freeze([
  "ifc_type",
  "ifcType",
  "type",
]);

/** Resolve the IFC type from a metaObject in any common shape. */
export function ifcTypeFromMeta(meta) {
  if (!meta || typeof meta !== "object") return "";
  for (const key of _IFC_TYPE_KEYS) {
    const v = meta[key];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  const attrs = meta.attributes || meta.properties || meta.Attributes || {};
  if (attrs && typeof attrs === "object") {
    for (const key of _IFC_TYPE_KEYS) {
      const v = attrs[key];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
  }
  return "";
}

/** Stable colour palette per mode highlight bucket (hex strings). */
export const HIGHLIGHT_COLORS = Object.freeze({
  default: "#9aa1ad",
  structural: "#4a90e2",
  panel: "#22c55e",
  finish: "#f59e0b",
  mep: "#a855f7",
  enclosure: "#ef4444",
  furnishing: "#94a3b8",
});

/**
 * Default visibility/highlight rule used when a mode doesn't define
 * its own. Returns ``{ visible: true, color: null }`` so the entity
 * is shown in xeokit's native palette.
 */
function defaultRule() {
  return { visible: true, color: null };
}

/**
 * Build a predicate that returns true if the IFC type starts with
 * any of the supplied prefixes (case-insensitive).
 */
export function ifcTypeStartsWithAny(prefixes) {
  const arr = (Array.isArray(prefixes) ? prefixes : [prefixes])
    .filter((p) => typeof p === "string" && p)
    .map((p) => p.toLowerCase());
  if (!arr.length) return () => true;
  return (ifcType) => {
    const s = String(ifcType || "").toLowerCase();
    return arr.some((p) => s.startsWith(p));
  };
}

const STRUCTURAL_PREFIXES = ["ifcbeam", "ifccolumn", "ifcfooting", "ifcmember", "ifcplate", "ifcpile", "ifcslab", "ifcwallstandardcase"];
const PANEL_PREFIXES = ["ifcwall", "ifccovering", "ifccurtainwall", "ifcbuildingelementproxy", "ifcsystemfurnitureelement"];
const FINISH_PREFIXES = ["ifccovering", "ifcfurnishingelement", "ifcfurnitureflag", "ifcflowterminal"];
const MEP_PREFIXES = ["ifcflowsegment", "ifcflowfitting", "ifcflowterminal", "ifcfiresafetyterminal", "ifcdistributionelement", "ifcairterminal", "ifclightfixture", "ifcsanitaryterminal", "ifcpipe", "ifcduct", "ifccableelement", "ifccablecarrier"];
const ENCLOSURE_PREFIXES = ["ifcwindow", "ifcdoor", "ifcroof"];
const FURNISHING_PREFIXES = ["ifcfurnishingelement", "ifcfurniture"];

/**
 * The four canonical modes. Each entry is intentionally small enough
 * to read in one screen; the highlight rules are simple predicates,
 * not free-form code.
 *
 * Schema:
 *   id, label, description
 *   match(meta)         -> boolean   (entity visible in this mode?)
 *   highlight(meta)     -> color string | null
 *   defaultPanels       -> string[] (panel ids the drawer should open)
 *   openRouting         -> boolean  (turn on the routing overlay?)
 */
export const VIEW_MODE_REGISTRY = Object.freeze({
  architecture: Object.freeze({
    id: "architecture",
    label: "Architecture",
    description: "Coordination view — everything visible, native colours.",
    match: () => true,
    highlight: () => null,
    defaultPanels: ["ea", "components"],
    openRouting: false,
  }),
  structure: Object.freeze({
    id: "structure",
    label: "Structure",
    description: "Load-bearing skeleton + slabs. Finishes and FF&E hidden.",
    match: (meta) => {
      const t = ifcTypeFromMeta(meta);
      if (!t) return false;
      const isStructural = ifcTypeStartsWithAny(STRUCTURAL_PREFIXES)(t);
      const isFurnishing = ifcTypeStartsWithAny(FURNISHING_PREFIXES)(t);
      return isStructural && !isFurnishing;
    },
    highlight: (meta) => {
      const t = ifcTypeFromMeta(meta);
      return ifcTypeStartsWithAny(STRUCTURAL_PREFIXES)(t)
        ? HIGHLIGHT_COLORS.structural
        : null;
    },
    defaultPanels: ["ea", "scene"],
    openRouting: false,
  }),
  manufacturing: Object.freeze({
    id: "manufacturing",
    label: "Manufacturing",
    description: "L2 panellized off-site components, status-coloured.",
    match: (meta) => {
      const t = ifcTypeFromMeta(meta);
      if (!t) return false;
      return ifcTypeStartsWithAny([
        ...PANEL_PREFIXES,
        ...STRUCTURAL_PREFIXES,
      ])(t);
    },
    highlight: (meta) => {
      const t = ifcTypeFromMeta(meta);
      if (ifcTypeStartsWithAny(PANEL_PREFIXES)(t)) return HIGHLIGHT_COLORS.panel;
      if (ifcTypeStartsWithAny(STRUCTURAL_PREFIXES)(t)) return HIGHLIGHT_COLORS.structural;
      return null;
    },
    defaultPanels: ["ea", "components"],
    openRouting: false,
  }),
  installation: Object.freeze({
    id: "installation",
    label: "Installation",
    description: "L1 base build + L3 finishes; MEPF routing pins on.",
    match: (meta) => {
      const t = ifcTypeFromMeta(meta);
      if (!t) return false;
      return ifcTypeStartsWithAny([
        ...STRUCTURAL_PREFIXES,
        ...FINISH_PREFIXES,
        ...MEP_PREFIXES,
        ...ENCLOSURE_PREFIXES,
      ])(t);
    },
    highlight: (meta) => {
      const t = ifcTypeFromMeta(meta);
      if (ifcTypeStartsWithAny(MEP_PREFIXES)(t)) return HIGHLIGHT_COLORS.mep;
      if (ifcTypeStartsWithAny(FINISH_PREFIXES)(t)) return HIGHLIGHT_COLORS.finish;
      if (ifcTypeStartsWithAny(ENCLOSURE_PREFIXES)(t)) return HIGHLIGHT_COLORS.enclosure;
      return null;
    },
    defaultPanels: ["ea"],
    openRouting: true,
  }),
});

/** List view modes in canonical UI order. */
export function listViewModes() {
  return ["architecture", "structure", "manufacturing", "installation"].map(
    (id) => VIEW_MODE_REGISTRY[id],
  );
}

/** Look up one view mode by id. Falls back to Architecture. */
export function getViewMode(id) {
  const wanted = String(id || "").toLowerCase().trim();
  return VIEW_MODE_REGISTRY[wanted] || VIEW_MODE_REGISTRY.architecture;
}

/**
 * S10-3 — cross-discipline view router.
 *
 * Given an IFC type, return the id of the view mode that best
 * surfaces it. Used by row-click handlers (BOQ table, Components
 * panel, Scope matrix) so deep-linking a structural beam pops the
 * viewer into ``structure`` mode, a panel jumps to ``manufacturing``,
 * a routing pin/MEP element flips to ``installation`` — all without
 * the operator manually switching modes.
 *
 * Returns the mode id (one of the registry keys). Falls back to
 * ``architecture`` for unknown or empty types.
 *
 * Pure; safe to unit-test with any string input.
 */
export function recommendViewModeForIfcType(ifcType) {
  const s = String(ifcType || "").toLowerCase().trim();
  if (!s) return "architecture";
  if (ifcTypeStartsWithAny(MEP_PREFIXES)(s)) return "installation";
  if (ifcTypeStartsWithAny(STRUCTURAL_PREFIXES)(s)) return "structure";
  if (ifcTypeStartsWithAny(PANEL_PREFIXES)(s)) return "manufacturing";
  if (ifcTypeStartsWithAny(ENCLOSURE_PREFIXES)(s)) return "installation";
  if (ifcTypeStartsWithAny(FINISH_PREFIXES)(s)) return "installation";
  return "architecture";
}

/**
 * Same as :func:`recommendViewModeForIfcType` but accepts a meta
 * object directly (the metaScene shape the host already has on hand).
 */
export function recommendViewModeForMeta(meta) {
  return recommendViewModeForIfcType(ifcTypeFromMeta(meta));
}

/**
 * Partition every entity in ``metaObjects`` into (visible, hidden) and
 * compute the highlight colour for each visible entity.
 *
 * Pure: zero xeokit. Caller passes ``metaObjects`` (the
 * ``viewer.metaScene.metaObjects`` map) and the mode; we return an
 * action plan that the imperative side can apply to the scene.
 *
 * @param {Record<string, object>} metaObjects
 * @param {ReturnType<typeof getViewMode>} mode
 * @returns {{ visible: string[], hidden: string[], highlight: Record<string, string> }}
 */
export function partitionEntitiesForMode(metaObjects, mode) {
  const visible = [];
  const hidden = [];
  /** @type {Record<string, string>} */
  const highlight = {};
  if (!metaObjects || typeof metaObjects !== "object") {
    return { visible, hidden, highlight };
  }
  const m = mode && typeof mode.match === "function" ? mode : VIEW_MODE_REGISTRY.architecture;
  const matchFn = m.match || (() => true);
  const highlightFn = m.highlight || (() => null);
  for (const [entityId, meta] of Object.entries(metaObjects)) {
    let isVisible = true;
    try {
      isVisible = !!matchFn(meta);
    } catch {
      isVisible = true; // a throwing rule never hides an entity
    }
    if (isVisible) {
      visible.push(entityId);
      let color = null;
      try {
        color = highlightFn(meta);
      } catch {
        color = null;
      }
      if (typeof color === "string" && color) highlight[entityId] = color;
    } else {
      hidden.push(entityId);
    }
  }
  return { visible, hidden, highlight };
}

/** Convert a hex string ``#rrggbb`` to an xeokit [r,g,b] triple in [0,1]. */
export function hexToRgbTriple(hex) {
  const s = String(hex || "").trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
  const r = parseInt(s.slice(0, 2), 16) / 255;
  const g = parseInt(s.slice(2, 4), 16) / 255;
  const b = parseInt(s.slice(4, 6), 16) / 255;
  return [r, g, b];
}

/**
 * Apply a view mode to a live xeokit scene. Safe to call any time;
 * a null/undefined viewer makes this a no-op.
 *
 * The viewer interface we expect (so tests can stub it):
 *   - viewer.metaScene.metaObjects (object map)
 *   - viewer.scene.setObjectsVisible(ids, bool)
 *   - viewer.scene.setObjectsColorized(ids, rgb)  (optional)
 *
 * Returns a "previously applied" handle the caller can invoke to roll
 * back the visibility flips on the next mode switch. We do not roll
 * back colorize: the next mode will overwrite it anyway.
 *
 * @param {{ metaScene?: { metaObjects?: Record<string, object> }, scene?: { setObjectsVisible?: Function, setObjectsColorized?: Function } } | null} viewer
 * @param {{ match?: Function, highlight?: Function, id?: string } | string} mode
 * @returns {{ visibleCount: number, hiddenCount: number, highlightCount: number, restore: () => void }}
 */
export function applyViewModeToScene(viewer, mode) {
  const resolved = typeof mode === "string" ? getViewMode(mode) : mode;
  if (!viewer || !viewer.scene || !viewer.metaScene) {
    return {
      visibleCount: 0,
      hiddenCount: 0,
      highlightCount: 0,
      restore: () => {},
    };
  }
  const metaObjects = viewer.metaScene.metaObjects || {};
  const plan = partitionEntitiesForMode(metaObjects, resolved);
  const scene = viewer.scene;
  try {
    if (plan.hidden.length && typeof scene.setObjectsVisible === "function") {
      scene.setObjectsVisible(plan.hidden, false);
    }
    if (plan.visible.length && typeof scene.setObjectsVisible === "function") {
      scene.setObjectsVisible(plan.visible, true);
    }
  } catch {
    /* swallow; viewer may not have a scene model loaded yet */
  }
  try {
    if (typeof scene.setObjectsColorized === "function") {
      // Bucket highlights by colour so we can issue one call per bucket.
      const byColor = new Map();
      for (const [entityId, hex] of Object.entries(plan.highlight)) {
        const rgb = hexToRgbTriple(hex);
        if (!rgb) continue;
        const key = rgb.join(",");
        if (!byColor.has(key)) byColor.set(key, { rgb, ids: [] });
        byColor.get(key).ids.push(entityId);
      }
      for (const { rgb, ids } of byColor.values()) {
        scene.setObjectsColorized(ids, rgb);
      }
    }
  } catch {
    /* swallow */
  }
  const restoreIds = plan.hidden.slice();
  return {
    visibleCount: plan.visible.length,
    hiddenCount: plan.hidden.length,
    highlightCount: Object.keys(plan.highlight).length,
    restore() {
      try {
        if (typeof scene.setObjectsVisible === "function" && restoreIds.length) {
          scene.setObjectsVisible(restoreIds, true);
        }
        if (typeof scene.setObjectsColorized === "function" && plan.visible.length) {
          // Best-effort: null rgb resets to native colour in xeokit.
          scene.setObjectsColorized(plan.visible, null);
        }
      } catch {
        /* ignore */
      }
    },
  };
}
