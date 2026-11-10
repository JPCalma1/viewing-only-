/**
 * Feed gate — the file-type contract, browser mirror (FEED_GATE.md §2).
 *
 * The Python table (`cad_pipeline/transform/ingest_contract.py`) is the truth
 * and bites at Process. This mirror lets the pull say, at the door, what
 * Process will refuse — same table, same reasons, same verdict enums.
 * `ingest_contract.spec.js` holds the two in parity; never edit one alone.
 *
 * Verdicts: pass · quarantine · needs_export. A quarantine reason is one
 * sentence — the disease and the fix. Nothing here converts or guesses.
 */

export const VERDICTS = Object.freeze(["pass", "quarantine", "needs_export"]);
export const HEAD_SAMPLE_BYTES = 2_000_000;

export const CONTRACT = Object.freeze({
  dxf: { family: "cad_geom", may_become: ["geometry", "envelopes", "part_index"], never: ["rcd", "boq"], facets: ["insunits"] },
  step: { family: "step", may_become: ["part_index", "geometry"], never: ["rcd", "boq"], facets: ["iso_10303", "file_schema", "step_units"] },
  stp: { family: "step", may_become: ["part_index", "geometry"], never: ["rcd", "boq"], facets: ["iso_10303", "file_schema", "step_units"] },
  stpz: { family: "step", may_become: ["part_index", "geometry"], never: ["rcd", "boq"], facets: [] },
  ifc: { family: "cad_geom", may_become: ["ifc_inventory", "geometry"], never: ["rcd", "boq"], facets: ["iso_10303", "ifc_schema", "ifc_units"] },
  dwg: { family: "cad_needs_export", may_become: ["dxf (convert runner)"], never: ["rcd", "boq"], facets: [] },
  rvt: { family: "cad_needs_export", may_become: ["ifc (export)"], never: ["rcd", "boq"], facets: [] },
  skp: { family: "cad_needs_export", may_become: ["ifc / dxf (export)"], never: ["rcd", "boq"], facets: [] },
  csv: { family: "table", may_become: ["boq_lines", "vendor_catalog", "schedule_takeoff"], never: ["geometry", "rcd"], facets: ["header_row", "table_family"] },
  xlsx: { family: "table", may_become: ["boq_lines", "vendor_catalog", "schedule_takeoff"], never: ["geometry", "rcd"], facets: ["table_family"] },
  xls: { family: "table", may_become: ["boq_lines", "vendor_catalog"], never: ["geometry", "rcd"], facets: ["table_family"] },
  xlsm: { family: "table", may_become: ["boq_lines", "vendor_catalog"], never: ["geometry", "rcd"], facets: ["table_family"] },
  pdf: { family: "intent", may_become: ["rcd1_drafts", "boq_takeoff_proposals", "page_index"], never: ["bim", "geometry"], facets: ["pdf_magic", "text_layer"] },
  png: { family: "image", may_become: ["image_bank"], never: ["rcd", "boq", "geometry"], facets: [] },
  jpg: { family: "image", may_become: ["image_bank"], never: ["rcd", "boq", "geometry"], facets: [] },
  jpeg: { family: "image", may_become: ["image_bank"], never: ["rcd", "boq", "geometry"], facets: [] },
  tif: { family: "image", may_become: ["image_bank"], never: ["rcd", "boq", "geometry"], facets: [] },
  tiff: { family: "image", may_become: ["image_bank"], never: ["rcd", "boq", "geometry"], facets: [] },
});

