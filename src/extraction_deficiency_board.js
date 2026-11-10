/**
 * Extraction-deficiency rows for the Shared problem board (Platform Command).
 *
 * When ingest has landed (publish wrote a readiness report) but pipeline
 * artifacts are empty, name the gap with a real count and a Do-this pathway.
 * Absent artifacts → no invented zeroes. Unprocessed → no extract:* rows.
 * Same rows are reused by OE Co-Pilot — not a twin brain.
 */

import { tr } from "./i18n.js";
import { getOpenManifest } from "./open_manifest_bridge.js";
import { readPrimaryGltfUrls } from "./primary_gltf_open.js";
import {
  OCC_DROPLET_LINE,
  isOwnerStepOccBlockedFromManifest,
} from "./owner_step_occ_honesty.js";
import { XEOKIT_RUNTIME_ABSENT } from "./xeokit_runtime_face.js";

/** @typedef {{ present?: boolean, rows?: number|null, dwg?: number|null, pdf?: number|null, cad?: number|null }} ArtifactGlance */

/** @type {object|null} */
let _extraction = null;

/**
 * Cache command-payload extraction so Chat OE reuses the board's evidence.
 * @param {object|null|undefined} extraction
 */
export function noteExtractionEvidence(extraction) {
  _extraction =
    extraction && typeof extraction === "object" ? extraction : null;
  return _extraction;
}

/** @returns {object|null} */
export function readExtractionEvidence() {
  return _extraction;
}

/** Test seam. */
export function _resetExtractionEvidenceForTests() {
  _extraction = null;
}

/**
 * Count XKT + glTF URLs on a publish manifest. Null when the viewer block
 * is missing — do not invent a zero.
 * @param {unknown} manifest
 * @returns {number|null}
 */
export function countViewerGeometry(manifest) {
  if (!manifest || typeof manifest !== "object") return null;
  const v = manifest.viewer;
  if (!v || typeof v !== "object") return null;
  const xkt = Array.isArray(v.primaryXktUrls)
    ? v.primaryXktUrls.filter((u) => String(u || "").trim()).length
    : 0;
  const gltf = readPrimaryGltfUrls(manifest).length;
  const scenes = Array.isArray(v.scenes)
    ? v.scenes.filter(
        (s) => s && (s.xktUrl || s.gltfUrl || s.glbUrl),
      ).length
    : 0;
  return xkt + gltf + scenes;
}

/**
 * @param {unknown} raw
 * @returns {{ present: boolean, rows: number|null, dwg: number|null, pdf: number|null, cad: number|null }}
 */
export function readArtifactGlance(raw) {
  if (!raw || typeof raw !== "object") {
    return { present: false, rows: null, dwg: null, pdf: null, cad: null };
  }
  const present = raw.present === true;
  const num = (key) => {
    if (!present) return null;
    if (raw[key] == null || raw[key] === "") return null;
    const n = Number(raw[key]);
    return Number.isFinite(n) ? Math.max(0, n) : null;
  };
  return {
    present,
    rows: num("rows"),
    dwg: num("dwg"),
    pdf: num("pdf"),
    cad: num("cad"),
  };
}

/**
 * @param {string} text
 * @returns {boolean}
 */
export function matchExtractionAsk(text) {
  const t = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  if (!t) return false;
  if (/\bwhy is (the )?boq empty\b/.test(t)) return true;
  if (/\bwhy (is )?(the )?boq (empty|blank)\b/.test(t)) return true;
  if (/\bbakit walang laman ang boq\b/.test(t)) return true;
  if (/\bwalang laman ang boq\b/.test(t)) return true;
  if (/\bwhy (are there )?no parts extracted\b/.test(t)) return true;
  if (/\bwhy no parts extracted\b/.test(t)) return true;
  if (/\bbakit walang parts\b/.test(t)) return true;
  if (/\bempty part_index\b/.test(t)) return true;
  if (/\bpart_index (empty|0 rows)\b/.test(t)) return true;
  if (/\bwhy (is there )?no (viewer )?geometry\b/.test(t)) return true;
  if (/\bwhy no (xkt|glb|models?)\b/.test(t)) return true;
  if (/\bdwg (uploaded|present).*(convert|conversion|off)\b/.test(t)) return true;
  if (/\bwhy (is )?dwg (not converting|conversion off)\b/.test(t)) return true;
  if (/\bpdf (tables?|uploaded).*(proposal|boq)\b/.test(t)) return true;
  if (/\bwhy (are there )?no pdf (boq )?proposals\b/.test(t)) return true;
  return false;
}

/**
 * @param {string} text
 * @returns {"part_index"|"boq_scope"|"viewer_geometry"|"dwg_convert"|"pdf_proposals"|""}
 */
export function extractionAskKind(text) {
  const t = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  if (/\bboq\b/.test(t) || /\bwalang laman\b/.test(t)) return "boq_scope";
  if (/\bpart_index\b/.test(t) || /\bparts extracted\b/.test(t) || /\bwalang parts\b/.test(t)) {
    return "part_index";
  }
  if (/\b(xkt|glb|geometry|models?)\b/.test(t)) return "viewer_geometry";
  if (/\bdwg\b/.test(t)) return "dwg_convert";
  if (/\bpdf\b/.test(t) || /\bproposal/.test(t)) return "pdf_proposals";
  return "";
}

/**
 * @param {string} text
 * @param {object[]} rows
 * @returns {object|null}
 */
export function pickExtractionProblem(text, rows) {
  const list = Array.isArray(rows) ? rows : [];
  const kind = extractionAskKind(text);
  if (kind) {
    const hit = list.find((p) => String(p?.id || "") === `extract:${kind}`);
    if (hit) return hit;
  }
  return list[0] || null;
}

