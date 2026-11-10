/**
 * Bring-in ingest preflight — classify dropped queue for honesty strip.
 * Amber allow: never blocks Process; names platform gaps vs human gates.
 * When dwgConvertAvailable, .dwg counts as processable (auto-convert on Process).
 */

import {
  INGEST_DEFECT_VS_GATE_FACE,
  INGEST_DEFECT_VS_GATE_FACE_DWG_LIVE,
} from "./sos_doctrine.js";
import {
  extOf,
  mixedPackageBits,
  OPEN_VENDOR_CATALOG_LABEL,
  sortMixedPackage,
  VENDOR_ONLY_DETAIL,
  VENDOR_ONLY_HEADLINE,
} from "./ingest_file_sort.js";

// Underscore-friendly (mep_duct, hvac_zones) — not strict \b word edges.
const MEP_NAME_RE =
  /(^|[^a-z0-9])(mep|hvac|plumbing|electrical|mech|duct|pipe|fire.?alarm|sprinkler)([^a-z0-9]|$)/i;
const ID_NAME_RE =
  /(^|[^a-z0-9])(id|interior|fit.?out|finish|furniture|furnishing|panel|partition|ceiling|floor)([^a-z0-9]|$)/i;

/**
 * @param {Array<string|{relPath?:string,name?:string,file?:{name?:string}}>} files
 * @param {{ dwgConvertAvailable?: boolean }} [opts]
 * @returns {{
 *   total: number,
 *   processableCad: number,
 *   dwgViaConvert: number,
 *   needsExport: number,
 *   commercial: number,
 *   intentPdf: number,
 *   other: number,
 *   vendorCatalog: number,
 *   images: number,
 *   step: number,
 *   mepOnlyRisk: boolean,
 *   empty: boolean,
 *   needsExportExts: string[],
 *   dwgConvertAvailable: boolean,
 * }}
 */
export function classifyIngestQueue(files, opts = {}) {
  const dwgConvertAvailable = Boolean(opts.dwgConvertAvailable);
  const list = Array.isArray(files) ? files : [];
  const pack = sortMixedPackage(list, { dwgConvertAvailable });
  const c = pack.counts;
  const processableCad = c.step + c.cad_geom;
  let dwgViaConvert = 0;
  const needsExportExts = new Set();
  let mepish = 0;
  let idish = 0;

  for (const item of pack.items) {
    const ext = extOf(item.label);
    if (ext === "dwg" && item.kind === "cad_geom") dwgViaConvert += 1;
    if (item.kind === "cad_needs_export" && ext) needsExportExts.add(ext);
    if (MEP_NAME_RE.test(item.label)) mepish += 1;
    if (ID_NAME_RE.test(item.label)) idish += 1;
  }

  const total = pack.total;
  const mepOnlyRisk = total > 0 && mepish > 0 && idish === 0 && processableCad === 0;

  return {
    total,
    processableCad,
    dwgViaConvert,
    needsExport: c.cad_needs_export,
    commercial: c.boq_commercial,
    intentPdf: c.rcd_pdf,
    vendorCatalog: c.vendor_catalog,
    images: c.image,
    step: c.step,
    other: c.other,
    mepOnlyRisk,
    empty: pack.empty,
    needsExportExts: [...needsExportExts].sort(),
    dwgConvertAvailable,
    pack,
  };
}

/**
 * @param {ReturnType<typeof classifyIngestQueue>} model
 * @returns {{
 *   level: "empty"|"ready"|"amber_gap"|"amber_scope",
 *   headline: string,
 *   detail: string,
 *   defectVsGate: string,
 *   nextAction: { panelId: string, label: string, route?: string } | null,
 * }}
 */
