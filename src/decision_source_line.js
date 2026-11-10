/**
 * Decision Space file provenance — what Validate / Reject checks first.
 * Field UAT a field user D6: rows exist, but the original file was not painted.
 * Pure. Never invents a SharePoint URL or a workbook path that is not on the entry.
 *
 * @see app/docs/FIELD_UAT_2026_09_01.md
 */

/**
 * @param {unknown} entry
 * @returns {object[]}
 */
export function decisionSourceRefs(entry) {
  const e = entry && typeof entry === "object" ? entry : {};
  const p = e.payload && typeof e.payload === "object" ? e.payload : {};
  const fromEntry = Array.isArray(e.source_refs) ? e.source_refs : [];
  const fromPayload = Array.isArray(p.source_refs) ? p.source_refs : [];
  return fromEntry.length ? fromEntry : fromPayload;
}

/**
 * @param {unknown} entry
 * @param {{ glance?: { from?: string }, mu?: { source?: string } }|null|undefined} [opts]
 * @returns {string} one From: line, or "" when there is nothing to name
 */
export function decisionSourceLine(entry, opts) {
  const e = entry && typeof entry === "object" ? entry : {};
  const p = e.payload && typeof e.payload === "object" ? e.payload : {};
  const refs = decisionSourceRefs(e);
  const ref = refs[0] && typeof refs[0] === "object" ? refs[0] : {};
  const interpreter = String(e.interpreter || "").trim();
  const boq = String(p.boq_line_id || ref.row_key || "").trim();
  const doc = String(ref.doc_id || p.controlling_doc_id || "").trim();
  const rel = String(ref.rel_path || p.step_artifact_rel_path || "").trim();
  const csv = String(ref.csv || p.source_csv || "").trim();
  const workbook = String(ref.workbook || p.source_workbook || "").trim();
  const scenePick = interpreter === "rule:scene_pick";
  const objectId = String(p.object_id || p.global_id || "").trim();

  if (scenePick) {
    return objectId
      ? `From: Open snapshot pick · object ${objectId}`
      : "From: Open snapshot pick — Validate on Decision Space";
  }

  const fromProjection = interpreter.includes("boq_ingest") || Boolean(boq || csv);
  if (!fromProjection && !doc && !rel && !workbook) {
    const fromMill = String(p.From || p.from || "").trim();
    const fromMu = String(
      (opts && opts.glance && opts.glance.from) || (opts && opts.mu && opts.mu.source) || "",
    ).trim();
    const named = fromMill && fromMill !== "0" ? fromMill : fromMu;
    if (!named || named === "0" || /%/.test(named) || /^https?:/i.test(named)) return "";
    return `From: ${named}`;
  }

  const pullName = sourcePullBasename(e);
  const bits = [];
  if (pullName) bits.push(pullName);
  const projection = csv || (fromProjection ? "components.csv" : "");
  if (projection && projection !== pullName) bits.push(projection);
  if (boq) bits.push(`BOQ ${boq}`);
  if (doc && doc !== pullName) bits.push(`drawing ${doc}`);
  if (workbook && _pathBasename(workbook) !== pullName) bits.push(`workbook ${workbook}`);
  if (!doc && !workbook && !pullName) {
    const leftover = leftoverFromName(e, opts);
    bits.push(leftover || "original file not on this entry");
  }
  if (rel && _pathBasename(rel) !== pullName) bits.push(rel);
  return `From: ${bits.join(" · ")}`;
}

/** Mill leftover From: / payload.from when the row has no original file. */
function leftoverFromName(entry, opts) {
  const e = entry && typeof entry === "object" ? entry : {};
  const p = e.payload && typeof e.payload === "object" ? e.payload : {};
  const fromMill = String(p.From || p.from || "").trim();
  const fromMu = String(
    (opts && opts.glance && opts.glance.from) || (opts && opts.mu && opts.mu.source) || "",
  ).trim();
  const named = fromMill && fromMill !== "0" ? fromMill : fromMu;
  if (!named || named === "0" || /%/.test(named) || /^https?:/i.test(named)) return "";
  return _pathBasename(named) || named;
}

