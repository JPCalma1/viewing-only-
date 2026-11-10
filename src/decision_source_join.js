/**
 * Join published components.csv onto Decision Space entries by BOQ id.
 * Field UAT a field user D6 leftover: already-seeded rows lack controlling_doc_id
 * until Interpret after Publish. The live catalogue already has the drawing.
 * Pure overlay — never invents a SharePoint URL or a workbook that is not
 * on the CSV row. Payload fields already set win.
 */

/**
 * @param {unknown} rows
 * @returns {Map<string, Record<string, string>>}
 */
export function indexComponentsByBoq(rows) {
  const map = new Map();
  if (!Array.isArray(rows)) return map;
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const id = String(row.boq_line_id || "").trim();
    if (!id || map.has(id)) continue;
    map.set(id, row);
  }
  return map;
}

/**
 * @param {unknown} entry
 * @returns {string}
 */
export function decisionBoqLineId(entry) {
  const e = entry && typeof entry === "object" ? entry : {};
  const p = e.payload && typeof e.payload === "object" ? e.payload : {};
  return String(p.boq_line_id || "").trim();
}

function _fillBlank(current, next) {
  const have = String(current || "").trim();
  if (have) return have;
  return String(next || "").trim();
}

/**
 * Overlay catalogue cells onto a copy of the entry when the payload is blank.
 * @param {object} entry
 * @param {Record<string, string>|null|undefined} row
 * @returns {object}
 */
export function joinDecisionSourceFromRow(entry, row) {
  const e = entry && typeof entry === "object" ? { ...entry } : {};
  const p = e.payload && typeof e.payload === "object" ? { ...e.payload } : {};
  if (!row || typeof row !== "object") {
    e.payload = p;
    return e;
  }
  p.controlling_doc_id = _fillBlank(p.controlling_doc_id, row.controlling_doc_id);
  p.controlling_doc_revision = _fillBlank(
    p.controlling_doc_revision,
    row.controlling_doc_revision,
  );
  p.controlling_doc_status = _fillBlank(p.controlling_doc_status, row.controlling_doc_status);
  p.step_artifact_rel_path = _fillBlank(p.step_artifact_rel_path, row.step_artifact_rel_path);
  p.source_workbook = _fillBlank(p.source_workbook, row.source_workbook);
  const published = String(row.controlling_doc_revision || "").trim();
  if (published) p.published_controlling_doc_revision = published;
  if (!String(p.source_csv || "").trim()) p.source_csv = "components.csv";
  e.payload = p;
  return e;
}

/**
 * @param {unknown[]} entries
 * @param {unknown} rows
 * @returns {object[]}
 */
export function joinDecisionEntries(entries, rows) {
  const byBoq = indexComponentsByBoq(rows);
  return (Array.isArray(entries) ? entries : []).map((entry) =>
    joinDecisionSourceFromRow(entry, byBoq.get(decisionBoqLineId(entry))),
  );
}

/**
 * Manifest → public components.csv URL. Empty when the bid is not Open.
 * @param {unknown} manifest
 * @returns {string}
 */
export function componentsCsvUrlFromManifest(manifest) {
  const m = manifest && typeof manifest === "object" ? manifest : {};
  const v = m.viewer && typeof m.viewer === "object" ? m.viewer : {};
  const o = v.outputArtifacts && typeof v.outputArtifacts === "object" ? v.outputArtifacts : {};
  return String(o.componentsCsv || o.reuseCatalogueCsv || "").trim();
}

/**
 * Fail-open: fetch the published catalogue and join, or return entries unchanged.
 * @param {unknown[]} entries
 * @param {{ getManifest?: Function, loadCatalogue?: Function }} [opts]
 * @returns {Promise<object[]>}
 */
export async function joinDecisionEntriesFromCatalogue(entries, opts = {}) {
  const list = Array.isArray(entries) ? entries : [];
  const getManifest = opts.getManifest;
  const load = opts.loadCatalogue;
  if (!list.length || typeof getManifest !== "function" || typeof load !== "function") {
    return list;
  }
  let url = "";
  try {
    url = componentsCsvUrlFromManifest(getManifest());
  } catch {
    return list;
  }
  if (!url) return list;
  try {
    const cat = await load(url);
    return joinDecisionEntries(list, cat && cat.rows);
  } catch {
    return list;
  }
}

export default {
  indexComponentsByBoq,
  decisionBoqLineId,
  joinDecisionSourceFromRow,
  joinDecisionEntries,
  componentsCsvUrlFromManifest,
  joinDecisionEntriesFromCatalogue,
};