/** Reasons — verbatim the Python constants (parity-locked). */
export const REASONS = Object.freeze({
  R_EMPTY: "Empty file (0 bytes) — re-export and pull again.",
  R_DXF_NO_UNITS: "DXF declares no units ($INSUNITS missing or 0) — set drawing units in CAD, re-export, pull again.",
  R_DXF_IMPERIAL: "DXF is in {unit} — export in millimetres (metric) and pull again.",
  R_STEP_NOT_STEP: "Not a STEP file (no ISO-10303-21 header) — corrupt or misnamed; re-export from CAD.",
  R_STEP_TRUNCATED: "STEP header incomplete (no FILE_SCHEMA) — the export was cut short; re-export.",
  R_STEP_IMPERIAL: "STEP length unit is inches — export in millimetres and pull again.",
  R_IFC_NOT_IFC: "Not an IFC file (no ISO-10303-21 / IFC schema header) — corrupt or misnamed; re-export.",
  R_IFC_IMPERIAL: "IFC length unit is imperial — export in millimetres and pull again.",
  R_CSV_NO_HEADER: "No header row found in the first lines — add a header row (e.g. item, description, qty, unit) and pull again.",
  R_PDF_NOT_PDF: "Not a PDF (no %PDF- header) — corrupt or misnamed; export again.",
  R_XLSX_NOT_XLSX: "Not an .xlsx workbook (no ZIP signature) — an old .xls renamed, or corrupt; save as .xlsx again.",
  R_XLS_NOT_XLS: "Not an .xls workbook (no OLE signature) — corrupt or misnamed; save as .xlsx.",
  R_XLSX_NO_HEADER: "No header row found on any sheet — add a header row (e.g. item, description, qty, unit) and pull again.",
  N_NEEDS_EXPORT: "{ext} is stored, not extracted — export to IFC / DXF / STEP first (platform gap, not your naming).",
  N_PDF_NO_TEXT: "No text layer in the sampled pages — Process cannot read notes or tables from it (OCR is not in policy); page index only.",
  N_STEP_UNITS_UNSEEN: "Length unit not in the sampled header — Process reads the full file; unit is confirmed at extract.",
});

const DXF_UNIT_NAMES = { 1: "inches", 2: "feet", 3: "miles", 4: "millimetres", 5: "centimetres", 6: "metres", 7: "kilometres", 8: "microinches", 9: "mils", 10: "yards" };
const DXF_METRIC = new Set([4, 5, 6, 7]);
const RE = {
  dxfInsunits: /\$INSUNITS\s*\r?\n\s*70\s*\r?\n\s*(\d+)/,
  stepMm: /SI_UNIT\s*\(\s*\.MILLI\.\s*,\s*\.METRE\.\s*\)/,
  stepM: /SI_UNIT\s*\(\s*\$\s*,\s*\.METRE\.\s*\)/,
  stepInch: /CONVERSION_BASED_UNIT\s*\(\s*'INCH'/i,
  ifcLen: /IFCSIUNIT\s*\(\s*\*\s*,\s*\.LENGTHUNIT\.\s*,\s*(\$|\.MILLI\.|\.CENTI\.)\s*,\s*\.METRE\.\s*\)/,
  ifcInch: /IFCCONVERSIONBASEDUNIT\s*\([^)]*\.LENGTHUNIT\.[^)]*'(INCH|FOOT|FEET)'/i,
  vendorHeader: /^(sku|item[_ ]?code|part[_ ]?no|unit[_ ]?price|price|rrp|list[_ ]?price|moq|lead[_ ]?time)$/i,
  vendorName: /(^|[^a-z0-9])(vendor|pricelist|price[_-]?list|supplier|fernane|sku[_-]?list|catalog(ue)?)([^a-z0-9]|$)/i,
};

export function extOf(name) {
  const m = /\.([a-z0-9]+)$/i.exec(String(name || "").trim());
  return m ? m[1].toLowerCase() : "";
}

export function contractRow(ext) {
  return CONTRACT[String(ext || "").toLowerCase()] || { family: "other", may_become: [], never: [], facets: [] };
}

function _text(head) {
  if (head == null) return "";
  if (typeof head === "string") return head.slice(0, HEAD_SAMPLE_BYTES);
  const bytes = head instanceof Uint8Array ? head : new Uint8Array(head);
  const slice = bytes.subarray(0, Math.min(bytes.length, HEAD_SAMPLE_BYTES));
  let s = "";
  const CHUNK = 8192;
  for (let i = 0; i < slice.length; i += CHUNK) {
    s += String.fromCharCode.apply(null, slice.subarray(i, i + CHUNK));
  }
  return s; // latin1 — magic bytes and ASCII headers survive
}