const _CELL = /\b([A-Za-z][A-Za-z0-9_]*![A-Z]+[0-9]+)\b/;

/**
 * File and cell a proposal already cited. Empty when the snippet names no cell.
 * @param {unknown} entry
 * @returns {string}
 */
export function decisionCitedCellLine(entry) {
  const e = entry && typeof entry === "object" ? entry : {};
  const p = e.payload && typeof e.payload === "object" ? e.payload : {};
  const snippet = String(p.evidence_snippet || e.evidence_snippet || "").trim();
  const hit = snippet.match(_CELL);
  if (!hit) return "";
  const file = _pathBasename(String(p.rel_path || e.rel_path || ""))
    || String(p.source_ref || e.source_ref || "").trim();
  if (!file || /^https?:/i.test(file)) return "";
  return `From: ${file} · ${hit[1]}`;
}

/**
 * Last path segment — a reading of the path, not a new name.
 * @param {string} raw
 */
function _pathBasename(raw) {
  const s = String(raw || "").trim();
  if (!s || /^https?:/i.test(s)) return "";
  const parts = s.replace(/\\/g, "/").split("/").filter(Boolean);
  const last = parts[parts.length - 1] || "";
  if (!last || /^https?:/i.test(last)) return "";
  return last;
}

/**
 * SharePoint / upload basename already on the entry — never a Graph URL.
 * Prefer the pull path, then the workbook. Drawing ids stay "drawing …".
 * @param {unknown} entry
 * @returns {string}
 */
export function sourcePullBasename(entry) {
  const e = entry && typeof entry === "object" ? entry : {};
  const p = e.payload && typeof e.payload === "object" ? e.payload : {};
  const refs = decisionSourceRefs(e);
  const ref = refs[0] && typeof refs[0] === "object" ? refs[0] : {};
  const rel = String(ref.rel_path || p.step_artifact_rel_path || p.rel_path || "").trim();
  const fromRel = _pathBasename(rel);
  if (fromRel) return fromRel;
  return _pathBasename(ref.workbook || p.source_workbook || "");
}

/**
 * Drawing id the operator can open in Document Control — never invented.
 * @param {unknown} entry
 * @returns {string}
 */
export function decisionSourceDocId(entry) {
  const e = entry && typeof entry === "object" ? entry : {};
  const p = e.payload && typeof e.payload === "object" ? e.payload : {};
  const refs = decisionSourceRefs(e);
  const ref = refs[0] && typeof refs[0] === "object" ? refs[0] : {};
  return String(ref.doc_id || p.controlling_doc_id || "").trim();
}

/**
 * Workbook path on the entry — never invented.
 * @param {unknown} entry
 * @returns {string}
 */
export function decisionSourceWorkbook(entry) {
  const e = entry && typeof entry === "object" ? entry : {};
  const p = e.payload && typeof e.payload === "object" ? e.payload : {};
  const refs = decisionSourceRefs(e);
  const ref = refs[0] && typeof refs[0] === "object" ? refs[0] : {};
  return String(ref.workbook || p.source_workbook || "").trim();
}

/**
 * Last path segment of the workbook — a reading of the path, not a new name.
 * @param {unknown} entry
 * @returns {string}
 */
export function decisionSourceWorkbookName(entry) {
  const raw = decisionSourceWorkbook(entry);
  if (!raw) return "";
  const parts = raw.replace(/\\/g, "/").split("/").filter(Boolean);
  return parts[parts.length - 1] || raw;
}

/**
 * True when a drawing id or workbook is already on the entry.
 * @param {unknown} entry
 * @returns {boolean}
 */
export function entryNamesOriginalFile(entry) {
  return Boolean(decisionSourceDocId(entry) || decisionSourceWorkbook(entry));
}

export default {
  decisionCitedCellLine,
  decisionSourceLine,
  decisionSourceRefs,
  decisionSourceDocId,
  decisionSourceWorkbook,
  decisionSourceWorkbookName,
  entryNamesOriginalFile,
  sourcePullBasename,
};