function row(id, title, evidence, panelId, priority = "p1") {
  return {
    id,
    priority,
    title,
    evidence,
    panelId,
  };
}

/**
 * Evidence-only extract:* problems. Never invents a count.
 * @param {object} [input]
 * @returns {{ id: string, priority: string, title: string, evidence: string, panelId: string }[]}
 */
export function extractionDeficiencyBoardProblems(input = {}) {
  if (Boolean(input.processWaiting)) return [];
  if (Boolean(input.needsProcess) && !Boolean(input.bidOpened)) return [];

  const raw =
    input.extraction && typeof input.extraction === "object"
      ? input.extraction
      : null;
  if (!raw || raw.processed !== true) return [];

  const opened = Boolean(input.bidOpened);
  const partIndex = readArtifactGlance(raw.part_index);
  const boq = readArtifactGlance(raw.boq_lines);
  const scope = readArtifactGlance(raw.scope_matrix);
  const pdfTables = readArtifactGlance(raw.pdf_table_rows);
  const proposals = readArtifactGlance(raw.pdf_boq_proposals);
  const plan = readArtifactGlance(raw.plan_index);
  const ifc = readArtifactGlance(raw.ifc_inventory);
  const viewer = readArtifactGlance(raw.viewer_scenes);

  /** @type {{ id: string, priority: string, title: string, evidence: string, panelId: string }[]} */
  const out = [];

  if (partIndex.present && partIndex.rows === 0) {
    let occBlocked = false;
    try {
      occBlocked = isOwnerStepOccBlockedFromManifest(getOpenManifest());
    } catch {
      occBlocked = false;
    }
    out.push(
      row(
        "extract:part_index",
        tr("part_index: {n} rows — ingest landed, extraction empty").replace(
          "{n}",
          "0",
        ),
        occBlocked
          ? tr(OCC_DROPLET_LINE)
          : opened
            ? tr(
                "Already Open — part_index.csv has 0 rows. Request reprocess the kit (ID + MEP together) in Versions, then mint types in STEP library. Do not Open again.",
              )
            : tr(
                "Process wrote part_index.csv with 0 rows — the climb cannot mint types from an empty extract. Request reprocess the kit (ID + MEP together) in Versions.",
              ),
        "versions",
      ),
    );
  }

  if (scope.present && scope.rows != null && scope.rows > 0 && boq.present && boq.rows === 0) {
    out.push(
      row(
        "extract:boq_scope",
        tr("boq_lines: {n} rows — scope has trades with no BOQ").replace(
          "{n}",
          "0",
        ),
        tr(
          "scope_matrix: {scope} trade row(s); boq_lines: 0 rows. Empty BOQ blocks costing and Issue. Open Data — then Request reprocess if Hotel BOQ Format.xlsx was in the kit.",
        ).replace("{scope}", String(scope.rows)),
        "data",
      ),
    );
  }

  const cadN = plan.present && plan.cad != null ? plan.cad : null;
  const ifcN = ifc.present && ifc.rows != null ? ifc.rows : null;
  const hasCad = (cadN != null && cadN > 0) || (ifcN != null && ifcN > 0);
  let geomCount = null;
  if (opened) {
    try {
      const man = input.manifest !== undefined ? input.manifest : getOpenManifest();
      const n = countViewerGeometry(man);
      if (n != null) geomCount = n;
    } catch {
      /* fail-open: unknown geometry */
    }
  }
  if (geomCount == null && viewer.present && viewer.rows != null) {
    geomCount = viewer.rows;
  }
  if (hasCad && geomCount === 0) {
    out.push(
      row(
        "extract:viewer_geometry",
        tr("3D scenes on this publish: {n}").replace("{n}", "0"),
        // Opened — no 3D: Request reprocess → Approve · remaining slack.
        // Never Process-as-click to get 3D. Never Open again as the door.
        // Reuses XEOKIT_RUNTIME_ABSENT (already in fil.json). I18N: no new key.
        tr(XEOKIT_RUNTIME_ABSENT),
        "versions",
      ),
    );
  }

  const dwgN = plan.present && plan.dwg != null ? plan.dwg : null;
  if (dwgN != null && dwgN > 0 && input.dwgConvertLive === false) {
    out.push(
      row(
        "extract:dwg_convert",
        tr("DWG uploaded: {n} file(s) — conversion lane off").replace(
          "{n}",
          String(dwgN),
        ),
        tr(
          "plan_index lists DWG but dwg_convert.live is false — files are stored, not extracted. Export to DXF/IFC/STEP or ask ops to enable the convert runner. Open Files.",
        ),
        "files",
      ),
    );
  }

  if (
    pdfTables.present &&
    pdfTables.rows != null &&
    pdfTables.rows > 0 &&
    proposals.present &&
    proposals.rows === 0
  ) {
    out.push(
      row(
        "extract:pdf_proposals",
        tr("pdf_boq_proposals: {n} rows — PDF tables present").replace(
          "{n}",
          "0",
        ),
        tr(
          "pdf_table_rows: {tables} cell row(s); pdf_boq_proposals: 0. Cross-check did not emit proposals. Open Data to inspect tables, then Request reprocess.",
        ).replace("{tables}", String(pdfTables.rows)),
        "data",
      ),
    );
  }

  return out;
}

export default {
  extractionDeficiencyBoardProblems,
  matchExtractionAsk,
  pickExtractionProblem,
  noteExtractionEvidence,
  readExtractionEvidence,
  countViewerGeometry,
};
