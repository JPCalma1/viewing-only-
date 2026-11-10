/**
 * Mixed-package file sort — each operator file names its door.
 *
 * PDF notes → RCD¹ (table-fold extract). STEP → parts bank (never RCD).
 * DWG/DXF/CAD → ingest / geometry (jailbreak if skip). BOQ / Excel →
 * commercial. Vendor catalog CSV → Vendor catalog (who supplies — not
 * part_types, not RCD, not BOQ). Images → image bank if wired.
 *
 * Filename cues only on this leaf (no Graph scrape, no invented SKUs).
 * Process-side header peek lives in ingest_file_sort.py.
 */

import { peekXlsxHeadersFromBytes, peekXlsxHeadersFromFile } from "./ingest_xlsx_peek.js";
import { readZipCatalogMembersFromFile } from "./ingest_zip_peek.js";

export const SORT_KINDS = Object.freeze([
  "rcd_pdf",
  "step",
  "cad_geom",
  "cad_needs_export",
  "boq_commercial",
  "vendor_catalog",
  "image",
  "other",
]);

const STEP_EXT = new Set(["step", "stp", "stpz"]);
const CAD_GEOM_EXT = new Set(["ifc", "dxf"]);
const CAD_EXPORT_EXT = new Set(["dwg", "rvt", "skp", "3dm", "blend"]);
const TABLE_EXT = new Set(["csv", "xlsx", "xls", "xlsm"]);
const PDF_EXT = new Set(["pdf"]);
const IMAGE_EXT = new Set(["png", "jpg", "jpeg", "gif", "webp", "tif", "tiff", "bmp"]);

const SOURCE_BY_EXT = Object.freeze({
  pdf: "intent",
  xlsx: "commercial",
  xls: "commercial",
  xlsm: "commercial",
  csv: "commercial",
  ifc: "cad",
  step: "cad",
  stp: "cad",
  stpz: "cad",
  dxf: "cad",
  dwg: "cad",
  rvt: "cad",
  skp: "cad",
});

/** Strong vendor-pack names — not a lone "sku" or "catalog" on a finish schedule. */
const VENDOR_NAME_RE =
  /(^|[^a-z0-9])(vendor|pricelist|price[_-]?list|supplier|fernane|sku[_-]?list)([^a-z0-9]|$)/i;
const VENDOR_CATALOG_RE = /(^|[^a-z0-9])catalog(ue)?([^a-z0-9]|$)/i;
const BOQ_NAME_RE =
  /(^|[^a-z0-9])(boq|bill[_-]?of[_-]?(qty|quantit\w*)|takeoff|quantit\w*|rate[_-]?card|commercial)([^a-z0-9]|$)/i;

export function extOf(name) {
  const base = String(name || "").split(/[/\\]/).pop() || "";
  const i = base.lastIndexOf(".");
  return i >= 0 ? base.slice(i + 1).toLowerCase() : "";
}

export function fileLabel(entry) {
  if (!entry) return "";
  if (typeof entry === "string") return entry;
  return String(entry.relPath || entry.name || entry.file?.name || "");
}

function cueName(name) {
  return String(name || "").split(/[/\\]/).pop() || "";
}

export function looksVendorPackName(name) {
  const file = cueName(name);
  const base = file.replace(/\.[^.]+$/, "");
  if (VENDOR_NAME_RE.test(base) || VENDOR_NAME_RE.test(file)) return true;
  const ext = extOf(file);
  if (TABLE_EXT.has(ext) && VENDOR_CATALOG_RE.test(base)) return true;
  const parts = String(name || "").replace(/\\/g, "/").split("/");
  if (parts.length > 1 && TABLE_EXT.has(ext)) {
    const parent = String(parts[parts.length - 2] || "").trim().toLowerCase();
    if (parent === "catalog" || parent === "vendor catalog") return true;
  }
  return false;
}

export function looksBoqName(name) {
  return BOQ_NAME_RE.test(cueName(name));
}

/**
 * One file → one kind. Vendor filename on a table wins over BOQ so a
 * price list never silently becomes commercial.
 * @param {string|{relPath?:string,name?:string,file?:{name?:string}}} entry
 * @param {{ dwgConvertAvailable?: boolean }} [opts]
 */
