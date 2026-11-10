/**
 * S7-2 — Routing overlay data layer (Plane 0 connection-point pins).
 *
 * This module is deliberately split into two halves:
 *
 *   1. PURE DATA  — parsing, plan-building, capping, coverage stats.
 *                   Zero xeokit, zero DOM, fully unit-testable.
 *   2. HOST ADAPTER — ``mountRoutingOverlay`` accepts injected
 *                   ``getEntityCentroid(globalId)`` /
 *                   ``renderPin(plan)`` / ``renderLine(plan)`` callbacks
 *                   so the actual xeokit primitive (AnnotationsPlugin
 *                   vs LineSet vs DOM overlay) stays in main.js. The
 *                   adapter is responsible for fetch + plan-build +
 *                   refresh wiring + dispose.
 *
 * Why the split: the riskiest viewer code is the xeokit instance
 * construction. Keeping the deterministic plan-builder pure means a
 * regression in xeokit primitive choice never breaks the data path,
 * and the data path can ship + be reviewed before the 3D primitives
 * land. See LUXOS_ENTERPRISE_ARCHITECTURE.md §6 Phase 0 follow-up
 * (`Viewer overlay: connection-point pins`).
 *
 * CSV schemas the plan-builder consumes (must stay in sync with
 * ``cad_pipeline/transform/mepf_routing.py``):
 *
 *   connection_points.csv:
 *     connection_point_id, scene_key, scene_ifc_file, discipline,
 *     ifc_global_id, ifc_type, ifc_name, ifc_storey, anchor_role, notes
 *
 *   mepf_routing.csv:
 *     route_id, discipline, from_scene_key, to_scene_key,
 *     from_connection_point_id, to_connection_point_id, status, notes
 *
 * Discipline values are the canonical short codes
 * ``mech | elec | plumb | fire``.
 */

/** Default cap on visible pins to keep 3D performance bounded on large
 *  IFC sets. Anchors beyond the cap are reported via ``capped`` so the
 *  host can show a "+ N more" affordance instead of silently dropping. */
export const DEFAULT_MAX_PINS = 500;

/** Stable color per MEPF discipline. Anything unknown falls back to
 *  neutral gray; callers should not hard-code colors elsewhere. */
export const DISCIPLINE_COLORS = Object.freeze({
  mech: "#ef4444",
  elec: "#eab308",
  plumb: "#3b82f6",
  fire: "#f97316",
  data: "#22c55e",
});

const NEUTRAL_COLOR = "#9aa1ad";

/** Same forgiving CSV parser used by ea_panel.js. Local on purpose so
 *  this module stays self-contained for unit testing. */
export function parseRoutingCsv(text, maxRows = 10_000) {
  const lines = (text || "").trim().split(/\r?\n/).filter(Boolean);
  if (!lines.length) return { headers: [], rows: [] };
  const headers = lines[0]
    .split(",")
    .map((h) => h.trim().replace(/^"|"$/g, ""));
  const rows = [];
  for (let i = 1; i < lines.length && rows.length < maxRows; i++) {
    const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const row = {};
    headers.forEach((h, j) => {
      row[h] = cols[j] ?? "";
    });
    rows.push(row);
  }
  return { headers, rows };
}

/** Resolve a stable color for one discipline (case-insensitive). */
export function disciplineColor(discipline) {
  const key = String(discipline || "").trim().toLowerCase();
  return DISCIPLINE_COLORS[key] || NEUTRAL_COLOR;
}