function _q(out, reason) {
  out.verdict = "quarantine";
  out.reason = reason;
  return out;
}

/**
 * Run the contract on one file's name + sampled bytes. Never throws.
 * @param {string} name
 * @param {{ head?: Uint8Array|ArrayBuffer|string|null, headers?: string[], size?: number }} [opts]
 */
export function gateFile(name, opts = {}) {
  const ext = extOf(name);
  const row = contractRow(ext);
  const out = { verdict: "pass", reason: "", ext, family: row.family, facets: {}, may_become: [...row.may_become], never: [...row.never] };
  const head = opts.head;
  const headLen = head == null ? null : typeof head === "string" ? head.length : head.byteLength ?? head.length ?? 0;
  if (opts.size === 0 || (headLen === 0 && opts.size == null && head != null)) return _q(out, REASONS.R_EMPTY);
  if (row.family === "cad_needs_export") {
    out.verdict = "needs_export";
    out.reason = REASONS.N_NEEDS_EXPORT.replace("{ext}", ext.toUpperCase());
    return out;
  }
  if (head == null) {
    out.facets.sampled = false;
    return out;
  }
  out.facets.sampled = true;
  try {
    const t = _text(head);
    if (ext === "dxf") return _dxf(out, t);
    if (ext === "step" || ext === "stp") return _step(out, t);
    if (ext === "ifc") return _ifc(out, t);
    if (ext === "csv") return _csv(out, t, opts.headers, name);
    if (ext === "xlsx" || ext === "xlsm") {
      // B3: bytes say workbook-or-not here; the header row is read from the bytes at Process (Python truth).
      if (!_startsWithBytes(head, [0x50, 0x4b, 0x03, 0x04])) return _q(out, REASONS.R_XLSX_NOT_XLSX);
      return _tableFamily(out, name, opts.headers);
    }
    if (ext === "xls") {
      if (!_startsWithBytes(head, [0xd0, 0xcf, 0x11, 0xe0])) return _q(out, REASONS.R_XLS_NOT_XLS);
      return _tableFamily(out, name, opts.headers);
    }
    if (ext === "pdf") return _pdf(out, t);
  } catch (e) {
    out.facets.gate_error = String((e && e.message) || e).slice(0, 120);
  }
  return out;
}

function _dxf(out, t) {
  const m = RE.dxfInsunits.exec(t);
  if (!m) {
    out.facets.units = "undeclared";
    return _q(out, REASONS.R_DXF_NO_UNITS);
  }
  const code = Number(m[1]);
  if (code === 0) {
    out.facets.units = "unitless";
    return _q(out, REASONS.R_DXF_NO_UNITS);
  }
  const unit = DXF_UNIT_NAMES[code] || `INSUNITS ${code}`;
  out.facets.units = unit;
  if (!DXF_METRIC.has(code)) return _q(out, REASONS.R_DXF_IMPERIAL.replace("{unit}", unit));
  return out;
}

function _step(out, t) {
  if (!t.trimStart().startsWith("ISO-10303-21")) return _q(out, REASONS.R_STEP_NOT_STEP);
  if (!t.includes("FILE_SCHEMA")) return _q(out, REASONS.R_STEP_TRUNCATED);
  if (RE.stepInch.test(t)) {
    out.facets.units = "inches";
    return _q(out, REASONS.R_STEP_IMPERIAL);
  }
  if (RE.stepMm.test(t)) out.facets.units = "millimetres";
  else if (RE.stepM.test(t)) out.facets.units = "metres";
  else {
    out.facets.units = "unseen";
    out.reason = REASONS.N_STEP_UNITS_UNSEEN;
  }
  return out;
}