export function sortOneFile(entry, opts = {}) {
  const label = fileLabel(entry);
  const ext = extOf(label);
  const dwgLive = Boolean(opts.dwgConvertAvailable);

  if (STEP_EXT.has(ext)) {
    return {
      kind: "step",
      sourceType: "cad",
      door: "STEP library / parts bank",
      note: "STEP library — not RCD extract",
    };
  }
  if (CAD_GEOM_EXT.has(ext) || (ext === "dwg" && dwgLive)) {
    return {
      kind: "cad_geom",
      sourceType: "cad",
      door: "Ingest / geometry",
      note: ext === "dwg" ? "DWG→DXF on Process" : "CAD geometry extract",
    };
  }
  if (CAD_EXPORT_EXT.has(ext)) {
    return {
      kind: "cad_needs_export",
      sourceType: "cad",
      door: "Export to IFC/DXF/STEP first",
      note: "stored but not extracted — platform gap",
    };
  }
  const headers = Array.isArray(opts.headers)
    ? opts.headers
    : Array.isArray(entry?.headers)
      ? entry.headers
      : Array.isArray(entry?.csvHeaders)
        ? entry.csvHeaders
        : [];
  if (
    TABLE_EXT.has(ext) &&
    (looksVendorPackName(label) || headersLookVendorCatalog(headers))
  ) {
    return {
      kind: "vendor_catalog",
      sourceType: "vendor",
      door: "Vendor catalog",
      note: "vendor catalog — not BOQ, not RCD, not part_types",
    };
  }
  if (PDF_EXT.has(ext) && headersLookVendorCatalog(headers)) {
    return {
      kind: "vendor_catalog",
      sourceType: "vendor",
      door: "Vendor catalog",
      note: "vendor catalog — not BOQ, not RCD, not part_types",
    };
  }
  if (ext === "zip" && headersLookVendorCatalog(headers)) {
    return {
      kind: "vendor_catalog",
      sourceType: "vendor",
      door: "Vendor catalog",
      note: "vendor catalog — not BOQ, not RCD, not part_types",
    };
  }
  if (TABLE_EXT.has(ext)) {
    return {
      kind: "boq_commercial",
      sourceType: "commercial",
      door: "BOQ / archive rates",
      note: "commercial / BOQ — not vendor SKUs",
    };
  }
  if (PDF_EXT.has(ext)) {
    return {
      kind: "rcd_pdf",
      sourceType: "intent",
      door: "RCD¹ draft (PDF notes + table cells)",
      note: "PDF notes — not STEP, not vendor catalog",
    };
  }
  if (IMAGE_EXT.has(ext)) {
    return {
      kind: "image",
      sourceType: "system",
      door: "Image bank",
      note: "image — not RCD, not parts, not vendor SKUs",
    };
  }
  return {
    kind: "other",
    sourceType: SOURCE_BY_EXT[ext] || "system",
    door: "named skip",
    note: "stored — no matching extract table",
  };
}

/** Auto source_type for Add Files — vendor pack CSV lands vendor, not commercial. */
export function inferSourceType(name, headers) {
  return sortOneFile(name, { headers }).sourceType;
}

const SKU_KEYS = new Set([
  "sku",
  "code",
  "item_code",
  "product_code",
  "part_no",
  "part_number",
  "model",
  "ref",
  "catalog_no",
]);
const PRICE_KEYS = new Set([
  "unit_price",
  "unit_price_php",
  "price",
  "price_php",
  "rate",
  "rate_php",
  "amount",
  "unit_cost",
]);
const QTY_KEYS = new Set([
  "qty",
  "quantity",
  "total_qty",
  "qty_nos",
  "nos",
  "count",
  "qnty",
  "qtty",
  "qty_m2",
  "no_of_units",
  "no_of",
  "pcs",
  "nr",
  "nrs",
  "no_of_items",
]);
const DESC_KEYS = new Set([
  "description",
  "desc",
  "item_description",
  "item_desc",
  "work",
  "works",
  "particulars",
  "activity",
  "bill_description",
  "scope_of_work",
  "narration",
  "description_of_works",
  "description_of_work",
  "desc_of_works",
  "desc_of_work",
  "works_description",
]);
const HEADER_SCAN_LINES = 8;