/**
 * Build the deterministic overlay plan from parsed CSV rows.
 *
 * Inputs:
 *   - ``connectionPoints`` — rows from connection_points.csv
 *   - ``routes``           — rows from mepf_routing.csv (no_mepf rows
 *                            are filtered out; they carry no geometry)
 *   - ``getEntityCentroid`` — pure function (globalId) -> {x,y,z} | null
 *                            Injected by the host so the plan-builder
 *                            stays free of xeokit references.
 *   - ``maxPins``          — visible-pin cap (default 500). Excess pins
 *                            are placed in ``hiddenPins`` so the host
 *                            can show a "+N more" affordance.
 *
 * Output is a frozen object with the shape consumed by render callbacks:
 *   {
 *     pins:    [{ id, position, discipline, color, label, ifcGlobalId, sceneKey }],
 *     hiddenPins: [...],  // same shape, anything beyond cap
 *     lines:   [{ id, from: {x,y,z}, to: {x,y,z}, discipline, color, status, label }],
 *     capped:  boolean,   // true when hiddenPins.length > 0
 *     coverage: {
 *       totalAnchors,
 *       resolvedAnchors,
 *       missingAnchors,   // count
 *       missingGids,      // string[] (capped to 50 for log sanity)
 *       totalRoutes,
 *       drawableRoutes,
 *     },
 *   }
 *
 * Determinism guarantees (tested):
 *   - Pin ordering follows connection_point_id ASC, so re-runs produce
 *     the same visible cap.
 *   - Lines are deduplicated by ``route_id``.
 *   - A line is "drawable" only when BOTH endpoints resolve to a
 *     centroid; otherwise it lands in coverage.missing route count.
 *   - ``no_mepf`` routing rows are intentionally excluded from
 *     ``totalRoutes`` because they describe scenes WITHOUT MEPF and
 *     have no geometry by construction.
 */
export function buildOverlayPlan({
  connectionPoints = [],
  routes = [],
  getEntityCentroid,
  maxPins = DEFAULT_MAX_PINS,
} = {}) {
  const resolver = typeof getEntityCentroid === "function" ? getEntityCentroid : () => null;

  const seen = new Set();
  const orderedPoints = [];
  for (const row of connectionPoints) {
    if (!row || typeof row !== "object") continue;
    const cpId = String(row.connection_point_id || "").trim();
    if (!cpId || seen.has(cpId)) continue;
    seen.add(cpId);
    orderedPoints.push(row);
  }
  orderedPoints.sort((a, b) =>
    String(a.connection_point_id || "").localeCompare(String(b.connection_point_id || "")),
  );

  const allPins = [];
  const missingGids = [];
  const centroidByCpId = new Map();
  for (const row of orderedPoints) {
    const cpId = String(row.connection_point_id || "").trim();
    const gid = String(row.ifc_global_id || "").trim();
    const discipline = String(row.discipline || "").trim().toLowerCase();
    const sceneKey = String(row.scene_key || "").trim();
    const centroid = gid ? safeResolve(resolver, gid) : null;
    if (centroid && Number.isFinite(centroid.x) && Number.isFinite(centroid.y) && Number.isFinite(centroid.z)) {
      centroidByCpId.set(cpId, centroid);
      allPins.push({
        id: cpId,
        position: { x: centroid.x, y: centroid.y, z: centroid.z },
        discipline,
        color: disciplineColor(discipline),
        label: cpId,
        ifcGlobalId: gid,
        sceneKey,
      });
    } else {
      if (gid && missingGids.length < 50) missingGids.push(gid);
    }
  }

  const cap = Math.max(0, Number.isFinite(maxPins) ? Number(maxPins) : DEFAULT_MAX_PINS);
  const pins = allPins.slice(0, cap);
  const hiddenPins = allPins.slice(cap);

  const seenRoutes = new Set();
  const orderedRoutes = [];
  for (const row of routes) {
    if (!row || typeof row !== "object") continue;
    const status = String(row.status || "").trim().toLowerCase();
    if (status === "no_mepf") continue;
    const rid = String(row.route_id || "").trim();
    if (!rid || seenRoutes.has(rid)) continue;
    seenRoutes.add(rid);
    orderedRoutes.push(row);
  }
  orderedRoutes.sort((a, b) =>
    String(a.route_id || "").localeCompare(String(b.route_id || "")),
  );

  const lines = [];
  let drawable = 0;
  for (const row of orderedRoutes) {
    const rid = String(row.route_id || "").trim();
    const fromCp = String(row.from_connection_point_id || "").trim();
    const toCp = String(row.to_connection_point_id || "").trim();
    const fromPos = centroidByCpId.get(fromCp);
    const toPos = centroidByCpId.get(toCp);
    if (!fromPos || !toPos) continue;
    const discipline = String(row.discipline || "").trim().toLowerCase();
    lines.push({
      id: rid,
      from: { x: fromPos.x, y: fromPos.y, z: fromPos.z },
      to: { x: toPos.x, y: toPos.y, z: toPos.z },
      discipline,
      color: disciplineColor(discipline),
      status: String(row.status || "").trim() || "proposed",
      label: rid,
    });
    drawable += 1;
  }

  return Object.freeze({
    pins,
    hiddenPins,
    lines,
    capped: hiddenPins.length > 0,
    coverage: Object.freeze({
      totalAnchors: orderedPoints.length,
      resolvedAnchors: allPins.length,
      missingAnchors: orderedPoints.length - allPins.length,
      missingGids,
      totalRoutes: orderedRoutes.length,
      drawableRoutes: drawable,
    }),
  });
}

