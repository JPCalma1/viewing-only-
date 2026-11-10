/**
 * Pattern → Form · Formless · Fix — pure client helpers.
 *
 * Pre-engineered assemblies = three DFMA modalities:
 * Form = object production (STEP decomposition · fewer Form files).
 * Formless = standard assemblies for an area/surface that spread the path (CAD).
 * Fix = fix-only assemblies, usually fittings (RCD² placement / ready_count).
 * OSM = owner-bought items that interface into those three (not a fourth modality).
 */

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function hasMeaningfulGeometry(geometry) {
  if (!geometry || typeof geometry !== "object") return false;
  return [geometry.length, geometry.width, geometry.height, geometry.thickness, geometry.weight_kg].some(
    (value) => Number(value) > 0,
  );
}

/**
 * Authored > geometry. Returns { modality, source } where source is
 * authored | geometry | "" (unclassified).
 */
export function resolveFamilyModality(family) {
  const authored = String(family?.dfma_modality || "").trim().toLowerCase();
  if (authored === "form" || authored === "formless") {
    return { modality: authored, source: "authored" };
  }
  if (isFormedFamily(family)) return { modality: "form", source: "geometry" };
  if (isFormlessFamily(family)) return { modality: "formless", source: "geometry" };
  return { modality: null, source: "" };
}

/** Mirror of ModuleFamily.is_formless — CAD kit without fused STEP geometry. */
export function isFormlessFamily(family) {
  const parts = asArray(family?.member_parts);
  if (!parts.length) return false;
  return !hasMeaningfulGeometry(family?.geometry);
}

/** True when the family has STEP-backed footprint geometry (a form). */
export function isFormedFamily(family) {
  return hasMeaningfulGeometry(family?.geometry);
}

/**
 * @param {object|null|undefined} streams
 * @returns {{
 *   formedFamilies: number,
 *   formlessKits: number,
 *   fixingOnlyReady: number|null,
 *   fixingOnlyCount: number|null,
 *   fixingOnlyPresent: boolean,
 *   unclassified: number,
 *   libraryPresent: boolean,
 *   osmPresent: boolean,
 *   osmCount: number|null,
 * }}
 */
export function summarizeFormedFormlessStreams(streams) {
  const src = streams && typeof streams === "object" ? streams : {};
  const fixingPresent = Boolean(
    src.fixing_only_present ?? src.fixingOnlyPresent ?? src.fixing_only?.present,
  );
  const fixingRaw =
    src.fixing_only_ready ??
    src.fixingOnlyReady ??
    src.fixing_only?.ready_count ??
    src.fixing_only?.readyCount;
  const fixingCountRaw =
    src.fixing_only_count ??
    src.fixingOnlyCount ??
    src.fixing_only?.count;
  const osmSrc = src.osm && typeof src.osm === "object" ? src.osm : {};
  const osmPresent = Boolean(osmSrc.present ?? src.osm_present ?? src.osmPresent);
  const osmRaw = osmSrc.osm_count ?? osmSrc.osmCount ?? src.osm_count ?? src.osmCount;
  const csmRaw = osmSrc.csm_count ?? osmSrc.csmCount ?? src.csm_count;
  const byOthersRaw =
    osmSrc.by_others_count ?? osmSrc.byOthersCount ?? src.by_others_count;
  return {
    formedFamilies: Number(src.formed_families ?? src.formedFamilies) || 0,
    formlessKits: Number(src.formless_kits ?? src.formlessKits) || 0,
    fixingOnlyReady: fixingPresent
      ? Number(fixingRaw) || 0
      : fixingRaw == null
        ? null
        : Number(fixingRaw) || 0,
    fixingOnlyCount: fixingPresent
      ? Number(fixingCountRaw) || 0
      : fixingCountRaw == null
        ? null
        : Number(fixingCountRaw) || 0,
    fixingOnlyPresent: fixingPresent,
    unclassified: Number(src.unclassified ?? src.unclassified_families) || 0,
    libraryPresent: Boolean(src.library_present ?? src.libraryPresent),
    osmPresent,
    osmCount: osmPresent
      ? Number(osmRaw) || 0
      : osmRaw == null
        ? null
        : Number(osmRaw) || 0,
    csmCount: osmPresent
      ? Number(csmRaw) || 0
      : csmRaw == null
        ? null
        : Number(csmRaw) || 0,
    byOthersCount: osmPresent
      ? Number(byOthersRaw) || 0
      : byOthersRaw == null
        ? null
        : Number(byOthersRaw) || 0,
    osmBoundCount: osmPresent
      ? Number(osmSrc.bound_count ?? osmSrc.boundCount) || 0
      : null,
    osmUnboundCount: osmPresent
      ? osmSrc.unbound_count != null || osmSrc.unboundCount != null
        ? Number(osmSrc.unbound_count ?? osmSrc.unboundCount) || 0
        : null
      : null,
  };
}