export function normaliseHeader(raw) {
  let s = String(raw || "").trim().toLowerCase();
  s = s.replace(/[()]/g, " ").replace(/\//g, " ");
  s = s.replace(/[\s-]+/g, "_");
  s = s.replace(/[^a-z0-9_]/g, "");
  return s.replace(/_+/g, "_").replace(/^_|_$/g, "");
}

export function detectCsvDelimiter(text) {
  const raw = String(text || "").replace(/^\uFEFF/, "");
  const line = raw.split(/\r|\n/).find((l) => String(l).trim()) || "";
  const semi = (line.match(/;/g) || []).length;
  const comma = (line.match(/,/g) || []).length;
  return semi >= 2 && semi > comma ? ";" : ",";
}

function parseCsvLine(line, delim = ",") {
  const out = [];
  let cur = "";
  let quoted = false;
  const sep = delim || ",";
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }
    if (ch === sep && !quoted) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out;
}

/** Qty + description — a takeoff header, not a title row. Never invents cells. */
export function headersLookQtyDescription(headers) {
  const list = Array.isArray(headers) ? headers : [];
  const norms = new Set(list.map(normaliseHeader).filter(Boolean));
  if (!norms.size) return false;
  if (headersLookVendorCatalog(list)) return false;
  let hasQty = false;
  let hasDesc = false;
  for (const key of norms) {
    if (QTY_KEYS.has(key)) hasQty = true;
    if (DESC_KEYS.has(key)) hasDesc = true;
  }
  return hasQty && hasDesc;
}

/** Header cells from a CSV text prefix — skips a title row. Never invents cells. */
export function peekCsvHeadersFromText(text) {
  const raw = String(text || "").replace(/^\uFEFF/, "");
  const lines = raw.split(/\r\n|\n|\r/);
  let seen = 0;
  let fallback = [];
  for (const line of lines) {
    if (!String(line).trim()) continue;
    seen += 1;
    if (seen > HEADER_SCAN_LINES) break;
    const cells = parseCsvLine(line, detectCsvDelimiter(line))
      .map((c) => String(c).trim())
      .filter(Boolean);
    if (!cells.length) continue;
    if (!fallback.length) fallback = cells;
    if (headersLookVendorCatalog(cells) || headersLookQtyDescription(cells)) {
      return cells;
    }
  }
  return fallback;
}

/** SKU + price without qty — a price list, not a takeoff. Never invents SKUs. */
export function headersLookVendorCatalog(headers) {
  const list = Array.isArray(headers) ? headers : [];
  const norms = new Set(list.map(normaliseHeader).filter(Boolean));
  if (!norms.size) return false;
  let hasSku = false;
  let hasPrice = false;
  let hasQty = false;
  for (const key of norms) {
    if (SKU_KEYS.has(key)) hasSku = true;
    if (PRICE_KEYS.has(key)) hasPrice = true;
    if (QTY_KEYS.has(key)) hasQty = true;
  }
  return hasSku && hasPrice && !hasQty;
}

function readFilePrefix(file) {
  if (typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const Reader = globalThis.FileReader;
    if (!Reader) {
      resolve("");
      return;
    }
    const reader = new Reader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error("read"));
    const chunk = typeof file.slice === "function" ? file.slice(0, 4096) : file;
    reader.readAsText(chunk);
  });
}

export async function peekCsvHeadersFromFile(file) {
  if (!file) return [];
  const label = file.name || "";
  const ext = extOf(label);
  if (!TABLE_EXT.has(ext) && ext !== "pdf" && ext !== "zip") return [];
  if (ext === "zip") {
    try {
      const members = await readZipCatalogMembersFromFile(file);
      for (const member of members) {
        let csv = [];
        try {
          csv = peekCsvHeadersFromText(new TextDecoder().decode(member.bytes));
        } catch {
          csv = [];
        }
        if (headersLookVendorCatalog(csv)) return csv;
        try {
          const xlsx = await peekXlsxHeadersFromBytes(member.bytes);
          if (headersLookVendorCatalog(xlsx)) return xlsx;
        } catch {
          /* unread workbook member */
        }
      }
    } catch {
      /* unread zip */
    }
    return [];
  }
  let csv = [];
  try {
    csv = peekCsvHeadersFromText(await readFilePrefix(file));
    if (headersLookVendorCatalog(csv)) return csv;
  } catch {
    csv = [];
  }
  try {
    const xlsx = await peekXlsxHeadersFromFile(file);
    if (xlsx.length) return xlsx;
  } catch {
    /* unread workbook */
  }
  return csv;
}