/** Defensively call the host-supplied resolver; failures must never
 *  break the plan-builder. Any thrown error becomes "centroid unknown",
 *  treated identically to a missing entity in the live scene. */
function safeResolve(resolver, gid) {
  try {
    const v = resolver(gid);
    if (!v || typeof v !== "object") return null;
    if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) {
      return null;
    }
    return v;
  } catch {
    return null;
  }
}

/** Render a one-line coverage summary suitable for the EA panel's
 *  Routing section. Pure string; safe to drop into ``textContent``. */
export function formatCoverageBadge(coverage) {
  if (!coverage) return "";
  const total = Number(coverage.totalAnchors || 0);
  const resolved = Number(coverage.resolvedAnchors || 0);
  const routes = Number(coverage.totalRoutes || 0);
  const drawable = Number(coverage.drawableRoutes || 0);
  if (!total && !routes) return "";
  const pct = total ? Math.round((resolved / total) * 100) : 0;
  const routesPct = routes ? Math.round((drawable / routes) * 100) : 0;
  return (
    `Overlay coverage: ${resolved}/${total} anchors resolvable in 3D (${pct}%) · ` +
    `${drawable}/${routes} routes drawable (${routesPct}%)`
  );
}

/**
 * Host adapter — mount the overlay against a parsed set of CSV rows
 * and a host-provided renderer pair. Returns a disposer that detaches
 * any state the renderer attached to the scene.
 *
 * Hosts pass:
 *   - ``getEntityCentroid(globalId)`` -- resolves a live position from
 *     the current xeokit scene (via _globalIdLookup + viewer.scene.getAABB).
 *   - ``renderPin(pin)``   -> disposer | null
 *   - ``renderLine(line)`` -> disposer | null
 *
 * The adapter calls render callbacks and collects their disposers so
 * the caller can flip the overlay off without leaking xeokit objects.
 *
 * @param {object} opts
 * @param {Array<Record<string, string>>} opts.connectionPoints
 * @param {Array<Record<string, string>>} opts.routes
 * @param {(gid: string) => {x:number,y:number,z:number} | null} opts.getEntityCentroid
 * @param {(pin: object) => (() => void) | null} [opts.renderPin]
 * @param {(line: object) => (() => void) | null} [opts.renderLine]
 * @param {(plan: object) => void} [opts.onPlanReady]
 * @param {number} [opts.maxPins]
 * @returns {{ plan: object, dispose: () => void }}
 */
export function mountRoutingOverlay({
  connectionPoints = [],
  routes = [],
  getEntityCentroid,
  renderPin,
  renderLine,
  onPlanReady,
  maxPins = DEFAULT_MAX_PINS,
} = {}) {
  const plan = buildOverlayPlan({ connectionPoints, routes, getEntityCentroid, maxPins });
  const disposers = [];
  if (typeof renderPin === "function") {
    for (const pin of plan.pins) {
      try {
        const d = renderPin(pin);
        if (typeof d === "function") disposers.push(d);
      } catch {
        /* renderer must not break the mount */
      }
    }
  }
  if (typeof renderLine === "function") {
    for (const line of plan.lines) {
      try {
        const d = renderLine(line);
        if (typeof d === "function") disposers.push(d);
      } catch {
        /* renderer must not break the mount */
      }
    }
  }
  if (typeof onPlanReady === "function") {
    try {
      onPlanReady(plan);
    } catch {
      /* ignore */
    }
  }
  return {
    plan,
    dispose() {
      while (disposers.length) {
        const d = disposers.pop();
        try {
          d();
        } catch {
          /* ignore */
        }
      }
    },
  };
}