export function summarizeIngestPreflight(model) {
  const m = model || classifyIngestQueue([]);
  const defectVsGate = m.dwgConvertAvailable
    ? INGEST_DEFECT_VS_GATE_FACE_DWG_LIVE
    : INGEST_DEFECT_VS_GATE_FACE;
  const afterProcess = {
    panelId: "versions",
    label: "Do this: After Process → Versions Open →",
  };
  const askExport = {
    panelId: "chat",
    label: "Do this: Ask Help — export DWG/RVT/SKP →",
  };
  const askKit = {
    panelId: "chat",
    label: "Do this: Ask Help — ID + MEP kit →",
  };

  if (m.empty) {
    return {
      level: "empty",
      headline: "Drop ID + MEP kit to preflight",
      detail: m.dwgConvertAvailable
        ? "Process still runs when files are queued. Supported CAD: IFC · STEP · DXF · DWG (auto-convert). Revit / SketchUp need export first."
        : "Process still runs when files are queued. Supported CAD: IFC · STEP · DXF. DWG / Revit / SketchUp need export first.",
      defectVsGate,
      nextAction: {
        panelId: "bid_upload",
        label: "From SharePoint →",
        route: "sharepoint",
      },
    };
  }

  const bits = mixedPackageBits(m.pack || sortMixedPackage([]));
  if (m.dwgViaConvert) {
    bits.push(`${m.dwgViaConvert} DWG→DXF on Process`);
  }
  if (m.needsExport && m.needsExportExts.length) {
    const exts = m.needsExportExts.map((e) => e.toUpperCase()).join("/");
    const gap = bits.findIndex((b) => /stored but not extracted/.test(b));
    if (gap >= 0) {
      bits[gap] =
        `${m.needsExport} ${exts} stored but not extracted — export to IFC/DXF/STEP first (platform gap)`;
    }
  }

  const vendorOnly =
    m.vendorCatalog > 0 &&
    !m.processableCad &&
    !m.commercial &&
    !m.intentPdf &&
    !m.needsExport;

  if (vendorOnly) {
    return {
      level: "amber_scope",
      headline: VENDOR_ONLY_HEADLINE,
      detail: `${bits.join(" · ")}. ${VENDOR_ONLY_DETAIL}`,
      defectVsGate,
      nextAction: {
        panelId: "vendor_catalog",
        label: OPEN_VENDOR_CATALOG_LABEL,
      },
    };
  }

  if (m.mepOnlyRisk) {
    return {
      level: "amber_scope",
      headline: "MEP-only risk — pack intentional ID + MEP together",
      detail: `${bits.join(" · ") || `${m.total} files`}. Interior DFMA needs finishes + services — not MEP-only.`,
      defectVsGate,
      nextAction: askKit,
    };
  }

  if (m.needsExport && !m.processableCad) {
    return {
      level: "amber_gap",
      headline: "No extractable CAD yet — platform gap, Process still allowed",
      detail: `${bits.join(" · ")}. Stored, not extracted — export to IFC/DXF/STEP (platform gap, not your naming).`,
      defectVsGate,
      nextAction: askExport,
    };
  }

  if (m.needsExport) {
    return {
      level: "amber_gap",
      headline: "Mixed kit — some CAD will not extract",
      detail: `${bits.join(" · ")}. Process runs on what we can; export the rest.`,
      defectVsGate,
      nextAction: afterProcess,
    };
  }

  if (m.processableCad || m.commercial || m.intentPdf || m.vendorCatalog) {
    return {
      level: "ready",
      headline: "Ready to Upload & Process",
      detail: `${bits.join(" · ")}. After Process: Open → STEP library → Platform Command. Approve stays human. Vendor CSV does not mint part_types.`,
      defectVsGate,
      nextAction: afterProcess,
    };
  }

  return {
    level: "amber_scope",
    headline: "Queued — no IFC/STEP/DXF or BOQ detected",
    detail: `${bits.join(" · ") || `${m.total} files`}. Add supported CAD + BOQ for geometry / commercial parse.`,
    defectVsGate,
    nextAction: askKit,
  };
}