/**
 * Attach first-row headers onto queue entries so sort + infer match Process.
 * Mutates `csvHeaders` on objects that already have a `.file`.
 */
export async function enrichFilesWithCsvHeaders(files) {
  const list = Array.isArray(files) ? files : [];
  const out = [];
  for (const entry of list) {
    if (!entry || typeof entry === "string") {
      out.push(entry);
      continue;
    }
    const cached = entry.headers || entry.csvHeaders;
    if (Array.isArray(cached) && cached.length) {
      out.push(entry);
      continue;
    }
    const file =
      entry.file && typeof entry.file.slice === "function"
        ? entry.file
        : typeof entry.slice === "function"
          ? entry
          : null;
    if (!file) {
      out.push(entry);
      continue;
    }
    const headers = await peekCsvHeadersFromFile(file);
    if (entry.file) entry.csvHeaders = headers;
    out.push(Object.assign(entry, { headers, csvHeaders: headers }));
  }
  return out;
}

/**
 * @param {Array<string|object>} files
 * @param {{ dwgConvertAvailable?: boolean }} [opts]
 */
export function sortMixedPackage(files, opts = {}) {
  const list = Array.isArray(files) ? files : [];
  const counts = {
    rcd_pdf: 0,
    step: 0,
    cad_geom: 0,
    cad_needs_export: 0,
    boq_commercial: 0,
    vendor_catalog: 0,
    image: 0,
    other: 0,
  };
  const items = [];
  for (const entry of list) {
    const sorted = sortOneFile(entry, opts);
    counts[sorted.kind] = (counts[sorted.kind] || 0) + 1;
    items.push({ label: fileLabel(entry), ...sorted });
  }
  return {
    total: list.length,
    empty: list.length === 0,
    counts,
    items,
    dwgConvertAvailable: Boolean(opts.dwgConvertAvailable),
  };
}

function _bit(n, one, many) {
  if (!n) return "";
  return n === 1 ? `1 ${one}` : `${n} ${many}`;
}

/**
 * Honesty bits for the ingest strip — each kind names its door.
 * @param {ReturnType<typeof sortMixedPackage>} pack
 * @returns {string[]}
 */
export function mixedPackageBits(pack) {
  const c = pack?.counts || {};
  const bits = [];
  const pdf = _bit(c.rcd_pdf, "PDF → RCD¹ notes", "PDFs → RCD¹ notes");
  if (pdf) bits.push(pdf);
  const step = _bit(
    c.step,
    "STEP → parts bank (not RCD)",
    "STEP → parts bank (not RCD)",
  );
  if (step) bits.push(step);
  const cad = _bit(c.cad_geom, "IFC/DXF processable", "IFC/DXF processable");
  if (cad) bits.push(cad);
  if (c.cad_needs_export) {
    bits.push(
      `${c.cad_needs_export} CAD stored but not extracted — export first (platform gap)`,
    );
  }
  const boq = _bit(c.boq_commercial, "BOQ/commercial", "BOQ/commercial");
  if (boq) bits.push(boq);
  const vend = _bit(
    c.vendor_catalog,
    "vendor catalog (Vendor catalog — not BOQ, not parts)",
    "vendor catalog (Vendor catalog — not BOQ, not parts)",
  );
  if (vend) bits.push(vend);
  const img = _bit(c.image, "image (Image bank)", "images (Image bank)");
  if (img) bits.push(img);
  if (c.other) bits.push(`${c.other} other (named skip)`);
  return bits;
}

export const VENDOR_ONLY_HEADLINE =
  "Vendor catalog in Add Files — wrong door for RCD / parts";
export const VENDOR_ONLY_DETAIL =
  "Vendor CSV does not grow RCD¹ or part_types. Open Vendor catalog to ingest the price/spec list. Approve stays human.";
export const OPEN_VENDOR_CATALOG_LABEL = "Open Vendor catalog →";
