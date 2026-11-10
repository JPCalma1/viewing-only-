/**
 * PDF + BOQ assembly card when the bid has no IFC or STEP.
 * The row stays, and the basis names the schedule and the takeoff.
 */

import { tr } from "./i18n.js";
import { installSeamStatusStyles } from "./seam_status_styles.js";

export const PDF_BOQ_CAD_NONE = "CAD: none — from PDF schedule + BOQ";

function text(value) {
  return String(value == null ? "" : value).trim();
}

function pick(row, keys) {
  for (const key of keys) {
    const value = text(row?.[key]);
    if (value) return value;
  }
  return "";
}

export function isNoCadAssembly(row) {
  const src = row && typeof row === "object" ? row : {};
  const payload = src.payload && typeof src.payload === "object" ? src.payload : {};
  const ifc = pick(src, ["ifc_global_id", "ifcGlobalId"]) || pick(payload, ["ifc_global_id", "ifcGlobalId"]);
  const step =
    pick(src, ["step", "step_artifact_rel_path", "stepArtifact"]) ||
    pick(payload, ["step", "step_artifact_rel_path", "stepArtifact"]);
  return !ifc && !step;
}

function sourceRow(row) {
  const src = row && typeof row === "object" ? row : {};
  const payload = src.payload && typeof src.payload === "object" ? src.payload : {};
  return { ...payload, ...src };
}

export function pdfBoqAssemblyCard(row) {
  if (!isNoCadAssembly(row)) return null;
  const src = sourceRow(row);
  const [sheet, page, qty, unit, rate, mark, place, dimensions, thickness, fire, stc, finish] = [
    ["sheet", "rel_path", "doc_id"],
    ["page", "page_number"],
    ["qty", "quantity"],
    ["unit", "uom"],
    ["rate", "unit_rate", "unitRate"],
    ["mark", "item_mark", "itemMark", "code"],
    ["place", "room", "section_path"],
    ["dimensions", "size"],
    ["thickness"],
    ["fire", "fire_rating", "fireRating"],
    ["stc", "stc_rating", "stcRating"],
    ["finish", "finish_code", "finishCode"],
  ].map((keys) => pick(src, keys));
  const hasPdf = Boolean(sheet || page || pick(src, ["cell_text_snippet", "schedule"]));
  const hasBoq = Boolean(qty || unit || rate || pick(src, ["boq_line_id", "boqLineId"]));
  if (!hasPdf && !hasBoq) return null;
  return {
    mark,
    place,
    dimensions,
    thickness,
    fire,
    stc,
    finish,
    qty,
    unit,
    rate,
    sheet,
    page,
    basis: PDF_BOQ_CAD_NONE,
  };
}

function listedRows(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") return [value];
  return [];
}

/**
 * No-CAD PDF+BOQ cards from an explicit assembly, the open manifest, or DFMA.
 * A CAD row is omitted. The same mark, place and sheet is kept once.
 * @param {object|null} [manifest]
 * @param {object|null} [dfma]
 * @param {object|object[]|null} [assembly]
 */
export function extractManifestPdfBoqAssemblies(manifest, dfma, assembly) {
  const buckets = [
    assembly,
    manifest?.viewer?.assemblies,
    manifest?.assemblies,
    dfma?.assemblies,
    manifest?.viewer?.rcd?.rows,
  ];
  const seen = new Set();
  const cards = [];
  for (const bucket of buckets) {
    for (const row of listedRows(bucket)) {
      const card = pdfBoqAssemblyCard(row);
      if (!card) continue;
      const key = `${card.mark}\0${card.place}\0${card.sheet}`;
      if (seen.has(key)) continue;
      seen.add(key);
      cards.push(card);
    }
  }
  return cards;
}

export function paintPdfBoqAssemblyCard(host, row, doc = host?.ownerDocument || document) {
  const card = pdfBoqAssemblyCard(row);
  if (!host || !card || !doc) return null;
  installSeamStatusStyles(doc);
  const el = doc.createElement("div");
  el.className = "pdf-boq-assembly-card";
  el.dataset.pdfBoqAssembly = "1";
  el.dataset.pdfBoqBasis = card.basis;
  const bits = [
    card.mark,
    card.place,
    card.dimensions,
    card.thickness,
    card.fire,
    card.stc,
    card.finish,
    [card.qty, card.unit].filter(Boolean).join(" "),
    card.rate,
    card.sheet,
    card.page ? `p.${card.page}` : "",
    tr(card.basis),
  ].filter(Boolean);
  el.textContent = bits.join(" · ");
  host.appendChild(el);
  return el;
}
