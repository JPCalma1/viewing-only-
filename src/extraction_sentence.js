/**
 * The same sentence the return summary uses: what was extracted, and what still
 * needs an export. A count of zero is omitted. English is the `tr` key.
 */
import { tr } from "./i18n.js";
import { isPlatformOutcome } from "./file_outcome_label.js";

const EXTRACTED_ORDER = ["STEP", "IFC", "PDF", "DWG", "DXF", "Excel"];
const STORED_ORDER = ["SKP", "ASM", "Excel"];
const EXT_FAMILY = {
  ".stp": "STEP", ".step": "STEP", ".stpz": "STEP",
  ".ifc": "IFC", ".pdf": "PDF", ".dwg": "DWG", ".dxf": "DXF",
  ".xlsx": "Excel", ".xlsm": "Excel", ".xls": "Excel",
  ".skp": "SKP", ".asm": "ASM",
};
const STORED_REASON = { skp_not_read: "SKP", asm_not_read: "ASM", xls_not_read: "Excel" };
const STORED_EXT = { ".skp": "SKP", ".asm": "ASM", ".xls": "Excel" };
const EXTRACTED = new Set(["extracted", "read", "meshed", "ok"]);

function positive(value) {
  if (typeof value === "boolean" || value == null || value === "") return 0;
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : 0;
}

function suffix(name) {
  const text = String(name || "").trim().toLowerCase();
  const dot = text.lastIndexOf(".");
  return dot >= 0 ? text.slice(dot) : "";
}

function sideFamily(row) {
  const name = row?.file_name || row?.name || row?.rel_path || "";
  const ext = suffix(name);
  const reason = String(row?.reason || "").trim();
  const outcome = String(row?.outcome || "").trim().toLowerCase();
  if (STORED_REASON[reason]) return ["stored", STORED_REASON[reason]];
  if (STORED_EXT[ext] && (outcome === "unsupported" || outcome === "unread" || outcome === "failed" || !outcome)) {
    return ["stored", STORED_EXT[ext]];
  }
  if (EXTRACTED.has(outcome) && EXT_FAMILY[ext] && !STORED_EXT[ext]) return ["extracted", EXT_FAMILY[ext]];
  return ["", ""];
}

function joinCounts(counter, order) {
  return order.filter((name) => counter[name]).map((name) => `${counter[name]} ${name}`).join(" + ");
}

function fill(template, map) {
  let out = template;
  for (const [key, val] of Object.entries(map)) out = out.split(`{${key}}`).join(String(val));
  return out;
}

/**
 * @param {{ outcomes?: object[], parts?: number, intent?: number }} [opts]
 * @returns {string}
 */
export function extractionSentence(opts = {}) {
  const extracted = {};
  const stored = {};
  for (const row of Array.isArray(opts.outcomes) ? opts.outcomes : []) {
    if (isPlatformOutcome(row)) continue;
    const [side, family] = sideFamily(row);
    if (side === "extracted") extracted[family] = (extracted[family] || 0) + 1;
    else if (side === "stored") stored[family] = (stored[family] || 0) + 1;
  }
  const files = joinCounts(extracted, EXTRACTED_ORDER);
  const held = joinCounts(stored, STORED_ORDER);
  const chunks = [];
  if (files) {
    const parts = positive(opts.parts);
    const intent = positive(opts.intent);
    if (parts && intent) {
      chunks.push(fill(tr("{files} extracted → {parts} parts, {intent} design-intent rows"), { files, parts, intent }));
    } else if (parts) {
      chunks.push(fill(tr("{files} extracted → {parts} parts"), { files, parts }));
    } else if (intent) {
      chunks.push(fill(tr("{files} extracted → {intent} design-intent rows"), { files, intent }));
    } else {
      chunks.push(fill(tr("{files} extracted"), { files }));
    }
  }
  if (held) {
    chunks.push(fill(tr("{files} stored, not extracted — export to STEP/IFC to include in 3D/BOQ"), { files: held }));
  }
  return chunks.join(". ");
}