function _ifc(out, t) {
  if (!t.trimStart().startsWith("ISO-10303-21") || !t.includes("FILE_SCHEMA") || !t.slice(0, 4000).includes("IFC")) {
    return _q(out, REASONS.R_IFC_NOT_IFC);
  }
  if (RE.ifcInch.test(t)) {
    out.facets.units = "imperial";
    return _q(out, REASONS.R_IFC_IMPERIAL);
  }
  const m = RE.ifcLen.exec(t);
  if (m) out.facets.units = m[1] === ".MILLI." ? "millimetres" : m[1] === ".CENTI." ? "centimetres" : "metres";
  else {
    out.facets.units = "unseen";
    out.reason = REASONS.N_STEP_UNITS_UNSEEN;
  }
  return out;
}

function _firstHeaderRow(t) {
  const lines = t.split(/\r?\n/).slice(0, 40);
  for (const line of lines) {
    const cells = line.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, ""));
    if (cells.filter(Boolean).length >= 2 && cells.some((c) => /[a-z]/i.test(c))) return cells;
  }
  return [];
}

function _csv(out, t, headers, name) {
  const hdrs = (headers && headers.length ? headers : _firstHeaderRow(t)).filter((h) => String(h || "").trim());
  if (!hdrs.length) return _q(out, REASONS.R_CSV_NO_HEADER);
  out.facets.headers = hdrs.length;
  return _tableFamily(out, name, hdrs);
}

function _startsWithBytes(head, sig) {
  if (head == null) return false;
  if (typeof head === "string") return sig.every((b, i) => head.charCodeAt(i) === b);
  const bytes = head instanceof Uint8Array ? head : new Uint8Array(head);
  return bytes.length >= sig.length && sig.every((b, i) => bytes[i] === b);
}

function _tableFamily(out, name, headersOpt) {
  // headers undefined/null ⇒ not read on this lane (the browser never unzips a workbook);
  // [] ⇒ read and found nothing ⇒ the same rule as CSV (Python truth, gate_path).
  const headers = Array.isArray(headersOpt) ? headersOpt : [];
  out.facets.headers = Array.isArray(headersOpt) ? headers.length : "read at Process";
  if (Array.isArray(headersOpt) && !headers.length) return _q(out, REASONS.R_XLSX_NO_HEADER);
  const norm = headers.map((h) => String(h || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""));
  const vendorish = norm.some((h) => RE.vendorHeader.test(h.replace(/_/g, " ")) || RE.vendorHeader.test(h));
  const hasQty = norm.some((h) => /^(qty|quantity|no_of_units)$/.test(h));
  if ((vendorish && !hasQty) || RE.vendorName.test(String(name || ""))) {
    out.facets.table_family = "vendor_catalog";
    out.family = "vendor_catalog";
    out.may_become = ["vendor_catalog"];
    out.never = ["boq_lines", "rcd", "geometry"]; // JB-9
  } else {
    out.facets.table_family = "commercial";
  }
  return out;
}

function _pdf(out, t) {
  // Baseline initialization starts with PDF only — the first door. Say
  // "scanned" only when the bytes can tell (mirror of the Python rule).
  if (!t.trimStart().startsWith("%PDF-")) return _q(out, REASONS.R_PDF_NOT_PDF);
  if (t.includes("/Font") || t.includes("/Text") || t.includes("\nBT\n") || t.includes(" BT\n")) out.facets.text_layer = true;
  else if (t.includes("/ObjStm")) out.facets.text_layer = "unknown"; // compressed objects — Process reads the full file
  else if (t.includes("/Image")) {
    out.facets.text_layer = false;
    out.reason = REASONS.N_PDF_NO_TEXT;
  } else out.facets.text_layer = "unknown";
  return out;
}

/** Short chip text for a verdict (the row says it in three words). */
export function gateChipLabel(v) {
  if (!v) return "";
  if (v.verdict === "quarantine") return "refused at the feed gate";
  if (v.verdict === "needs_export") return "needs export";
  if (v.reason) return "note";
  return "";
}

export default { CONTRACT, REASONS, VERDICTS, contractRow, extOf, gateChipLabel, gateFile };