/**
 * Authored Promote (Formless kits in the module library) identifies Formations.
 * That is pre-Detail — not Feed. Canvas preview / geometry Form
 * counts cannot do this.
 * @param {object|null|undefined} streams
 * @returns {boolean}
 */
export function formationsIdentified(streams) {
  return Number(summarizeFormedFormlessStreams(streams).formlessKits) > 0;
}

/**
 * Next teaching action across Form · Formless · Fix.
 * @param {{
 *   patternGreen: boolean,
 *   streams: object|null|undefined,
 *   showProductionMetrics: boolean,
 * }} input
 */
export function nextFormedFormlessAction(input) {
  const streams = summarizeFormedFormlessStreams(input?.streams);
  if (!input?.patternGreen) {
    return {
      id: "pattern-first",
      title: "Finish Pattern before Scene Distribution",
      action:
        "Close Parts + Pattern in Loop Monitor. Form (object production), Formless (area/surface path), and Fix (fittings) all distribute from Pattern green.",
      panelId: "loop_monitor",
    };
  }
  if (!streams.libraryPresent || (streams.formlessKits === 0 && streams.formedFamilies === 0)) {
    return {
      id: "promote-formless",
      title: "Promote Formless area/surface paths",
      action:
        "In Loop Monitor, promote standard assemblies that apply to an area/surface and spread the construction path (CAD — not object-production Form).",
      panelId: "loop_monitor",
    };
  }
  if (streams.unclassified > 0) {
    return {
      id: "classify-unclassified",
      title: "Classify or Promote Formless",
      action: `${streams.unclassified} librar${streams.unclassified === 1 ? "y family is" : "y families are"} not yet Form / Formless — Promote kits in Loop Monitor or Process so authored modality lands.`,
      panelId: "loop_monitor",
    };
  }
  if (!streams.fixingOnlyPresent) {
    return {
      id: "seed-fit-absent",
      title: "Open RCD for Fix (fittings)",
      action:
        "Fix lane is not available — RCD² site instances are missing. Open RCD to author placement; empty is honest until then.",
      panelId: "rcd",
    };
  }
  if (streams.fixingOnlyPresent && streams.fixingOnlyReady === 0) {
    return {
      id: "author-fit",
      title: "Author Fix (fittings) placement",
      action:
        "RCD² rows exist but ready_count is 0 — open RCD and fill placement / termination rules for fix-only fittings (or na + reason).",
      panelId: "rcd",
    };
  }
  if (streams.formlessKits > 0 && !input?.showProductionMetrics) {
    return {
      id: "release-formed",
      title: "Release Form (object production) sequence",
      action:
        "Formless area/surface paths are visible — finish ONM → compound STEP so Form object production can release to factories.",
      panelId: "onm",
    };
  }
  if (streams.formlessKits === 0 && streams.formedFamilies > 0) {
    return {
      id: "gap-kits",
      title: "Check Formless area/surface paths",
      action:
        "Form is named (object production) — promote Formless kits so production ships Form + area/surface paths under one install pull.",
      panelId: "loop_monitor",
    };
  }
  if (streams.osmPresent && (streams.osmUnboundCount == null ? streams.osmCount > 0 : streams.osmUnboundCount > 0)) {
    const n = streams.osmUnboundCount != null ? streams.osmUnboundCount : streams.osmCount;
    return {
      id: "interface-osm",
      title: "Interface OSM into Form · Formless · Fix",
      action: `${n} unbound owner-supplied line(s) — bind each into Form / Formless / Fix in Data / Scope (not a fourth lane).`,
      panelId: "data",
    };
  }
  return {
    id: "three-modalities",
    title: "Monitor Form · Formless · Fix portfolio",
    action:
      "Three pre-engineered modalities in view — Form (object production), Formless (area/surface path), Fix (fittings). Keep Design Intent placement consistent before release.",
    panelId: "manufacturing",
  };
}
