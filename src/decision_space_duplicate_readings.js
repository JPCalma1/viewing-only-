/**
 * Decision Space duplicate-title readings (field UAT a field user 2026-09-01 · D5).
 *
 * Same description + different boq_line_id is NOT a silent duplicate — each
 * entry is one BOQ line. This module only **reads** shared titles so operators
 * can tell lines apart. Never merges, never auto-rejects, never changes seed.
 *
 * D6 leftover: collapsed title names the drawing or workbook when present;
 * the list summary counts how many procurement rows name an original file.
 */
import {
  decisionSourceDocId,
  decisionSourceWorkbookName,
  entryNamesOriginalFile,
} from "./decision_source_line.js";

const TERMINAL = new Set(["superseded", "rejected", "cancelled"]);

/**
 * @param {unknown} s
 * @returns {string}
 */
export function normalizeDecisionDescription(s) {
  return String(s || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/**
 * Kind chip: authored Form, else a plain requirement — never procurement_requirement.
 * @param {object} entry
 * @returns {string}
 */
export function decisionKindLabel(entry) {
  const kind = String((entry && entry.entry_kind) || "").trim();
  const p = (entry && entry.payload) || {};
  const authored = String(p.dfma_modality || (entry && entry.dfma_modality) || "")
    .trim()
    .toLowerCase();
  if (authored === "form") return "Form";
  if (!kind || kind === "0" || /%/.test(kind) || kind === "procurement_requirement") {
    return "requirement";
  }
  return kind;
}

/**
 * List title: description plus BOQ id when present (procurement only).
 * @param {object} entry
 * @returns {string}
 */
export function decisionEntryListTitle(entry) {
  const p = (entry && entry.payload) || {};
  const kind = entry && entry.entry_kind;
  if (kind === "procurement_requirement") {
    const desc = String(p.description || "").trim();
    const boq = String(p.boq_line_id || p.dedup_key || "").trim();
    const doc = decisionSourceDocId(entry);
    const workbook = decisionSourceWorkbookName(entry);
    const bits = [];
    if (desc) bits.push(desc);
    if (boq) bits.push(`BOQ ${boq}`);
    if (doc) bits.push(`drawing ${doc}`);
    else if (workbook) bits.push(`workbook ${workbook}`);
    if (bits.length) return bits.join(" · ");
    const part = String(p.part_type_id || "").trim();
    const place = String(p.place || "").trim();
    const authored = String(p.dfma_modality || "").trim().toLowerCase();
    const formBits = [];
    if (part && part !== "0" && !/%/.test(part)) formBits.push(part);
    if (place && place !== "0" && !/%/.test(place)) formBits.push(place);
    if (authored === "form") formBits.push("Form");
    if (formBits.length) return formBits.join(" · ");
    return "(requirement)";
  }
  // Non-procurement: keep kind-aware titles inline (mirror panel helper).
  if (kind === "manufacturing_strategy") {
    return `${p.ifc_type || "(type)"} — ${p.make_or_buy || "?"}`;
  }
  if (kind === "assembly_candidate") {
    return `${p.section_path || "(section)"} (${p.member_count ?? 0} members)`;
  }
  if (kind === "optimization_proposal") {
    return String(p.recommended_label || "optimization");
  }
  return String(p.dedup_key || (entry && entry.entry_id) || "(entry)");
}

/**
 * Groups of non-terminal procurement rows that share a normalized description.
 * @param {unknown[]} entries
 * @returns {{ groupCount: number, duplicateRowCount: number, groups: Array<{ description: string, count: number, entryIds: string[], boqLineIds: string[] }> }}
 */
export function summarizeDuplicateTitles(entries) {
  const list = Array.isArray(entries) ? entries : [];
  /** @type {Map<string, { description: string, entryIds: string[], boqLineIds: string[] }>} */
  const map = new Map();
  for (const e of list) {
    if (!e || e.entry_kind !== "procurement_requirement") continue;
    if (TERMINAL.has(String(e.state || ""))) continue;
    const p = e.payload || {};
    const raw = String(p.description || "").trim();
    if (!raw) continue;
    const key = normalizeDecisionDescription(raw);
    if (!key) continue;
    let g = map.get(key);
    if (!g) {
      g = { description: raw, entryIds: [], boqLineIds: [] };
      map.set(key, g);
    }
    g.entryIds.push(String(e.entry_id || ""));
    const boq = String(p.boq_line_id || p.dedup_key || "").trim();
    if (boq) g.boqLineIds.push(boq);
  }
  const groups = [];
  let duplicateRowCount = 0;
  for (const g of map.values()) {
    if (g.entryIds.length < 2) continue;
    duplicateRowCount += g.entryIds.length;
    groups.push({
      description: g.description,
      count: g.entryIds.length,
      entryIds: g.entryIds,
      boqLineIds: g.boqLineIds,
    });
  }
  groups.sort((a, b) => b.count - a.count || a.description.localeCompare(b.description));
  return { groupCount: groups.length, duplicateRowCount, groups };
}

/**
 * Full summary line for the Decision Space list (state counts + D5 reading).
 * @param {unknown[]} entries
 * @returns {string}
 */
export function formatDecisionListSummary(entries) {
  const list = Array.isArray(entries) ? entries : [];
  const byState = {};
  for (const e of list) {
    const st = String((e && e.state) || "?");
    byState[st] = (byState[st] || 0) + 1;
  }
  let line =
    `${list.length} entr(y/ies) · ${byState.open || 0} open · ${byState.proposed || 0} proposed · ` +
    `${byState.validated || 0} validated · ${byState.committed || 0} committed`;
  const dup = summarizeDuplicateTitles(list);
  if (dup.duplicateRowCount > 0) {
    line +=
      ` · ${dup.duplicateRowCount} rows share a title with ≥1 other` +
      ` (${dup.groupCount} title group(s) — reading; distinct BOQ lines, not a merge)`;
  }
  const proc = list.filter((e) => e && e.entry_kind === "procurement_requirement");
  if (proc.length) {
    const named = proc.filter(entryNamesOriginalFile).length;
    line += ` · ${named} of ${proc.length} name a drawing or workbook`;
  }
  return line;
}

export default {
  normalizeDecisionDescription,
  decisionKindLabel,
  decisionEntryListTitle,
  summarizeDuplicateTitles,
  formatDecisionListSummary,
};
