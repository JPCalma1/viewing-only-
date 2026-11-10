/**
 * R-1 — Open richness on the object.
 * FFF + BOQ + RCD¹ + parts + one as-of + pick → source + basis.
 * Absent stays named. Never invented counts. No fourth F.
 */

import { tr } from "./i18n.js";
import { DECISION_ENTRY_BASIS_EMPTY, decisionEntryBasisLine } from "./decision_entry_basis.js";
import { decisionSourceLine } from "./decision_source_line.js";
import { fffFaceLine, readFffFace } from "./fff_face_read.js";
import { useCaseLivedLine } from "./use_case_lived.js";

export const OPEN_RICHNESS_BOQ_ABSENT = "BOQ absent";
export const OPEN_RICHNESS_RCD_ABSENT = "RCD¹ absent";
export const OPEN_RICHNESS_PARTS_ABSENT = "parts absent";
export const OPEN_RICHNESS_AS_OF_UNREAD = "as-of unread";
export const OPEN_RICHNESS_SOURCE_UNREAD = "source unread";
export const OPEN_RICHNESS_BASIS_UNREAD = "basis unread";

/** U-2 — RCD / SOS grammar on the Open object. Not a sixth rung. */
export const U2_RCD_SOS_LINE =
  "RCD is the squeeze. Scope is coverage of assemblies. SOS mint adds richness — not a sixth rung.";

function _has(value) {
  return String(value || "").trim().length > 0;
}

function _csv(entry, payload) {
  const refs = Array.isArray(entry.source_refs)
    ? entry.source_refs
    : Array.isArray(payload.source_refs)
      ? payload.source_refs
      : [];
  const ref = refs[0] && typeof refs[0] === "object" ? refs[0] : {};
  return String(ref.csv || payload.source_csv || "").toLowerCase();
}

/**
 * @param {unknown} entry
 * @param {{ asOf?: string }} [opts]
 */
function _fromMu(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  return /^from:/i.test(s) ? s : `From: ${s}`;
}

export function readOpenRichness(entry, opts = {}) {
  const e = entry && typeof entry === "object" ? entry : {};
  const p = e.payload && typeof e.payload === "object" ? e.payload : {};
  const fff = readFffFace(e);
  const csv = _csv(e, p);
  const kind = String(e.entry_kind || "").toLowerCase();
  const mu = opts.mu && typeof opts.mu === "object" ? opts.mu : null;
  const muFff = mu ? readFffFace({ payload: { dfma_modality: mu.fff } }) : fff;
  const basis = mu ? String(mu.basis || "").trim() : decisionEntryBasisLine(e);
  const basisOk = _has(basis) && basis !== DECISION_ENTRY_BASIS_EMPTY;
  const source = mu ? _fromMu(mu.source) : decisionSourceLine(e);
  return {
    fff: muFff.f ? "present" : "unread",
    fffLine: fffFaceLine(muFff),
    boq: mu
      ? _has(mu.boq)
        ? "present"
        : "absent"
      : _has(p.boq_line_id) || csv.includes("boq")
        ? "present"
        : "absent",
    rcd: mu
      ? _has(mu.rcd)
        ? "present"
        : "absent"
      : _has(p.rcd_proposal_id) || _has(p.rcd_id) || csv.includes("rcd") || kind.includes("rcd")
        ? "present"
        : "absent",
    parts: mu
      ? _has(mu.parts)
        ? "present"
        : "absent"
      : _has(p.part_type_id) || _has(e.part_type_id) || _has(p.component_id)
        ? "present"
        : "absent",
    asOf: String(mu?.as_of || mu?.asOf || opts.asOf || e.compute_run_id || e.as_of || p.as_of || "").trim(),
    source,
    basis: basisOk ? basis : "",
  };
}

/**
 * @param {ReturnType<typeof readOpenRichness>|null|undefined} read
 * @returns {string}
 */
export function openRichnessLine(read) {
  if (!read) return "";
  const bits = [
    read.fffLine,
    read.boq === "present" ? tr("BOQ") : tr(OPEN_RICHNESS_BOQ_ABSENT),
    read.rcd === "present" ? tr("RCD¹") : tr(OPEN_RICHNESS_RCD_ABSENT),
    read.parts === "present" ? tr("parts") : tr(OPEN_RICHNESS_PARTS_ABSENT),
    read.asOf ? `as-of ${read.asOf}` : tr(OPEN_RICHNESS_AS_OF_UNREAD),
    read.source || tr(OPEN_RICHNESS_SOURCE_UNREAD),
    read.basis || tr(OPEN_RICHNESS_BASIS_UNREAD),
    tr(U2_RCD_SOS_LINE),
    useCaseLivedLine({ rcd: read.rcd }),
  ];
  return bits.join(" · ");
}

/**
 * @param {{ coverage?: unknown }|null|undefined} opts
 * @returns {string}
 */
export function rcdSosLine(opts = {}) {
  const n = Number(opts.coverage);
  if (Number.isFinite(n) && n > 0) return `${tr(U2_RCD_SOS_LINE)} · ${n} assemblies`;
  return tr(U2_RCD_SOS_LINE);
}

/**
 * @param {HTMLElement|null} host
 * @param {{ richnessLine?: string }|null|undefined} glance
 * @param {Document|null|undefined} doc
 */
export function paintOpenRichnessLine(host, glance, doc) {
  const lineText = String(glance?.richnessLine || "").trim();
  if (!host || !doc?.createElement || !lineText) return null;
  const line = doc.createElement("div");
  line.dataset.openRichness = "1";
  line.dataset.rcdSos = "1";
  line.dataset.intent = "1";
  line.dataset.useCaseLived = "1";
  line.style.cssText = "margin:0 0 6px;color:var(--lux-text-muted,#9aa1ad)";
  line.textContent = lineText;
  host.appendChild(line);
  return line;
}

export default { readOpenRichness, openRichnessLine, paintOpenRichnessLine };
