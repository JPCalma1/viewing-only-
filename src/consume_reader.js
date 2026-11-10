/**
 * C-4 / R-4 — Open consume face is a sentence a first-week reader can say.
 * Pure. Every token is the mill's consume row. Never a % or a sum.
 */
import { tr } from "./i18n.js";
import { consumeBankRow } from "./open_snapshot_face.js";
import {
  reuseCurrentSourceFireClause,
  reuseCurrentSourceFireFileClause,
  reuseCurrentSourcePartitionClause,
  reuseCurrentSourcePartitionFileClause,
  reuseCurrentSourceRequirementClause,
  reuseCurrentSourceRequirementFileClause,
  reuseLaterFireClause,
  reuseLaterInterfaceClause,
  reuseLaterNameClause,
  reuseLaterMillClause,
  reuseLaterRevisionClause,
  reuseLaterPartitionClause,
  reuseLaterRequirementClause,
  reuseRequirementClause,
} from "./part_corpus_reuse_face.js";

export const CONSUME_READER_LINE =
  "Open reused {part} from {source} — {basis} — as of {as_of}";

function _bit(value) {
  return String(value ?? "").trim();
}

function _fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => _bit(vars[key]));
}

function _basis(row, tr_) {
  const basis = _bit(row && row.basis);
  if (!basis || /%/.test(basis)) return "";
  if (/GUESTROOM KING/i.test(basis) && !/\(lab\)/i.test(basis)) {
    return basis.replace(/GUESTROOM KING/gi, _fill(tr_("{place} (lab)"), { place: "GUESTROOM KING" }));
  }
  return basis;
}

/**
 * @param {unknown} step Tuesday Open step (consumed[])
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function consumeReaderLine(step, tr_ = tr) {
  const row = consumeBankRow(step);
  if (!row) return "";
  const part = _bit(row.part_type_id);
  const source = _bit(row.source_prefix);
  const asOf = _bit(row.as_of);
  const basis = _basis(row, tr_);
  if (!part || !source || !asOf || !basis) return "";
  if (/%/.test(part) || /%/.test(source) || /%/.test(asOf)) return "";
  let line = _fill(tr_(CONSUME_READER_LINE), { part, source, basis, as_of: asOf });
  if (/%/.test(line)) return "";
  const rev = _bit(row.source_revision);
  if (rev && !/%/.test(rev)) {
    line += " · " + _fill(tr_("approved {rev}"), { rev });
  }
  const raw = Array.isArray(step?.consumed) ? step.consumed[0] : null;
  const cell = raw && typeof raw === "object" ? raw : row;
  const unread = (value) => {
    const v = _bit(value);
    return !v || v === "0" || /%/.test(v) || v.startsWith("=");
  };
  const length = _bit(cell.envelope_l_mm);
  const width = _bit(cell.envelope_w_mm);
  const height = _bit(cell.envelope_t_mm);
  if (!unread(length) && !unread(width) && !unread(height)) {
    line +=
      " · " +
      _fill(tr_("Envelope {L}×{W}×{H} mm"), { L: length, W: width, H: height });
  }
  const requirement = reuseRequirementClause(cell);
  if (requirement) line += " · " + requirement;
  const later = reuseLaterRequirementClause(cell);
  if (later) line += " · " + later;
  const laterName = reuseLaterNameClause(cell);
  if (laterName) line += " · " + laterName;
  const laterFire = reuseLaterFireClause(cell);
  if (laterFire) line += " · " + laterFire;
  const laterPartition = reuseLaterPartitionClause(cell);
  if (laterPartition) line += " · " + laterPartition;
  const laterInterface = reuseLaterInterfaceClause(cell);
  if (laterInterface) line += " · " + laterInterface;
  const laterRevision = reuseLaterRevisionClause(cell);
  if (laterRevision) line += " · " + laterRevision;
  const laterMill = reuseLaterMillClause(cell);
  if (laterMill) line += " · " + laterMill;
  const current = reuseCurrentSourceRequirementClause(cell);
  if (current) line += " · " + current;
  const currentFile = reuseCurrentSourceRequirementFileClause(cell);
  if (currentFile) line += " · " + currentFile;
  const currentFire = reuseCurrentSourceFireClause(cell);
  if (currentFire) line += " · " + currentFire;
  const currentFireFile = reuseCurrentSourceFireFileClause(cell);
  if (currentFireFile) line += " · " + currentFireFile;
  const currentPartition = reuseCurrentSourcePartitionClause(cell);
  if (currentPartition) line += " · " + currentPartition;
  const currentPartitionFile = reuseCurrentSourcePartitionFileClause(cell);
  if (currentPartitionFile) line += " · " + currentPartitionFile;
  return line;
}

export default { CONSUME_READER_LINE, consumeReaderLine };
